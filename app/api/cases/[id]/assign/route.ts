import { env } from "cloudflare:workers";
import { z } from "zod";
import { getSessionUser, isApprovedHospital } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
import { notifyUser } from "@/lib/server/notifications";
import { auditCase } from "@/lib/server/case-audit";
export async function POST(request: Request, { params }: { params: Promise<{id:string}> }) {
  if (!env.DB) return jsonError("Database unavailable.", 503); const user = await getSessionUser(); if (!isApprovedHospital(user)) return jsonError("Approved hospital access required.", 403);
  const parsed = z.object({ bidId: z.string().uuid() }).safeParse(await request.json().catch(() => null)); if (!parsed.success) return jsonError("Valid bid is required."); const { id } = await params;
  const bid = await env.DB.prepare("SELECT r.clinician_user_id AS clinicianId,u.mobile,r.proposed_fee_paise AS bidFee,c.offered_fee_paise AS postedFee FROM case_responses r JOIN cases c ON c.id = r.case_id JOIN users u ON u.id=r.clinician_user_id WHERE r.id = ? AND r.case_id = ? AND r.status = 'available' AND c.hospital_id = ? AND c.status = 'open'").bind(parsed.data.bidId, id, user.hospitalId).first<{clinicianId:string;mobile:string;bidFee:number|null;postedFee:number}>(); if (!bid) return jsonError("Available bid not found.", 404);
  const finalFee=bid.bidFee??bid.postedFee;
  const offered = await env.DB.prepare("UPDATE cases SET status='offered',assigned_clinician_user_id=?,assigned_at=NULL,final_agreed_fee_paise=?,fee_locked_at=CURRENT_TIMESTAMP WHERE id=? AND status='open' AND fee_locked_at IS NULL").bind(bid.clinicianId,finalFee,id).run();
  if (!offered.meta.changes) return jsonError("This case is no longer open.", 409);
  await env.DB.prepare("UPDATE case_responses SET status = CASE WHEN id = ? THEN 'selected' ELSE 'declined' END, updated_at = CURRENT_TIMESTAMP WHERE case_id = ? AND status = 'available'").bind(parsed.data.bidId, id).run();
  await notifyUser({userId:bid.clinicianId,caseId:id,kind:"bid_accepted",title:"Assignment awaiting your response",body:"The hospital selected you. Accept to unlock private contact and coordination details, or decline to reopen the case.",dedupeKey:`bid_accepted:${id}:${bid.clinicianId}`,mobile:bid.mobile});
  await auditCase(id,user.id,"bid_selected",{clinicianUserId:bid.clinicianId,postedFeePaise:bid.postedFee,bidFeePaise:bid.bidFee,finalAgreedFeePaise:finalFee});
  return jsonOk({ case: { id, status: "offered" } });
}
