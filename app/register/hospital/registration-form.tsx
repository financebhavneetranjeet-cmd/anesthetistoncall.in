"use client";

import Link from "@/components/native-link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock3,
  Loader2,
  MapPin,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OtpVerification } from "@/components/auth/otp-verification";
import { Label } from "@/components/ui/label";
import {
  clearRegistrationHandoff,
  readRegistrationHandoff,
} from "@/lib/auth/registration-handoff";

type PlaceSuggestion = { placeId: string; name: string; address: string };
type Place = PlaceSuggestion & {
  city: "Amritsar";
  latitude: number;
  longitude: number;
  googleMapsUri?: string;
};
type Step = "details" | "review" | "pending";
type MapsApi = {
  Map: new (element: HTMLElement, options: object) => {
    addListener(event: string, callback: (event: { latLng?: { lat(): number; lng(): number } }) => void): void;
    panTo(position: { lat: number; lng: number }): void;
    setZoom(zoom: number): void;
  };
  Marker: new (options: object) => { setPosition(position: { lat: number; lng: number }): void };
  Geocoder: new () => {
    geocode(request: object, callback: (results: Array<{ place_id?: string; formatted_address?: string }> | null, status: string) => void): void;
  };
  GeocoderStatus: { OK: string };
};

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...options?.headers },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new Error("Network error. Check your connection and try again.");
  }
  const data = (await response.json()) as T & {
    ok: boolean;
    error?: { message: string; code: string };
  };
  if (!response.ok)
    throw new Error(data.error?.message ?? "Something went wrong.");
  return data;
}

export function HospitalRegistrationForm() {
  const [step, setStep] = useState<Step>("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [place, setPlace] = useState<Place | null>(null);
  const [mapsMessage, setMapsMessage] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [mapsReady, setMapsReady] = useState(false);
  const [mapFallback, setMapFallback] = useState(false);
  const [searching, setSearching] = useState(false);
  const mapElement = useRef<HTMLDivElement | null>(null);
  const map = useRef<InstanceType<MapsApi["Map"]> | null>(null);
  const marker = useRef<InstanceType<MapsApi["Marker"]> | null>(null);
  const geocoder = useRef<InstanceType<MapsApi["Geocoder"]> | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const handoff = readRegistrationHandoff();
      if (!handoff || handoff.role !== "hospital") return;
      setChallengeId(handoff.challengeId);
      setMobile(handoff.mobile);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadMaps() {
      try {
        const data = await api<{ apiKey: string }>("/api/places/config");
        const mapsWindow = window as Window & {
          google?: { maps?: MapsApi };
          initHospitalPlaces?: () => void;
          gm_authFailure?: () => void;
        };
        const previousAuthFailure = mapsWindow.gm_authFailure;
        mapsWindow.gm_authFailure = () => {
          if (cancelled) return;
          setMapsReady(false);
          setMapFallback(true);
          setMapsMessage("The interactive map is temporarily unavailable. Search and select your hospital above; its verified Google location will still be saved.");
          previousAuthFailure?.();
        };
        const initialise = () => {
          const maps = mapsWindow.google?.maps;
          if (!maps || cancelled) return;
          if (mapElement.current && !map.current) {
            const centre = { lat: 31.634, lng: 74.8723 };
            map.current = new maps.Map(mapElement.current, {
              center: centre,
              zoom: 12,
              mapTypeControl: false,
              streetViewControl: false,
              fullscreenControl: false,
              gestureHandling: "greedy",
            });
            marker.current = new maps.Marker({ map: map.current, position: centre, draggable: true });
            geocoder.current = new maps.Geocoder();
            const choosePin = (position: { lat: number; lng: number }) => {
              marker.current?.setPosition(position);
              geocoder.current?.geocode({ location: position }, (results, status) => {
                if (status !== maps.GeocoderStatus.OK || !results?.[0]?.formatted_address) {
                  setError("Could not identify this map location. Please try another pin.");
                  return;
                }
                const address = results[0].formatted_address;
                if (!/amritsar/i.test(address) || !/punjab|\bpb\b/i.test(address)) {
                  setError("Please drop the pin within Amritsar, Punjab.");
                  return;
                }
                const hospitalName = query.trim();
                if (hospitalName.length < 2) {
                  setError("Type the hospital or clinic name first, then drop the pin.");
                  return;
                }
                setPlace({
                  placeId: `pin-${position.lat}-${position.lng}`,
                  name: hospitalName,
                  address,
                  city: "Amritsar",
                  latitude: position.lat,
                  longitude: position.lng,
                  googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${position.lat},${position.lng}`,
                });
                setSuggestions([]);
                setError(null);
                setMapsMessage(null);
              });
            };
            map.current.addListener("click", (event) => {
              if (event.latLng) choosePin({ lat: event.latLng.lat(), lng: event.latLng.lng() });
            });
            (marker.current as unknown as { addListener?: (event: string, callback: () => void) => void })?.addListener?.("dragend", () => {
              const position = (marker.current as unknown as { getPosition?: () => { lat(): number; lng(): number } })?.getPosition?.();
              if (position) choosePin({ lat: position.lat(), lng: position.lng() });
            });
          }
          setMapsReady(true);
          setMapsMessage(null);
        };
        if (mapsWindow.google?.maps) return initialise();
        mapsWindow.initHospitalPlaces = initialise;
        const script = document.createElement("script");
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(data.apiKey)}&callback=initHospitalPlaces&loading=async`;
        script.async = true;
        script.onerror = () =>
          !cancelled && (setMapFallback(true), setMapsMessage("The interactive map is temporarily unavailable. Search and select your hospital above."));
        document.head.appendChild(script);
      } catch (cause) {
        if (!cancelled) setMapsMessage((cause as Error).message);
      }
    }
    loadMaps();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (query.trim().length < 2 || place?.name === query) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        setSearching(true);
        const result = await api<{ suggestions: PlaceSuggestion[] }>(
          `/api/places/autocomplete?q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal },
        );
        setSuggestions(result.suggestions);
        setMapsMessage(
          result.suggestions.length
            ? null
            : "No Amritsar hospitals found. Try the full hospital or clinic name.",
        );
      } catch (cause) {
        if ((cause as Error).name !== "AbortError") {
          setSuggestions([]);
          setMapsMessage((cause as Error).message);
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, place?.name]);

  async function selectPlace(suggestion: PlaceSuggestion) {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ place: Place }>(
        `/api/places/details?placeId=${encodeURIComponent(suggestion.placeId)}`,
      );
      const selected = result.place;
      setPlace(selected);
      const position = { lat: selected.latitude, lng: selected.longitude };
      marker.current?.setPosition(position);
      map.current?.panTo(position);
      map.current?.setZoom(16);
      setQuery(selected.name);
      setSuggestions([]);
      setMapsMessage(null);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!challengeId || !place) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ registration: { status: string } }>("/api/hospitals/register", {
        method: "POST",
        body: JSON.stringify({
          challengeId,
          fullName,
          email,
          mobile,
          hospitalName: place.name,
          address: place.address,
          city: "Amritsar",
            googlePlaceId: place.placeId,
            latitude: place.latitude,
            longitude: place.longitude,
            googleMapsUri:
              place.googleMapsUri ??
              `https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}&query_place_id=${encodeURIComponent(place.placeId)}`,
        }),
      });
      clearRegistrationHandoff();
      if (result.registration.status === "approved")
        window.location.assign("/");
      else setStep("pending");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[#f3f7fb] px-3 py-4 text-slate-950 sm:px-4 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600"
        >
          <ArrowLeft className="size-4" /> Back to home
        </Link>
        <div className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_22px_70px_rgba(15,23,42,.1)] sm:mt-6 sm:rounded-[2rem]">
          <header className="bg-[#0b3159] p-5 text-white sm:p-9">
            <div className="flex items-start gap-3 sm:items-center">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-300 text-[#0b3159] sm:size-11 sm:rounded-2xl">
                <Building2 />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[.1em] text-cyan-200 sm:text-sm sm:tracking-[.12em]">
                  Hospital onboarding
                </p>
                <h1 className="font-serif text-2xl font-semibold sm:text-3xl">
                  Register your hospital
                </h1>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs sm:mt-7">
              <Progress
                active={step !== "details"}
                label="Details"
                number="1"
              />
              <Progress
                active={step === "review" || step === "pending"}
                label="OTP"
                number="2"
              />
              <Progress
                active={step === "pending"}
                label="Approval"
                number="3"
              />
            </div>
          </header>
          <section className="p-5 sm:p-9">
            {step === "details" && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-semibold">Authorised contact</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Use the mobile number responsible for hospital case
                    coordination.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Full name">
                    <Input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Authorised person"
                    />
                  </Field>
                  <Field label="Email (optional)">
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="hospital@example.com"
                    />
                  </Field>
                </div>
                <div className="border-t border-slate-200 pt-6">
                  <h2 className="text-xl font-semibold">
                    Hospital on Google Maps
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Search and select a hospital or clinic in Amritsar, Punjab.
                    The selected Google location will be verified before
                    registration.
                  </p>
                  <div className="relative mt-4">
                    <Search className="absolute left-3 top-3 size-5 text-slate-400" />
                    <Input
                      className="h-12 pl-10"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setPlace(null);
                      }}
                      placeholder="Search hospital or clinic in Amritsar"
                      autoComplete="off"
                      aria-label="Search hospital or clinic"
                      aria-expanded={suggestions.length > 0}
                    />
                    {searching && <Loader2 className="absolute right-3 top-3.5 size-5 animate-spin text-blue-700" aria-label="Searching" />}
                    {suggestions.length > 0 && (
                      <div className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                        {suggestions.map((item) => (
                          <button
                            type="button"
                            key={item.placeId}
                            onClick={() => selectPlace(item)}
                            className="flex w-full gap-3 border-b border-slate-100 p-3 text-left last:border-0 hover:bg-blue-50 focus:bg-blue-50 focus:outline-none"
                          >
                            <MapPin className="mt-0.5 size-5 shrink-0 text-blue-700" />
                            <span>
                              <strong className="block text-sm">
                                {item.name}
                              </strong>
                              <small className="text-slate-500">
                                {item.address}
                              </small>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {mapsMessage && (
                    <p className="mt-2 text-sm text-amber-700">{mapsMessage}</p>
                  )}
                  <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    <div className="relative">
                      {mapFallback ? <iframe title="Hospital location map" src={`https://www.google.com/maps?q=${place?.latitude ?? 31.634},${place?.longitude ?? 74.8723}&z=${place ? 16 : 12}&output=embed`} className="h-64 w-full border-0 sm:h-80" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /> : <div ref={mapElement} className="h-64 w-full sm:h-80" aria-label="Select hospital location on map" />}
                      {!mapsReady && !mapsMessage && <div className="absolute inset-0 grid place-items-center bg-slate-100/90 text-sm font-medium text-slate-600"><span className="flex items-center gap-2"><Loader2 className="size-5 animate-spin" /> Loading live map…</span></div>}
                    </div>
                    <p className="border-t border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
                      Search above, or type the hospital name and tap the map to drop the pin. You can drag the pin for an exact location.
                    </p>
                  </div>
                  {place && (
                    <div className="mt-3 overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50">
                      <div className="p-4">
                        <p className="flex items-center gap-2 font-semibold text-emerald-900">
                          <CheckCircle2 className="size-5" />
                          {place.name}
                        </p>
                        <p className="mt-1 text-sm text-emerald-800">
                          {place.address}
                        </p>
                        <p className="mt-1 text-xs text-emerald-700">
                          {place.latitude.toFixed(6)}, {place.longitude.toFixed(6)}
                        </p>
                        {place.googleMapsUri && (
                          <a
                            className="mt-2 inline-block text-sm font-semibold text-emerald-800 underline"
                            target="_blank"
                            rel="noreferrer"
                            href={place.googleMapsUri}
                          >
                            Open in Google Maps
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                {challengeId ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                      <CheckCircle2 className="mr-2 inline size-5" />
                      <strong>+91 {mobile}</strong> verified
                    </div>
                    <Button
                      type="button"
                      disabled={fullName.trim().length < 2 || !place}
                      onClick={() => setStep("review")}
                      className="h-12 w-full rounded-xl bg-blue-700"
                    >
                      Review registration
                    </Button>
                  </div>
                ) : (
                  <OtpVerification
                    mobile={mobile}
                    onMobileChange={setMobile}
                    purpose="registration"
                    beforeSend={() =>
                      fullName.trim().length < 2 || !place
                        ? "Enter contact details and select an Amritsar hospital from Google Maps."
                        : null
                    }
                    onVerified={(result) => {
                      if (!result.challengeId)
                        throw new Error(
                          "Mobile verification did not complete.",
                        );
                      setChallengeId(result.challengeId);
                      setError(null);
                      setStep("review");
                    }}
                  />
                )}
              </div>
            )}
            {step === "review" && place && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-semibold">
                    Review registration
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Your account will remain pending until admin verification.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 p-5 text-sm">
                  <Review label="Hospital" value={place.name} />
                  <Review label="Address" value={place.address} />
                  <Review label="Authorised contact" value={fullName} />
                  <Review
                    label="Verified mobile"
                    value={`+91 ${mobile}`}
                    last
                  />
                </div>
                <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                  <Clock3 className="mt-0.5 size-5 shrink-0" />
                  <p>
                    <strong>Admin approval required.</strong>
                    <br />
                    Case posting will unlock only after your hospital is
                    approved.
                  </p>
                </div>
                <Button
                  disabled={busy}
                  onClick={submit}
                  className="h-12 w-full rounded-xl bg-emerald-600 text-base hover:bg-emerald-700"
                >
                  {busy && <Loader2 className="animate-spin" />} Submit for
                  approval
                </Button>
              </div>
            )}
            {step === "pending" && (
              <div className="py-8 text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-full bg-amber-100 text-amber-700">
                  <Clock3 className="size-8" />
                </span>
                <h2 className="mt-5 text-2xl font-semibold">
                  Registration pending approval
                </h2>
                <p className="mx-auto mt-3 max-w-md text-slate-600">
                  Your mobile is verified and hospital details have been
                  submitted. Case posting will be enabled after admin approval.
                </p>
                <Button asChild className="mt-7 rounded-xl bg-blue-700">
                  <Link href="/account/pending">View verification status</Link>
                </Button>
              </div>
            )}
            {error && (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700"
              >
                {error}
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
function Progress({
  number,
  label,
  active,
}: {
  number: string;
  label: string;
  active: boolean;
}) {
  return (
    <div className={active ? "text-cyan-200" : "text-white"}>
      <span
        className={`mx-auto mb-1 grid size-7 place-items-center rounded-full ${active ? "bg-cyan-300 text-[#0b3159]" : "bg-white/15"}`}
      >
        {active ? <CheckCircle2 className="size-4" /> : number}
      </span>
      {label}
    </div>
  );
}
function Review({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <div
      className={`grid min-w-0 gap-1 py-3 sm:grid-cols-[150px_1fr] ${last ? "" : "border-b border-slate-100"}`}
    >
      <span className="text-slate-500">{label}</span>
      <strong className="break-words">{value}</strong>
    </div>
  );
}
