import { env } from "cloudflare:workers";
import { isAdmin } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/server/http";
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return jsonError("Admin access required.", 403);
  if (!env.DB) return jsonError("Database unavailable.", 503);
  const { id } = await params;
  const row = await env.DB.prepare("SELECT procedure_name AS procedureName FROM cases WHERE id = ? AND status = 'pending_approval'").bind(id).first<{procedureName:string}>();
  if (!row) return jsonError("Pending case not found.", 404);
  const clinicians = await env.DB.prepare("SELECT u.id FROM users u JOIN clinician_profiles cp ON cp.user_id = u.id WHERE u.status = 'verified' AND cp.verification_status = 'verified'").all<{id:string}>();
  await env.DB.batch([env.DB.prepare("UPDATE cases SET status = 'open', approved_at = CURRENT_TIMESTAMP WHERE id = ?").bind(id), ...clinicians.results.map((c) => env.DB.prepare("INSERT INTO notifications (id, user_id, case_id, kind, title, body) VALUES (?, ?, ?, 'case_open', 'New approved case', ?)").bind(crypto.randomUUID(), c.id, id, `${row.procedureName} is open for bids.`))]);
  return jsonOk({ case: { id, status: "open" }, alertedClinicians: clinicians.results.length });
}
