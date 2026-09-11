import { env } from "cloudflare:workers";

export function isAdminMobile(mobile: string): boolean {
  return (env.ADMIN_MOBILES ?? "").split(",").map(value => value.trim()).filter(value => /^[6-9]\d{9}$/.test(value)).includes(mobile);
}

// Call only after server-side OTP verification. Public registration cannot choose Admin.
export async function findLoginUser(mobile: string) {
  if (!env.DB) return null;
  if (isAdminMobile(mobile)) {
    await env.DB.prepare("INSERT INTO users (id, mobile, full_name, role, status) VALUES (?, ?, 'Administrator', 'admin', 'verified') ON CONFLICT(mobile) DO UPDATE SET role = 'admin', status = 'verified', updated_at = CURRENT_TIMESTAMP WHERE users.status != 'suspended'").bind(crypto.randomUUID(), mobile).run();
  }
  return env.DB.prepare("SELECT id, role, status FROM users WHERE mobile = ? LIMIT 1").bind(mobile).first<{ id: string; role: string; status: string }>();
}

export function loginAllowed(user: { role: string; status: string } | null, mobile: string): boolean {
  return Boolean(user && user.status !== "suspended" && (user.role !== "admin" || (user.status === "verified" && isAdminMobile(mobile))));
}
