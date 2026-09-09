import { env } from "cloudflare:workers";
import { isAdmin } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/server/http";
import { recordAdminAudit } from "@/lib/server/audit";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!await isAdmin()) return jsonError("Admin access required.", 403, "ADMIN_REQUIRED");
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  const { id } = await context.params;
  const hospital = await env.DB.prepare("SELECT owner_user_id AS ownerUserId FROM hospitals WHERE id = ? AND approval_status = 'pending' LIMIT 1").bind(id).first<{ ownerUserId: string }>();
  if (!hospital) return jsonError("Pending hospital not found.", 404, "NOT_FOUND");
  await env.DB.batch([
    env.DB.prepare("UPDATE hospitals SET approval_status = 'approved' WHERE id = ?").bind(id),
    env.DB.prepare("UPDATE users SET status = 'verified', updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(hospital.ownerUserId),
  ]);
  await recordAdminAudit("hospital_approved", "hospital", id);
  return jsonOk({ hospital: { id, approvalStatus: "approved" } });
}
