import { env } from "cloudflare:workers";
import { z } from "zod";
import { getSessionUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
const bidSchema = z.object({ proposedFeeRupees: z.number().int().positive().max(1_000_000), message: z.string().trim().max(300).optional() });
export async function GET(_: Request, { params }: { params: Promise<{id:string}> }) {
  if (!env.DB) return jsonError("Database unavailable.", 503); const user = await getSessionUser(); if (!user?.hospitalId) return jsonError("Hospital access required.", 403);
  const { id } = await params; const owns = await env.DB.prepare("SELECT id FROM cases WHERE id = ? AND hospital_id = ?").bind(id, user.hospitalId).first(); if (!owns) return jsonError("Case not found.", 404);
  const result = await env.DB.prepare("SELECT r.id, r.proposed_fee_paise AS proposedFeePaise, r.message, r.status, r.created_at AS createdAt, u.full_name AS clinicianName, u.role, cp.qualification FROM case_responses r JOIN users u ON u.id = r.clinician_user_id JOIN clinician_profiles cp ON cp.user_id = u.id WHERE r.case_id = ? ORDER BY r.created_at ASC").bind(id).all(); return jsonOk({ bids: result.results });
}
export async function POST(request: Request, { params }: { params: Promise<{id:string}> }) {
  if (!env.DB) return jsonError("Database unavailable.", 503); const user = await getSessionUser();
  if (!user || !["anesthetist","surgeon"].includes(user.role) || user.status !== "verified" || user.clinicianVerificationStatus !== "verified") return jsonError("Verified clinician access required.", 403);
  const parsed = bidSchema.safeParse(await request.json().catch(() => null)); if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid bid."); const { id } = await params;
  const open = await env.DB.prepare("SELECT id, hospital_id AS hospitalId FROM cases WHERE id = ? AND status = 'open'").bind(id).first<{id:string;hospitalId:string}>(); if (!open) return jsonError("This case is not open for bids.", 409);
  await env.DB.prepare("INSERT INTO case_responses (id, case_id, clinician_user_id, proposed_fee_paise, message, status) VALUES (?, ?, ?, ?, ?, 'available') ON CONFLICT(case_id, clinician_user_id) DO UPDATE SET proposed_fee_paise = excluded.proposed_fee_paise, message = excluded.message, status = 'available', updated_at = CURRENT_TIMESTAMP").bind(crypto.randomUUID(), id, user.id, parsed.data.proposedFeeRupees * 100, parsed.data.message ?? null).run();
  const owner = await env.DB.prepare("SELECT owner_user_id AS id FROM hospitals WHERE id = ?").bind(open.hospitalId).first<{id:string}>(); if (owner) await env.DB.prepare("INSERT INTO notifications (id, user_id, case_id, kind, title, body) VALUES (?, ?, ?, 'new_bid', 'New case bid', ?)").bind(crypto.randomUUID(), owner.id, id, `${user.fullName} submitted a fee proposal.`).run();
  return jsonOk({ bid: { caseId: id, status: "available" } }, 201);
}
