import { env } from "cloudflare:workers";
import { z } from "zod";
import { mobileSchema } from "@/lib/auth/otp";
import { jsonError, jsonOk } from "@/lib/server/http";
import { createSession } from "@/lib/server/session";
import { getVerifiedHospitalPlace, GooglePlacesError } from "@/lib/server/google-places";

const registrationSchema = z.object({
  challengeId: z.string().uuid(), fullName: z.string().trim().min(2).max(100), mobile: mobileSchema,
  email: z.string().trim().email().optional().or(z.literal("")), googlePlaceId: z.string().trim().min(3).max(200),
});

export async function POST(request: Request) {
  if (!env.DB) return jsonError("Registration database is unavailable.", 503, "DB_UNAVAILABLE");
  const parsed = registrationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Please check the registration details.");
  const data = parsed.data;
  let place;
  try { place = await getVerifiedHospitalPlace(data.googlePlaceId); }
  catch (error) {
    if (error instanceof GooglePlacesError) return jsonError(error.message, error.status, error.code);
    return jsonError("Unable to verify this hospital with Google Maps.", 502, "MAPS_ERROR");
  }
  const challenge = await env.DB.prepare("SELECT id FROM otp_challenges WHERE id = ? AND mobile = ? AND purpose = 'registration' AND status = 'verified' AND consumed_at IS NULL AND datetime(expires_at) > CURRENT_TIMESTAMP LIMIT 1")
    .bind(data.challengeId, data.mobile).first<{ id: string }>();
  if (!challenge) return jsonError("Mobile verification is missing or expired.", 409, "MOBILE_NOT_VERIFIED");
  const existing = await env.DB.prepare("SELECT id FROM users WHERE mobile = ? LIMIT 1").bind(data.mobile).first<{ id: string }>();
  if (existing) return jsonError("This mobile number is already registered. Please login.", 409, "MOBILE_EXISTS");
  const userId = crypto.randomUUID(); const hospitalId = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, mobile, email, full_name, role, status) VALUES (?, ?, ?, ?, 'hospital', 'pending')").bind(userId, data.mobile, data.email || null, data.fullName),
    env.DB.prepare("INSERT INTO hospitals (id, owner_user_id, name, address, city, google_place_id, latitude, longitude, google_maps_url, approval_status) VALUES (?, ?, ?, ?, 'Amritsar', ?, ?, ?, ?, 'pending')").bind(hospitalId, userId, place.name, place.address, place.placeId, String(place.latitude), String(place.longitude), place.googleMapsUri),
    env.DB.prepare("UPDATE otp_challenges SET consumed_at = CURRENT_TIMESTAMP WHERE id = ?").bind(challenge.id),
  ]);
  await createSession(userId);
  return jsonOk({ registration: { id: hospitalId, status: "pending", message: "Registration submitted for admin approval." } }, 201);
}
