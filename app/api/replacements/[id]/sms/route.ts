import { env } from "cloudflare:workers";
import { getSessionUser, isVerifiedAnaesthetist } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
import { EMERGENCY_AVAILABLE_ANAESTHETISTS_SQL } from "@/lib/server/emergency-availability.mjs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!env.DB) return jsonError("Database unavailable.", 503);
  const user = await getSessionUser();
  if (!isVerifiedAnaesthetist(user)) return jsonError("Verified anaesthetist access required.", 403);
  const { id } = await params;
  const item = await env.DB.prepare(`SELECT c.procedure_name AS procedureName,c.scheduled_at AS scheduledAt,c.duration_minutes AS durationMinutes,c.offered_fee_paise AS offeredFeePaise,h.name AS hospitalName,h.city
    FROM cases c JOIN hospitals h ON h.id=c.hospital_id
    JOIN users owner ON owner.id=h.owner_user_id
    WHERE c.id=? AND c.posted_by_user_id=? AND c.status='open' AND datetime(c.scheduled_at)>CURRENT_TIMESTAMP
      AND h.approval_status='approved' AND owner.status='verified' AND owner.account_status='active'
      AND EXISTS(SELECT 1 FROM case_audit_events e WHERE e.case_id=c.id AND e.event_type='replacement_requested')`)
    .bind(id, user.id).first<{ procedureName: string; scheduledAt: string; durationMinutes: number; offeredFeePaise: number; hospitalName: string; city: string }>();
  if (!item) return jsonError("An open replacement request belonging to you is required.", 404);
  // Contact details are only returned to the verified owner of this open request.
  const available = await env.DB.prepare(`SELECT u.full_name AS name,u.mobile FROM (${EMERGENCY_AVAILABLE_ANAESTHETISTS_SQL}) a
    JOIN users u ON u.id=a.clinicianId JOIN clinician_profiles cp ON cp.user_id=u.id
    WHERE u.id<>? AND lower(cp.city)=lower(?) ORDER BY u.full_name`).bind(user.id, item.city).all<{ name: string; mobile: string }>();
  const seen = new Set<string>();
  const recipients = available.results.flatMap(row => {
    const digits = row.mobile.replace(/\D/g, "");
    const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(local) || seen.has(local)) return [];
    seen.add(local);
    return [{ name: row.name, number: `+91${local}` }];
  });
  const time = new Date(item.scheduledAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: true });
  const message = `${user.fullName}: Anaesthetist replacement needed at ${item.hospitalName}, ${item.city}. Procedure: ${item.procedureName}. Reporting: ${time} IST. Duration: ${item.durationMinutes} min. Fee: Rs ${item.offeredFeePaise / 100}. Please respond if available: https://anesthetistoncall.in/cases`;
  return jsonOk({ recipients, message });
}
