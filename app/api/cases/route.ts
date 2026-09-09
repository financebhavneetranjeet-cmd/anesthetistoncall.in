import { env } from "cloudflare:workers";
import { z } from "zod";
import { getSessionUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";

const caseSchema = z.object({ procedureName: z.string().trim().min(3).max(160), anaesthesiaType: z.string().trim().min(2).max(60), scheduledAt: z.string().datetime(), offeredFeeRupees: z.number().int().positive().max(1_000_000) });

export async function POST(request: Request) {
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  const user = await getSessionUser();
  if (!user) return jsonError("Please login to post a case.", 401, "LOGIN_REQUIRED");
  if (user.role !== "hospital" || user.status !== "verified" || user.hospitalApprovalStatus !== "approved" || !user.hospitalId) return jsonError("Only approved hospitals can post cases.", 403, "HOSPITAL_APPROVAL_REQUIRED");
  const parsed = caseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid case details.");
  const caseId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO cases (id, hospital_id, procedure_name, anaesthesia_type, scheduled_at, offered_fee_paise, status) VALUES (?, ?, ?, ?, ?, ?, 'pending_approval')")
    .bind(caseId, user.hospitalId, parsed.data.procedureName, parsed.data.anaesthesiaType, parsed.data.scheduledAt, parsed.data.offeredFeeRupees * 100).run();
  return jsonOk({ case: { id: caseId, status: "pending_approval" } }, 201);
}
