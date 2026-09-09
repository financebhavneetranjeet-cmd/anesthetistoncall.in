import { env } from "cloudflare:workers";
import { jsonError, jsonOk } from "@/lib/server/http";

export async function GET(request: Request) {
  const placeId = new URL(request.url).searchParams.get("placeId")?.trim();
  if (!placeId) return jsonError("Place ID is required.");
  if (!env.GOOGLE_MAPS_API_KEY) return jsonError("Google Maps is not configured yet.", 503, "MAPS_NOT_CONFIGURED");
  const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, { headers: { "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY, "X-Goog-FieldMask": "id,displayName,formattedAddress,location,addressComponents,googleMapsUri" } });
  if (!response.ok) return jsonError("Unable to load this hospital.", 502, "MAPS_ERROR");
  const place = await response.json() as { id: string; displayName?: { text?: string }; formattedAddress?: string; location?: { latitude?: number; longitude?: number }; addressComponents?: Array<{ longText?: string; types?: string[] }>; googleMapsUri?: string };
  const city = place.addressComponents?.find((part) => part.types?.includes("locality"))?.longText ?? "";
  if (!/amritsar/i.test(`${city} ${place.formattedAddress ?? ""}`)) return jsonError("Please select a hospital in Amritsar.", 422, "OUTSIDE_AMRITSAR");
  return jsonOk({ place: { placeId: place.id, name: place.displayName?.text ?? "Hospital", address: place.formattedAddress ?? "", city: "Amritsar", latitude: place.location?.latitude, longitude: place.location?.longitude, googleMapsUri: place.googleMapsUri } });
}
