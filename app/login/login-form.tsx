"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";

import { verifyMobile, type MobileVerificationState } from "@/lib/auth/widget";



export function LoginForm({ signedInName }: { signedInName: string | null }) {
  const [busy, setBusy] = useState(false);

  const [mobile, setMobile] = useState("");


  const [error, setError] = useState<string | null>(null);
  const [verificationState, setVerificationState] = useState<MobileVerificationState | null>(null);
  async function requestOtp() {
    setBusy(true); setError(null); setVerificationState("loading");
    try {
      const result = await verifyMobile(mobile, "login", { onState: setVerificationState });
      if (result.redirectTo !== "/cases" && result.redirectTo !== "/admin" && result.redirectTo !== "/account/pending") throw new Error("Unable to sign in. Please retry.");
      window.location.assign(result.redirectTo);
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to sign in."); setBusy(false); setVerificationState(null); }
  }

  return <main className="min-h-dvh bg-slate-50 px-3 py-4 text-slate-950 sm:grid sm:place-items-center sm:px-4 sm:py-8"><section className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_28px_80px_rgba(15,23,42,.12)] sm:rounded-[2rem] lg:grid-cols-[.9fr_1.1fr]">
    <div className="hidden bg-[#0b3159] p-10 text-white lg:flex lg:flex-col lg:justify-between"><div><div className="mb-10 inline-grid size-12 place-items-center rounded-2xl bg-cyan-400 text-2xl font-black text-[#0b3159]">+</div><p className="text-sm font-semibold uppercase tracking-[.16em] text-cyan-200">Anesthetist on Call</p><h1 className="mt-4 text-4xl font-semibold leading-tight">One secure login for the verified clinical network.</h1></div><div className="space-y-4 text-sm text-blue-100"><p className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-cyan-300" /> Role-based access protects hospital and doctor workflows.</p><p className="flex gap-3"><Smartphone className="size-5 shrink-0 text-cyan-300" /> Sign in with a code sent to your registered mobile.</p></div></div>
    <div className="p-5 sm:p-10 lg:p-12"><Link href="/" className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950 sm:mb-8"><ArrowLeft className="size-4" /> Back to cases</Link><p className="text-sm font-bold uppercase tracking-[.12em] text-blue-700 sm:tracking-[.14em]">Secure access</p><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Login to your account</h2><p className="mt-2 leading-6 text-slate-600">{signedInName ? `Signed in with ChatGPT as ${signedInName}.` : "Verify your registered mobile to access your account."}</p>
      <div className="mt-8 space-y-6">
        <div className="space-y-2"><Label htmlFor="mobile">Mobile number</Label><div className="flex"><span className="grid h-11 place-items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm font-semibold">+91</span><Input id="mobile" inputMode="numeric" maxLength={10} value={mobile} disabled={busy} onChange={(event) => setMobile(event.target.value.replace(/\D/g, ""))} className="h-11 rounded-l-none" placeholder="98765 43210" /></div></div>
        {verificationState && <p role="status" aria-live="polite" className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800">{verificationState === "loading" ? "Opening secure OTP verification…" : verificationState === "awaiting-otp" ? "OTP sent. Enter the code in the MSG91 verification window." : "OTP accepted. Signing you in securely…"}</p>}
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}<Button aria-busy={busy} className="h-12 w-full rounded-xl bg-blue-700 text-base hover:bg-blue-800" disabled={busy} onClick={requestOtp}>{busy ? "Complete mobile verification…" : "Verify mobile & sign in"}</Button><p className="text-center text-sm leading-5 text-slate-500">Hospital · Anaesthetist · Surgeon · Admin. Your role is assigned securely to your registered number.</p><p className="text-center text-sm"><a href="/signin-with-chatgpt?return_to=%2Fadmin" target="_top" className="font-semibold text-blue-700">Administrator recovery with ChatGPT</a></p></div>
    </div></section></main>;
}
