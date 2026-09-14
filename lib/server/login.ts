import { env } from "cloudflare:workers";

export type LoginUser = {
  id: string;
  role: string;
  status: string;
  accountStatus: "active" | "suspended" | "blocked";
  hospitalApprovalStatus: string | null;
  clinicianVerificationStatus: string | null;
};

export function isAdminMobile(mobile: string): boolean {
  return (env.ADMIN_MOBILES ?? "").split(",").map(value => value.trim()).filter(value => /^[6-9]\d{9}$/.test(value)).includes(mobile);
}

// Call only after server-side OTP verification. Public registration cannot choose Admin.
export async function findLoginUser(mobile: string) {
  if (!env.DB) return null;
  if (isAdminMobile(mobile)) {
    await env.DB.prepare("INSERT INTO users (id, mobile, full_name, role, status, account_status) VALUES (?, ?, 'Administrator', 'admin', 'verified', 'active') ON CONFLICT(mobile) DO UPDATE SET role = 'admin', status = 'verified', updated_at = CURRENT_TIMESTAMP WHERE users.account_status = 'active'").bind(crypto.randomUUID(), mobile).run();
  }
  return env.DB.prepare(`SELECT u.id, u.role, u.status, CASE WHEN u.status = 'suspended' THEN 'suspended' ELSE u.account_status END AS accountStatus,
    h.approval_status AS hospitalApprovalStatus,
    cp.verification_status AS clinicianVerificationStatus
    FROM users u
    LEFT JOIN hospitals h ON h.owner_user_id = u.id
    LEFT JOIN clinician_profiles cp ON cp.user_id = u.id
    WHERE u.mobile = ? LIMIT 1`).bind(mobile).first<LoginUser>();
}

export function loginAllowed(user: LoginUser | null, mobile: string): boolean {
  return Boolean(user && user.accountStatus === "active" && (user.role !== "admin" || (user.status === "verified" && isAdminMobile(mobile))));
}

export function loginDeniedMessage(user: LoginUser | null): { message: string; code: string } {
  if (user?.accountStatus === "blocked") return { message: "Your account has been blocked by the administrator. Please contact support.", code: "ACCOUNT_BLOCKED" };
  if (user?.accountStatus === "suspended") return { message: "Your account has been suspended by the administrator. Please contact support.", code: "ACCOUNT_SUSPENDED" };
  return { message: "This account cannot sign in. Please contact the administrator.", code: "LOGIN_UNAVAILABLE" };
}

export function postLoginDestination(user: LoginUser): "/admin" | "/cases" | "/account/pending" {
  if (user.role === "admin") return "/admin";
  if (user.status !== "verified") return "/account/pending";
  if (user.role === "hospital" && user.hospitalApprovalStatus !== "approved") return "/account/pending";
  if ((user.role === "anesthetist" || user.role === "surgeon") && user.clinicianVerificationStatus !== "verified") return "/account/pending";
  return "/cases";
}
