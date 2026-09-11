"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Building2, CheckCircle2, Clock3, Loader2, MapPin, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { verifyMobile, type MobileVerificationState } from "@/lib/auth/widget";
import { Label } from "@/components/ui/label";

type PlaceSuggestion = { placeId: string; name: string; address: string };
type Place = PlaceSuggestion & { city: "Amritsar"; latitude: number; longitude: number; googleMapsUri?: string };
type Step = "details" | "review" | "pending";

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options?.headers } });
  const data = await response.json() as T & { ok: boolean; error?: { message: string; code: string } };
  if (!response.ok) throw new Error(data.error?.message ?? "Something went wrong.");
  return data;
}

export function HospitalRegistrationForm() {
  const [step, setStep] = useState<Step>("details");
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  const [fullName, setFullName] = useState(""); const [email, setEmail] = useState(""); const [mobile, setMobile] = useState("");
  const [query, setQuery] = useState(""); const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]); const [place, setPlace] = useState<Place | null>(null);
  const [mapsMessage, setMapsMessage] = useState<string | null>(null); const [challengeId, setChallengeId] = useState<string | null>(null);
  const [verificationState, setVerificationState] = useState<MobileVerificationState | null>(null);

  useEffect(() => {
    if (query.trim().length < 2 || place?.name === query) return;
    const controller = new AbortController(); const timer = setTimeout(async () => {
      try { const data = await api<{ suggestions: PlaceSuggestion[] }>(`/api/places/autocomplete?q=${encodeURIComponent(query)}`, { signal: controller.signal }); setSuggestions(data.suggestions); setMapsMessage(data.suggestions.length ? null : "No Amritsar hospitals found. Try the full hospital name."); }
      catch (cause) { if ((cause as Error).name !== "AbortError") { setSuggestions([]); setMapsMessage((cause as Error).message); } }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, place?.name]);

  async function selectPlace(suggestion: PlaceSuggestion) {
    setBusy(true); setError(null);
    try { const data = await api<{ place: Place }>(`/api/places/details?placeId=${encodeURIComponent(suggestion.placeId)}`); setPlace(data.place); setQuery(data.place.name); setSuggestions([]); }
    catch (cause) { setError((cause as Error).message); } finally { setBusy(false); }
  }

  async function sendOtp() {
    if (fullName.trim().length < 2 || mobile.length !== 10 || !place) return setError("Enter contact details and select an Amritsar hospital from Google Maps.");
    setBusy(true); setError(null); setVerificationState("loading");
    try { const data = await verifyMobile(mobile, "registration", { onState: setVerificationState }); if (!data.challengeId) throw new Error("Mobile verification did not complete."); setChallengeId(data.challengeId); setVerificationState(null); setStep("review"); }
    catch (cause) { setError((cause as Error).message); setVerificationState(null); } finally { setBusy(false); }
  }

  async function submit() {
    if (!challengeId || !place) return; setBusy(true); setError(null);
    try { await api("/api/hospitals/register", { method: "POST", body: JSON.stringify({ challengeId, fullName, email, mobile, hospitalName: place.name, address: place.address, city: "Amritsar", googlePlaceId: place.placeId, latitude: place.latitude, longitude: place.longitude }) }); setStep("pending"); }
    catch (cause) { setError((cause as Error).message); } finally { setBusy(false); }
  }

  return <main className="min-h-dvh bg-[#f3f7fb] px-3 py-4 text-slate-950 sm:px-4 sm:py-10"><div className="mx-auto max-w-3xl"><Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600"><ArrowLeft className="size-4" /> Back to home</Link><div className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_22px_70px_rgba(15,23,42,.1)] sm:mt-6 sm:rounded-[2rem]">
    <header className="bg-[#0b3159] p-5 text-white sm:p-9"><div className="flex items-start gap-3 sm:items-center"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cyan-300 text-[#0b3159] sm:size-11 sm:rounded-2xl"><Building2 /></span><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[.1em] text-cyan-200 sm:text-sm sm:tracking-[.12em]">Hospital onboarding</p><h1 className="font-serif text-2xl font-semibold sm:text-3xl">Register your hospital</h1></div></div><div className="mt-6 grid grid-cols-3 gap-2 text-center text-xs sm:mt-7"><Progress active={step !== "details"} label="Details" number="1" /><Progress active={step === "review" || step === "pending"} label="OTP" number="2" /><Progress active={step === "pending"} label="Approval" number="3" /></div></header>
    <section className="p-5 sm:p-9">
      {step === "details" && <div className="space-y-6"><div><h2 className="text-xl font-semibold">Authorised contact</h2><p className="mt-1 text-sm text-slate-500">Use the mobile number responsible for hospital case coordination.</p></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Full name"><Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Authorised person" /></Field><Field label="Email (optional)"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="hospital@example.com" /></Field></div><Field label="Mobile number"><div className="flex"><span className="grid place-items-center rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-3 text-sm">+91</span><Input className="rounded-l-none" inputMode="numeric" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))} placeholder="10-digit mobile" /></div></Field>
        <div className="border-t border-slate-200 pt-6"><h2 className="text-xl font-semibold">Hospital on Google Maps</h2><p className="mt-1 text-sm text-slate-500">Only hospitals located in Amritsar can register in this phase.</p><div className="relative mt-4"><Search className="absolute left-3 top-3 size-5 text-slate-400" /><Input className="h-12 pl-10" value={query} onChange={(e) => { setQuery(e.target.value); setPlace(null); }} placeholder="Search hospital name in Amritsar" />{suggestions.length > 0 && <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">{suggestions.map((item) => <button type="button" key={item.placeId} onClick={() => selectPlace(item)} className="flex w-full gap-3 border-b border-slate-100 p-3 text-left last:border-0 hover:bg-blue-50"><MapPin className="mt-0.5 size-5 shrink-0 text-blue-700" /><span><strong className="block text-sm">{item.name}</strong><small className="text-slate-500">{item.address}</small></span></button>)}</div>}</div>{mapsMessage && <p className="mt-2 text-sm text-amber-700">{mapsMessage}</p>}{place && <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="flex items-center gap-2 font-semibold text-emerald-900"><CheckCircle2 className="size-5" />{place.name}</p><p className="mt-1 text-sm text-emerald-800">{place.address}</p>{place.googleMapsUri && <a className="mt-1 inline-block text-sm font-semibold text-emerald-800 underline" target="_blank" rel="noreferrer" href={place.googleMapsUri}>Open in Google Maps</a>}</div>}</div>{verificationState && <p role="status" aria-live="polite" className="rounded-xl bg-blue-50 p-3 text-sm font-medium text-blue-800">{verificationState === "loading" ? "Opening secure OTP verification…" : verificationState === "awaiting-otp" ? "OTP sent. Enter the code in the MSG91 verification window." : "OTP accepted. Preparing registration…"}</p>}<Button aria-busy={busy} disabled={busy} onClick={sendOtp} className="h-12 w-full rounded-xl bg-blue-700 text-base hover:bg-blue-800">{busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Verify mobile with OTP</Button></div>}
      {step === "review" && place && <div className="space-y-6"><div><h2 className="text-2xl font-semibold">Review registration</h2><p className="mt-1 text-sm text-slate-500">Your account will remain pending until admin verification.</p></div><div className="rounded-2xl border border-slate-200 p-5 text-sm"><Review label="Hospital" value={place.name} /><Review label="Address" value={place.address} /><Review label="Authorised contact" value={fullName} /><Review label="Verified mobile" value={`+91 ${mobile}`} last /></div><div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><Clock3 className="mt-0.5 size-5 shrink-0" /><p><strong>Admin approval required.</strong><br />Case posting will unlock only after your hospital is approved.</p></div><Button disabled={busy} onClick={submit} className="h-12 w-full rounded-xl bg-emerald-600 text-base hover:bg-emerald-700">{busy && <Loader2 className="animate-spin" />} Submit for approval</Button></div>}
      {step === "pending" && <div className="py-8 text-center"><span className="mx-auto grid size-16 place-items-center rounded-full bg-amber-100 text-amber-700"><Clock3 className="size-8" /></span><h2 className="mt-5 text-2xl font-semibold">Registration pending approval</h2><p className="mx-auto mt-3 max-w-md text-slate-600">Your mobile is verified and hospital details have been submitted. Case posting will be enabled after admin approval.</p><Button asChild className="mt-7 rounded-xl bg-blue-700"><Link href="/account/pending">View verification status</Link></Button></div>}
      {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
    </section></div></div></main>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="min-w-0 space-y-2"><Label>{label}</Label>{children}</div>; }
function Progress({ number, label, active }: { number: string; label: string; active: boolean }) { return <div className={active ? "text-cyan-200" : "text-white"}><span className={`mx-auto mb-1 grid size-7 place-items-center rounded-full ${active ? "bg-cyan-300 text-[#0b3159]" : "bg-white/15"}`}>{active ? <CheckCircle2 className="size-4" /> : number}</span>{label}</div>; }
function Review({ label, value, last = false }: { label: string; value: string; last?: boolean }) { return <div className={`grid min-w-0 gap-1 py-3 sm:grid-cols-[150px_1fr] ${last ? "" : "border-b border-slate-100"}`}><span className="text-slate-500">{label}</span><strong className="break-words">{value}</strong></div>; }
