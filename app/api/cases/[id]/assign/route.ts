import { env } from "cloudflare:workers";
import { z } from "zod";
import { getSessionUser, isApprovedHospital } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
import { notifyUser } from "@/lib/server/notifications";
export async function POST(request: Request, { params }: { params: Promise<{id:string}> }) {
  if (!env.DB) return jsonError("Database unavailable.", 503); const user = await getSessionUser(); if (!isApprovedHospital(user)) return jsonError("Approved hospital access required.", 403);
  const parsed = z.object({ bidId: z.string().uuid() }).safeParse(await request.json().catch(() => null)); if (!parsed.success) return jsonError("Valid bid is required."); const { id } = await params;
  const bid = await env.DB.prepare("SELECT r.clinician_user_id AS clinicianId,u.mobile FROM case_responses r JOIN cases c ON c.id = r.case_id JOIN users u ON u.id=r.clinician_user_id WHERE r.id = ? AND r.case_id = ? AND r.status = 'available' AND c.hospital_id = ? AND c.status = 'open'").bind(parsed.data.bidId, id, user.hospitalId).first<{clinicianId:string;mobile:string}>(); if (!bid) return jsonError("Available bid not found.", 404);
  await env.DB.batch([env.DB.prepare("UPDATE cases SET status = 'offered', assigned_clinician_user_id = ? WHERE id = ? AND status = 'open'").bind(bid.clinicianId, id), env.DB.prepare("UPDATE case_responses SET status = CASE WHEN id = ? THEN 'selected' ELSE 'declined' END, updated_at = CURRENT_TIMESTAMP WHERE case_id = ? AND status = 'available'").bind(parsed.data.bidId, id)]);
  await notifyUser({userId:bid.clinicianId,caseId:id,kind:"bid_accepted",title:"Case assigned to you",body:"Your bid was selected. Private coordination details are now available.",dedupeKey:`bid_accepted:${id}:${bid.clinicianId}`,mobile:bid.mobile});
  return jsonOk({ case: { id, status: "offered" } });
}
