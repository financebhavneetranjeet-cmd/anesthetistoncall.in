import { env } from "cloudflare:workers";
import { isAdmin } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/server/http";
import { recordAdminAudit } from "@/lib/server/audit";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!await isAdmin()) return jsonError("Admin access required.", 403, "ADMIN_REQUIRED");
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  const { id } = await context.params;
  const clinician = await env.DB.prepare(`SELECT cp.user_id AS userId, (SELECT COUNT(*) FROM verification_documents vd WHERE vd.user_id = cp.user_id AND vd.document_type = 'pmc_certificate') AS pmcCount FROM clinician_profiles cp JOIN users u ON u.id=cp.user_id WHERE cp.id = ? AND cp.verification_status = 'pending' AND u.status='pending' AND u.role IN ('anesthetist','surgeon') LIMIT 1`).bind(id).first<{ userId: string; pmcCount: number }>();
  if (!clinician) return jsonError("Pending clinician not found.", 404, "NOT_FOUND");
  if (clinician.pmcCount < 1) return jsonError("PMC certificate must be uploaded before approval.", 409, "PMC_DOCUMENT_REQUIRED");
  await env.DB.batch([
    env.DB.prepare("UPDATE clinician_profiles SET verification_status = 'verified' WHERE id = ?").bind(id),
    env.DB.prepare("UPDATE users SET status = 'verified', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status='pending'").bind(clinician.userId),
  ]);
  await recordAdminAudit("clinician_approved", "clinician", id);
  return jsonOk({ clinician: { id, verificationStatus: "verified" } });
}
