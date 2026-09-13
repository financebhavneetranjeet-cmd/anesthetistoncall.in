import { env } from "cloudflare:workers";

export type VerifiedHospitalPlace = {
  placeId: string;
  name: string;
  address: string;
  city: "Amritsar";
  latitude: number;
  longitude: number;
  googleMapsUri: string;
};

type AddressComponent = { longText?: string; shortText?: string; types?: string[] };
type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  addressComponents?: AddressComponent[];
  googleMapsUri?: string;
  primaryType?: string;
  types?: string[];
};

export class GooglePlacesError extends Error {
  constructor(message: string, public status: number, public code: string) { super(message); }
}

const allowedMedicalTypes = new Set(["hospital", "medical_clinic", "doctor"]);

function component(place: GooglePlace, ...types: string[]) {
  return place.addressComponents?.find((part) => types.some((type) => part.types?.includes(type)));
}

export function verifyAmritsarHospital(place: GooglePlace): VerifiedHospitalPlace {
  const city = component(place, "locality", "postal_town", "administrative_area_level_3")?.longText ?? "";
  const district = component(place, "administrative_area_level_2")?.longText ?? "";
  const state = component(place, "administrative_area_level_1")?.longText ?? "";
  const country = component(place, "country")?.shortText ?? "";
  const latitude = place.location?.latitude;
  const longitude = place.location?.longitude;
  const isMedical = allowedMedicalTypes.has(place.primaryType ?? "") || place.types?.some((type) => allowedMedicalTypes.has(type));
  const isAmritsar = /\bamritsar\b/i.test(city) || /\bamritsar\b/i.test(district);
  if (!isMedical) throw new GooglePlacesError("Please select a hospital or clinic from Google Maps.", 422, "NOT_A_HOSPITAL");
  if (!isAmritsar || !/^punjab$/i.test(state) || country.toUpperCase() !== "IN") {
    throw new GooglePlacesError("For the current launch, only hospitals and clinics in Amritsar, Punjab can register.", 422, "OUTSIDE_AMRITSAR");
  }
  if (!place.id || !place.displayName?.text || !place.formattedAddress || typeof latitude !== "number" || typeof longitude !== "number" || !place.googleMapsUri) {
    throw new GooglePlacesError("Google Maps did not return complete details for this location. Please select another listing.", 422, "INCOMPLETE_PLACE");
  }
  return { placeId: place.id, name: place.displayName.text, address: place.formattedAddress, city: "Amritsar", latitude, longitude, googleMapsUri: place.googleMapsUri };
}

export async function getVerifiedHospitalPlace(placeId: string): Promise<VerifiedHospitalPlace> {
  if (!env.GOOGLE_MAPS_API_KEY) throw new GooglePlacesError("Hospital search needs Google Maps configuration before it can be used.", 503, "MAPS_NOT_CONFIGURED");
  const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: {
      "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY,
      Referer: "https://anesthetist-on-call-foundation.drbhavneets.chatgpt.site/",
      "X-Goog-FieldMask": "id,displayName,formattedAddress,location,addressComponents,googleMapsUri,primaryType,types",
    },
  });
  if (!response.ok) throw new GooglePlacesError("Unable to verify this hospital with Google Maps.", 502, "MAPS_ERROR");
  return verifyAmritsarHospital(await response.json() as GooglePlace);
}
