import { env } from "cloudflare:workers";
import { z } from "zod";
import {
  getSessionUser,
  isApprovedHospital,
  isVerifiedAnaesthetist,
  isVerifiedClinician,
} from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
import { notifyUser } from "@/lib/server/notifications";
import { auditCase } from "@/lib/server/case-audit";
import { scoreMatch } from "@/lib/server/performance";
import { reliabilityFor } from "@/lib/server/ratings";
const bidSchema = z.object({
  proposedFeeRupees: z.number().int().positive().max(1_000_000).optional(),
  message: z.string().trim().max(300).optional(),
});
export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!env.DB) return jsonError("Database unavailable.", 503);
  const user = await getSessionUser();
  if (!user || (!isApprovedHospital(user) && !(isVerifiedClinician(user)&&user.role==="surgeon"))) return jsonError("Authorized case poster access required.",403);
  const { id } = await params;
  const owns = await env.DB.prepare(
    "SELECT id,is_emergency AS isEmergency,offered_fee_paise AS offeredFeePaise FROM cases WHERE id = ? AND (hospital_id = ? OR posted_by_user_id=?)",
  )
    .bind(id, user.hospitalId,user.id)
    .first<any>();
  if (!owns) return jsonError("Case not found.", 404);
  const result = await env.DB.prepare(
    "SELECT r.id,r.clinician_user_id AS clinicianId,r.proposed_fee_paise AS proposedFeePaise,r.message,r.status,r.created_at AS createdAt,r.eta_minutes AS etaMinutes,u.full_name AS clinicianName,u.role,cp.qualification FROM case_responses r JOIN users u ON u.id=r.clinician_user_id JOIN clinician_profiles cp ON cp.user_id=u.id WHERE r.case_id=? ORDER BY r.created_at ASC",
  )
    .bind(id)
    .all();
  const bids=await Promise.all((result.results as any[]).map(async r=>({...r,match:await scoreMatch({clinicianId:r.clinicianId,isEmergency:Boolean(owns.isEmergency),available:r.status==="available",etaMinutes:r.etaMinutes??null,offeredFeePaise:owns.offeredFeePaise,bidFeePaise:r.proposedFeePaise}),reliability:await reliabilityFor(r.clinicianId)})));return jsonOk({bids});
}
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!env.DB) return jsonError("Database unavailable.", 503);
  const user = await getSessionUser();
  if (!isVerifiedAnaesthetist(user))
    return jsonError("Verified anaesthetist access required.", 403);
  const parsed = bidSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid bid.");
  const { id } = await params;
  const open = await env.DB.prepare(
    "SELECT id, hospital_id AS hospitalId, bidding_enabled AS biddingEnabled FROM cases WHERE id = ? AND status = 'open'",
  )
    .bind(id)
    .first<{ id: string; hospitalId: string; biddingEnabled: number }>();
  if (!open) return jsonError("This case is not open for responses.", 409);
  if (parsed.data.proposedFeeRupees && !open.biddingEnabled)
    return jsonError(
      "Fee bidding is not enabled for this case.",
      409,
      "BIDDING_DISABLED",
    );
  await env.DB.prepare(
    "INSERT INTO case_responses (id, case_id, clinician_user_id, proposed_fee_paise, message, status) VALUES (?, ?, ?, ?, ?, 'available') ON CONFLICT(case_id, clinician_user_id) DO UPDATE SET proposed_fee_paise = COALESCE(excluded.proposed_fee_paise, case_responses.proposed_fee_paise), message = excluded.message, status = 'available', updated_at = CURRENT_TIMESTAMP",
  )
    .bind(
      crypto.randomUUID(),
      id,
      user.id,
      parsed.data.proposedFeeRupees
        ? parsed.data.proposedFeeRupees * 100
        : null,
      parsed.data.message ?? null,
    )
    .run();
  const owner = await env.DB.prepare(
    "SELECT h.owner_user_id AS id,u.mobile FROM hospitals h JOIN users u ON u.id=h.owner_user_id WHERE h.id = ?",
  )
    .bind(open.hospitalId)
    .first<{ id: string; mobile: string }>();
  if (owner)
    await notifyUser({
      userId: owner.id,
      caseId: id,
      kind: "case_response",
      title: "Anaesthetist available",
      body: parsed.data.proposedFeeRupees
        ? `${user.fullName} is available and proposed a fee.`
        : `${user.fullName} is available for this case.`,
      dedupeKey: `response:${id}:${user.id}:${parsed.data.proposedFeeRupees ?? "available"}:${parsed.data.message ?? ""}`,
      mobile: owner.mobile,
    });
  await auditCase(id, user.id, "bid_submitted", {
    proposedFeePaise: parsed.data.proposedFeeRupees
      ? parsed.data.proposedFeeRupees * 100
      : null,
  });
  return jsonOk(
    {
      response: {
        caseId: id,
        status: "available",
        proposedFeeRupees: parsed.data.proposedFeeRupees ?? null,
      },
    },
    201,
  );
}

export async function DELETE(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!env.DB) return jsonError("Database unavailable.", 503);
  const user = await getSessionUser();
  if (!isVerifiedAnaesthetist(user))
    return jsonError("Verified anaesthetist access required.", 403);
  const { id } = await params;
  const row = await env.DB.prepare(
    "SELECT h.owner_user_id AS ownerId,ou.mobile FROM case_responses r JOIN cases c ON c.id=r.case_id JOIN hospitals h ON h.id=c.hospital_id JOIN users ou ON ou.id=h.owner_user_id WHERE r.case_id=? AND r.clinician_user_id=? AND r.status='available' AND c.status='open'",
  )
    .bind(id, user.id)
    .first<{ ownerId: string; mobile: string }>();
  if (!row) return jsonError("Active bid not found.", 404);
  await env.DB.prepare(
    "UPDATE case_responses SET status='withdrawn',updated_at=CURRENT_TIMESTAMP WHERE case_id=? AND clinician_user_id=? AND status='available'",
  )
    .bind(id, user.id)
    .run();
  await notifyUser({
    userId: row.ownerId,
    caseId: id,
    kind: "bid_withdrawn",
    title: "Bid withdrawn",
    body: `${user.fullName} withdrew their fee proposal.`,
    dedupeKey: `bid_withdrawn:${id}:${user.id}`,
    mobile: row.mobile,
  });
  return jsonOk({ bid: { caseId: id, status: "withdrawn" } });
}
