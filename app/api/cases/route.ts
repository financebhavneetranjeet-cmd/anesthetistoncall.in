import { env } from "cloudflare:workers";
import { z } from "zod";
import { getSessionUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";

const caseSchema = z.object({
  procedureName: z.string().trim().min(3).max(160), anaesthesiaType: z.string().trim().min(2).max(60), scheduledAt: z.string().datetime(),
  offeredFeeRupees: z.number().int().positive().max(1_000_000), urgency: z.enum(["routine", "urgent", "emergency"]), durationMinutes: z.number().int().min(15).max(1440).optional(),
  publicNotes: z.string().trim().max(500).optional(), patientInitials: z.string().trim().max(12).optional(), patientAge: z.number().int().min(0).max(120).optional(),
  contactPhone: z.string().trim().max(20).optional(), locationInstructions: z.string().trim().max(300).optional(), clinicalNotes: z.string().trim().max(1000).optional(),
});

export async function GET() {
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  const user = await getSessionUser();
  if (!user || user.status !== "verified") return jsonError("Verified member access required.", 403, "VERIFIED_MEMBER_REQUIRED");
  const clinician = (user.role === "anesthetist" || user.role === "surgeon") && user.clinicianVerificationStatus === "verified";
  if (!clinician && user.role !== "hospital") return jsonError("Case access unavailable.", 403);
  const where = user.role === "hospital" ? "c.hospital_id = ?" : "(c.status = 'open' OR (c.status IN ('offered','assigned') AND c.assigned_clinician_user_id = ?))";
  const query = `SELECT c.id, c.procedure_name AS procedureName, c.anaesthesia_type AS anaesthesiaType, c.scheduled_at AS scheduledAt, c.offered_fee_paise AS offeredFeePaise, c.status, c.urgency, c.duration_minutes AS durationMinutes, c.public_notes AS publicNotes, c.assigned_clinician_user_id AS assignedClinicianUserId, h.name AS hospitalName, (SELECT COUNT(*) FROM case_responses r WHERE r.case_id = c.id AND r.status = 'available') AS bidCount FROM cases c JOIN hospitals h ON h.id = c.hospital_id WHERE ${where} ORDER BY c.scheduled_at ASC`;
  const result = await env.DB.prepare(query).bind(user.role === "hospital" ? user.hospitalId : user.id).all();
  return jsonOk({ cases: result.results });
}

export async function POST(request: Request) {
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  const user = await getSessionUser();
  if (!user) return jsonError("Please login to post a case.", 401, "LOGIN_REQUIRED");
  if (user.role !== "hospital" || user.status !== "verified" || user.hospitalApprovalStatus !== "approved" || !user.hospitalId) return jsonError("Only approved hospitals can post cases.", 403, "HOSPITAL_APPROVAL_REQUIRED");
  const parsed = caseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid case details.");
  if (new Date(parsed.data.scheduledAt).getTime() <= Date.now()) return jsonError("Scheduled time must be in the future.");
  const caseId = crypto.randomUUID(); const d = parsed.data;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO cases (id, hospital_id, procedure_name, anaesthesia_type, scheduled_at, offered_fee_paise, urgency, duration_minutes, public_notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval')").bind(caseId, user.hospitalId, d.procedureName, d.anaesthesiaType, d.scheduledAt, d.offeredFeeRupees * 100, d.urgency, d.durationMinutes ?? null, d.publicNotes ?? null),
    env.DB.prepare("INSERT INTO case_private_details (id, case_id, patient_initials, patient_age, contact_phone, location_instructions, clinical_notes) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), caseId, d.patientInitials ?? null, d.patientAge ?? null, d.contactPhone ?? null, d.locationInstructions ?? null, d.clinicalNotes ?? null),
    env.DB.prepare("INSERT OR IGNORE INTO notifications (id, audience_role, case_id, kind, title, body, dedupe_key) VALUES (?, 'admin', ?, 'case_pending', 'Case awaiting approval', ?, ?)").bind(crypto.randomUUID(), caseId, `${d.procedureName} requires review.`, `admin:case_pending:${caseId}`),
  ]);
  return jsonOk({ case: { id: caseId, status: "pending_approval" } }, 201);
}
