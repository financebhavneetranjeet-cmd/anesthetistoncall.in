import { env } from "cloudflare:workers";
import { z } from "zod";
import { getSessionUser, isVerifiedClinician } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";

const schema = z.object({ availableUntil: z.string().datetime() });
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Clinician login required.", 401, "LOGIN_REQUIRED");
  if (!isVerifiedClinician(user)) return jsonError("PMC verification is required before publishing availability.", 403, "VERIFICATION_REQUIRED");
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Choose a valid expiry time.");
  const until = new Date(parsed.data.availableUntil); if (until.getTime() <= Date.now() || until.getTime() > Date.now() + 24 * 60 * 60_000) return jsonError("Availability must expire within the next 24 hours.");
  await env.DB.prepare("UPDATE clinician_profiles SET availability_status = 'available', available_until = ? WHERE id = ?").bind(until.toISOString(), user.clinicianId).run();
  return jsonOk({ availability: { status: "available", availableUntil: until.toISOString() } });
}

export async function DELETE() {
  const user = await getSessionUser(); if (!user) return jsonError("Clinician login required.", 401, "LOGIN_REQUIRED");
  if (!isVerifiedClinician(user)) return jsonError("PMC verification is required before changing availability.", 403, "VERIFICATION_REQUIRED");
  if (!env.DB) return jsonError("Database unavailable.", 503, "DB_UNAVAILABLE");
  await env.DB.prepare("UPDATE clinician_profiles SET availability_status = 'unavailable', available_until = NULL WHERE id = ?").bind(user.clinicianId).run();
  return jsonOk({ availability: { status: "unavailable", availableUntil: null } });
}
