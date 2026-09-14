import { env } from "cloudflare:workers";
import { z } from "zod";
import {
  getSessionUser,
  isApprovedHospital,
  isVerifiedClinician,
} from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
import { auditCase } from "@/lib/server/case-audit";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!env.DB) return jsonError("Database unavailable.", 503);
  const user = await getSessionUser();
  if (!user) return jsonError("Login required.", 401);
  const { id } = await params,
    row = await env.DB.prepare(
      "SELECT c.status,c.hospital_id AS hospitalId,c.assigned_clinician_user_id AS clinicianId,h.owner_user_id AS hospitalOwnerId FROM cases c JOIN hospitals h ON h.id=c.hospital_id WHERE c.id=?",
    )
      .bind(id)
      .first<{
        status: string;
        hospitalId: string;
        clinicianId: string;
        hospitalOwnerId: string;
      }>();
  if (!row || row.status !== "completed")
    return jsonError("Rating is available only after case completion.", 409);
  const hospital =
      isApprovedHospital(user) && user.hospitalId === row.hospitalId,
    clinician = isVerifiedClinician(user) && user.id === row.clinicianId;
  if (!hospital && !clinician)
    return jsonError("Case participant access required.", 403);
  const parsed = z
    .object({
      rating: z.number().int().min(1).max(5),
      feedback: z.string().trim().max(500).optional(),
      coordinationRating:z.number().int().min(1).max(5).optional(),otReadinessRating:z.number().int().min(1).max(5).optional(),paymentExperienceRating:z.number().int().min(1).max(5).optional(),professionalConductRating:z.number().int().min(1).max(5).optional(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Choose a rating from 1 to 5.");
  const ratedUserId = hospital ? row.clinicianId : row.hospitalOwnerId;
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO case_ratings(id,case_id,rater_user_id,rated_user_id,rating,feedback,coordination_rating,ot_readiness_rating,payment_experience_rating,professional_conduct_rating) VALUES(?,?,?,?,?,?,?,?,?,?)",
  )
    .bind(
      crypto.randomUUID(),
      id,
      user.id,
      ratedUserId,
      parsed.data.rating,
      parsed.data.feedback ?? null,
      parsed.data.coordinationRating??null,parsed.data.otReadinessRating??null,parsed.data.paymentExperienceRating??null,parsed.data.professionalConductRating??null,
    )
    .run();
  if (!result.meta.changes)
    return jsonError(
      "You have already rated this completed case.",
      409,
      "ALREADY_RATED",
    );
  await auditCase(id, user.id, "rating_submitted", {
    ratedUserId,
    rating: parsed.data.rating,
  });
  const suspicious=await env.DB.prepare("SELECT COUNT(*) AS n FROM case_ratings r JOIN cases c ON c.id=r.case_id WHERE r.rater_user_id=? AND r.rated_user_id=? AND datetime(r.created_at)>=datetime('now','-30 days')").bind(user.id,ratedUserId).first<{n:number}>();if(Number(suspicious?.n??0)>=4)await env.DB.prepare("INSERT INTO performance_flags(id,user_id,case_id,flag_type,details) VALUES(?,?,?,'repeated_pair_ratings','Four or more ratings from the same account pair within 30 days; review only, no automatic penalty.')").bind(crypto.randomUUID(),ratedUserId,id).run();
  return jsonOk({ rating: { rating: parsed.data.rating } }, 201);
}
