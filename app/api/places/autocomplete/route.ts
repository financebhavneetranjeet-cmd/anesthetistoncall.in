import { env } from "cloudflare:workers";
import { jsonError, jsonOk } from "@/lib/server/http";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) return jsonOk({ suggestions: [] });
  if (!env.GOOGLE_MAPS_API_KEY) return jsonError("Hospital search needs Google Maps configuration before it can be used.", 503, "MAPS_NOT_CONFIGURED");
  const response = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
      Referer: "https://anesthetist-on-call-foundation.drbhavneets.chatgpt.site/",
    },
    body: JSON.stringify({ input: query, includedPrimaryTypes: ["hospital", "medical_clinic", "doctor"], includedRegionCodes: ["in"], languageCode: "en", regionCode: "in", locationRestriction: { circle: { center: { latitude: 31.634, longitude: 74.8723 }, radius: 40000 } } }),
  });
  if (!response.ok) return jsonError("Hospital search is temporarily unavailable.", 502, "MAPS_ERROR");
  const data = await response.json() as { suggestions?: Array<{ placePrediction?: { placeId?: string; text?: { text?: string }; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } } } }> };
  const suggestions = (data.suggestions ?? []).flatMap(({ placePrediction }) => placePrediction?.placeId ? [{ placeId: placePrediction.placeId, name: placePrediction.structuredFormat?.mainText?.text ?? placePrediction.text?.text ?? "Hospital", address: placePrediction.structuredFormat?.secondaryText?.text ?? "Amritsar" }] : []);
  return jsonOk({ suggestions });
}
