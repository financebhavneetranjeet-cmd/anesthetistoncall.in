import { env } from "cloudflare:workers";
import { z } from "zod";
import { getAdminIdentity } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/server/http";

const schema = z.object({
  action: z.enum(["suspend", "block", "restore", "delete", "return_for_approval"]),
  reason: z.string().trim().min(3, "A reason is required.").max(500),
  suspensionExpiresAt: z.string().datetime().optional(),
}).superRefine((value, ctx) => {
  if (value.action === "suspend" && (!value.suspensionExpiresAt || new Date(value.suspensionExpiresAt).getTime() <= Date.now())) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["suspensionExpiresAt"], message: "Choose a future suspension expiry." });
  }
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminIdentity();
  if (!admin) return jsonError("Admin access required.", 403);
  if (!env.DB) return jsonError("Database unavailable.", 503);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Valid action and reason required.");
  const { id } = await params;
  const user = await env.DB.prepare("SELECT id, role, CASE WHEN status = 'suspended' THEN 'suspended' ELSE account_status END AS accountStatus, EXISTS(SELECT 1 FROM user_access_audit_logs a WHERE a.user_id=users.id AND a.action='delete') AS isDeleted FROM users WHERE id = ?").bind(id).first<{ id: string; role: string; accountStatus: "active" | "suspended" | "blocked"; isDeleted: number }>();
  if (!user) return jsonError("User not found.", 404);
  if (user.role === "admin") return jsonError("Admin accounts cannot be changed from this control.", 403);
  if (user.isDeleted) return parsed.data.action === "delete"
    ? jsonOk({ user: { id, accountStatus: "blocked", deleted: true }, recordsRetained: true })
    : jsonError("Deleted accounts cannot be reactivated from this control.", 409, "ACCOUNT_DELETED");
  if (parsed.data.action === "delete") {
    const markerId = `admin-delete-user:${id}`;
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET account_status='blocked', suspended_until=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=? AND role IN ('hospital','anesthetist','surgeon')").bind(id),
      env.DB.prepare("INSERT OR IGNORE INTO user_access_audit_logs(id,user_id,action,reason,admin_actor,previous_status,new_status) VALUES(?,?,'delete',?,?,?,'blocked')").bind(markerId, id, parsed.data.reason, admin.actor, user.accountStatus),
      env.DB.prepare("INSERT OR IGNORE INTO admin_audit_logs(id,actor_email,action,target_type,target_id,details) VALUES(?,?,'user_delete','user',?,?)").bind(markerId, admin.actor, id, JSON.stringify({ reason: parsed.data.reason, role: user.role, retained: true })),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id),
      env.DB.prepare("UPDATE hospitals SET approval_status='rejected' WHERE owner_user_id=?").bind(id),
      env.DB.prepare("UPDATE clinician_profiles SET verification_status='rejected', availability_status='unavailable', available_until=NULL, case_notifications_enabled=0 WHERE user_id=?").bind(id),
    ]);
    return jsonOk({ user: { id, accountStatus: "blocked", deleted: true }, recordsRetained: true });
  }
  if (parsed.data.action === "return_for_approval") {
    if (request.headers.get("origin") !== new URL(request.url).origin) return jsonError("Same-origin request required.", 403);
    if (user.accountStatus === "active") return jsonError("Only blocked or suspended accounts can be sent for approval.", 409);
    const eventId = crypto.randomUUID();
    const { reason } = parsed.data;
    const [updated] = await env.DB.batch([
      env.DB.prepare(`UPDATE users SET account_status='active', status='pending', suspended_until=NULL, updated_at=CURRENT_TIMESTAMP
        WHERE id=? AND CASE WHEN status='suspended' THEN 'suspended' ELSE account_status END=?
          AND NOT EXISTS (SELECT 1 FROM user_access_audit_logs WHERE user_id=users.id AND action='delete')
          AND ((role='hospital' AND EXISTS (SELECT 1 FROM hospitals WHERE owner_user_id=users.id))
            OR (role IN ('anesthetist','surgeon') AND EXISTS (SELECT 1 FROM clinician_profiles WHERE user_id=users.id)))`).bind(id, user.accountStatus),
      env.DB.prepare(`INSERT INTO user_access_audit_logs(id,user_id,action,reason,admin_actor,previous_status,new_status)
        SELECT ?,?,'return_for_approval',?,?,?,'active' WHERE changes()=1`).bind(eventId, id, reason, admin.actor, user.accountStatus),
      env.DB.prepare(`UPDATE hospitals SET approval_status='pending'
        WHERE owner_user_id=(SELECT user_id FROM user_access_audit_logs WHERE id=?)`).bind(eventId),
      env.DB.prepare(`UPDATE clinician_profiles SET verification_status='pending', pmc_verification_status='pending',
        pmc_verification_checked_at=NULL, pmc_verification_note=NULL, availability_status='unavailable',
        available_until=NULL, availability_latitude=NULL, availability_longitude=NULL, availability_location_at=NULL,
        case_notifications_enabled=0 WHERE user_id=(SELECT user_id FROM user_access_audit_logs WHERE id=?)`).bind(eventId),
      env.DB.prepare(`DELETE FROM sessions WHERE user_id=(SELECT user_id FROM user_access_audit_logs WHERE id=?)`).bind(eventId),
      env.DB.prepare(`DELETE FROM push_subscriptions WHERE user_id=(SELECT user_id FROM user_access_audit_logs WHERE id=?)`).bind(eventId),
      env.DB.prepare(`INSERT INTO admin_audit_logs(id,actor_email,action,target_type,target_id,details)
        SELECT id,admin_actor,'user_return_for_approval','user',user_id,? FROM user_access_audit_logs WHERE id=?`)
        .bind(JSON.stringify({ reason, previousStatus: user.accountStatus, approvalStatus: "pending" }), eventId),
    ]);
    if (!updated.meta.changes) return jsonError("The account changed or its registration profile is missing. Refresh and review the account.", 409);
    return jsonOk({ user: { id, accountStatus: "active", status: "pending" } });
  }
  const newStatus = parsed.data.action === "restore" ? "active" : parsed.data.action === "block" ? "blocked" : "suspended";
  if (user.accountStatus === newStatus) return jsonError(`Account is already ${newStatus}.`, 409);
  const eventId = crypto.randomUUID();
  const expiresAt = newStatus === "suspended" ? parsed.data.suspensionExpiresAt : null;
  const [updated] = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET account_status=?, suspended_until=?,
      status=CASE WHEN ?='active' AND status='suspended' THEN 'verified' ELSE status END, updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND CASE WHEN status='suspended' THEN 'suspended' ELSE account_status END=?
        AND NOT EXISTS (SELECT 1 FROM user_access_audit_logs WHERE user_id=users.id AND action='delete')`)
      .bind(newStatus, expiresAt, newStatus, id, user.accountStatus),
    env.DB.prepare(`INSERT INTO user_access_audit_logs(id,user_id,action,reason,admin_actor,previous_status,new_status,suspension_expires_at)
      SELECT ?,?,?,?,?,?,?,? WHERE changes()=1`).bind(eventId, id, parsed.data.action, parsed.data.reason, admin.actor, user.accountStatus, newStatus, expiresAt),
    env.DB.prepare(`INSERT INTO admin_audit_logs(id,actor_email,action,target_type,target_id,details)
      SELECT id,admin_actor,?,'user',user_id,? FROM user_access_audit_logs WHERE id=?`)
      .bind(`user_${parsed.data.action}`, JSON.stringify({ reason: parsed.data.reason, previousStatus: user.accountStatus, newStatus }), eventId),
    ...(newStatus === "active" ? [] : [env.DB.prepare("DELETE FROM sessions WHERE user_id=(SELECT user_id FROM user_access_audit_logs WHERE id=?)").bind(eventId)]),
  ]);
  if (!updated.meta.changes) return jsonError("The account changed. Refresh and review the account.", 409);
  return jsonOk({ user: { id, accountStatus: newStatus, suspensionExpiresAt: newStatus === "suspended" ? parsed.data.suspensionExpiresAt : null } });
}
