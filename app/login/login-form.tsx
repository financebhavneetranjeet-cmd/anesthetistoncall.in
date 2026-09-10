"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";

import { mobileSchema, otpSchema } from "@/lib/auth/otp";

type Step = "mobile" | "otp";

export function LoginForm({ signedInName }: { signedInName: string | null }) {
  const [busy, setBusy] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<Step>("mobile");
  const [error, setError] = useState<string | null>(null);
  async function requestOtp() {
    const result = mobileSchema.safeParse(mobile);
    if (!result.success) return setError(result.error.issues[0]?.message ?? "Invalid mobile number");
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/otp/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mobile: result.data, purpose: "login" }) });
      const data = await response.json() as { ok?: boolean; challengeId?: string; redirectTo?: string; error?: { message?: string } };
      if (!response.ok || !data.ok || !data.challengeId) throw new Error(data.error?.message ?? "Unable to send OTP.");
      setChallengeId(data.challengeId); setOtp(""); setStep("otp");
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to send OTP."); }
    finally { setBusy(false); }
  }
  async function verifyOtp() {
    const result = otpSchema.safeParse(otp);
    if (!result.success) return setError(result.error.issues[0]?.message ?? "Invalid OTP");
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/otp/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ challengeId, otp: result.data }) });
      const data = await response.json() as { ok?: boolean; challengeId?: string; redirectTo?: string; error?: { message?: string } };
      if (!response.ok || !data.ok || data.redirectTo !== "/cases") throw new Error(data.error?.message ?? "Unable to sign in.");
      window.location.assign("/cases");
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to sign in."); setBusy(false); }
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950 sm:grid sm:place-items-center"><section className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_28px_80px_rgba(15,23,42,.12)] lg:grid-cols-[.9fr_1.1fr]">
    <div className="hidden bg-[#0b3159] p-10 text-white lg:flex lg:flex-col lg:justify-between"><div><div className="mb-10 inline-grid size-12 place-items-center rounded-2xl bg-cyan-400 text-2xl font-black text-[#0b3159]">+</div><p className="text-sm font-semibold uppercase tracking-[.16em] text-cyan-200">Anesthetist on Call</p><h1 className="mt-4 text-4xl font-semibold leading-tight">One secure login for the verified clinical network.</h1></div><div className="space-y-4 text-sm text-blue-100"><p className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-cyan-300" /> Role-based access protects hospital and doctor workflows.</p><p className="flex gap-3"><Smartphone className="size-5 shrink-0 text-cyan-300" /> Sign in with a code sent to your registered mobile.</p></div></div>
    <div className="p-6 sm:p-10 lg:p-12"><Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950"><ArrowLeft className="size-4" /> Back to cases</Link><p className="text-sm font-bold uppercase tracking-[.14em] text-blue-700">Secure access</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Login to your account</h2><p className="mt-2 text-slate-600">{signedInName ? `Signed in with ChatGPT as ${signedInName}.` : "Verify your registered mobile to access your account."}</p>
      <div className="mt-8 space-y-6">
        <div className="space-y-2"><Label htmlFor="mobile">Mobile number</Label><div className="flex"><span className="grid h-11 place-items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm font-semibold">+91</span><Input id="mobile" inputMode="numeric" maxLength={10} value={mobile} disabled={step === "otp" || busy} onChange={(event) => setMobile(event.target.value.replace(/\D/g, ""))} className="h-11 rounded-l-none" placeholder="98765 43210" /></div></div>
        {step === "otp" && <div className="space-y-3"><Label>6-digit OTP</Label><InputOTP maxLength={6} value={otp} onChange={setOtp}><InputOTPGroup>{Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} />)}</InputOTPGroup></InputOTP><div className="flex items-center justify-between text-sm"><button type="button" className="font-semibold text-blue-700" disabled={busy} onClick={() => { setStep("mobile"); setOtp(""); setChallengeId(""); setError(null); }}>Change number</button><button type="button" disabled={busy} onClick={requestOtp} className="font-semibold text-blue-700">Resend OTP</button></div></div>}
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}<Button className="h-12 w-full rounded-xl bg-blue-700 text-base hover:bg-blue-800" disabled={busy} onClick={step === "mobile" ? requestOtp : verifyOtp}>{busy ? "Please wait…" : step === "mobile" ? "Send OTP" : "Verify & continue"}</Button><p className="text-center text-sm leading-5 text-slate-500">Your account permissions are checked securely after verification.</p><p className="text-center text-sm"><Link href="/admin" className="font-semibold text-blue-700">Administrator sign in with ChatGPT</Link></p></div>
    </div></section></main>;
}
