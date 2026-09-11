import { env } from "cloudflare:workers";
import { getSessionUser, isVerifiedPlatformUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";

export async function GET() {
  const viewer = await getSessionUser();
  if (!isVerifiedPlatformUser(viewer)) return jsonError("Verified member access required.", 403, "VERIFIED_MEMBER_REQUIRED");
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  const result = await env.DB.prepare(`SELECT u.full_name AS fullName, u.role, cp.qualification, cp.city,
    CASE WHEN cp.availability_status = 'available' AND datetime(cp.available_until) > CURRENT_TIMESTAMP THEN 'available' ELSE 'unavailable' END AS availabilityStatus,
    CASE WHEN datetime(cp.available_until) > CURRENT_TIMESTAMP THEN cp.available_until ELSE NULL END AS availableUntil
    FROM clinician_profiles cp JOIN users u ON u.id = cp.user_id WHERE cp.verification_status = 'verified' AND u.status = 'verified' ORDER BY availabilityStatus DESC, u.full_name ASC`).all();
  return jsonOk({ members: result.results });
}
