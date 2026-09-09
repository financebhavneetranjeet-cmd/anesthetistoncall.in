import { env } from "cloudflare:workers";
import { z } from "zod";
import { getSessionUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
export async function POST(request: Request, { params }: { params: Promise<{id:string}> }) {
  if (!env.DB) return jsonError("Database unavailable.", 503); const user = await getSessionUser(); if (!user?.hospitalId) return jsonError("Hospital access required.", 403);
  const parsed = z.object({ bidId: z.string().uuid() }).safeParse(await request.json().catch(() => null)); if (!parsed.success) return jsonError("Valid bid is required."); const { id } = await params;
  const bid = await env.DB.prepare("SELECT r.clinician_user_id AS clinicianId FROM case_responses r JOIN cases c ON c.id = r.case_id WHERE r.id = ? AND r.case_id = ? AND r.status = 'available' AND c.hospital_id = ? AND c.status = 'open'").bind(parsed.data.bidId, id, user.hospitalId).first<{clinicianId:string}>(); if (!bid) return jsonError("Available bid not found.", 404);
  await env.DB.batch([env.DB.prepare("UPDATE cases SET status = 'assigned', assigned_clinician_user_id = ?, assigned_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'open'").bind(bid.clinicianId, id), env.DB.prepare("UPDATE case_responses SET status = CASE WHEN id = ? THEN 'accepted' ELSE 'declined' END, updated_at = CURRENT_TIMESTAMP WHERE case_id = ? AND status = 'available'").bind(parsed.data.bidId, id), env.DB.prepare("INSERT INTO notifications (id, user_id, case_id, kind, title, body) VALUES (?, ?, ?, 'bid_accepted', 'Case assigned to you', 'Open the case to view the private coordination details.')").bind(crypto.randomUUID(), bid.clinicianId, id)]);
  return jsonOk({ case: { id, status: "assigned" } });
}
