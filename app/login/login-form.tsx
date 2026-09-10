"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS, type UserRole } from "@/lib/auth/roles";
import { mobileSchema, otpSchema } from "@/lib/auth/otp";

type Step = "mobile" | "otp" | "complete";

export function LoginForm({ signedInName }: { signedInName: string | null }) {
  const [role, setRole] = useState<UserRole>("anesthetist");
  const [mobile, setMobile] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<Step>("mobile");
  const [error, setError] = useState<string | null>(null);
  function requestOtp() { const result = mobileSchema.safeParse(mobile); if (!result.success) return setError(result.error.issues[0]?.message ?? "Invalid mobile number"); setError(null); setStep("otp"); }
  function verifyOtp() { const result = otpSchema.safeParse(otp); if (!result.success) return setError(result.error.issues[0]?.message ?? "Invalid OTP"); setError(null); setStep("complete"); }

  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950 sm:grid sm:place-items-center"><section className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_28px_80px_rgba(15,23,42,.12)] lg:grid-cols-[.9fr_1.1fr]">
    <div className="hidden bg-[#0b3159] p-10 text-white lg:flex lg:flex-col lg:justify-between"><div><div className="mb-10 inline-grid size-12 place-items-center rounded-2xl bg-cyan-400 text-2xl font-black text-[#0b3159]">+</div><p className="text-sm font-semibold uppercase tracking-[.16em] text-cyan-200">Anesthetist on Call</p><h1 className="mt-4 text-4xl font-semibold leading-tight">One secure login for the verified clinical network.</h1></div><div className="space-y-4 text-sm text-blue-100"><p className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-cyan-300" /> Role-based access protects hospital and doctor workflows.</p><p className="flex gap-3"><Smartphone className="size-5 shrink-0 text-cyan-300" /> Mobile OTP fields are ready for the authenticated account flow.</p></div></div>
    <div className="p-6 sm:p-10 lg:p-12"><Link href="/" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950"><ArrowLeft className="size-4" /> Back to cases</Link><p className="text-sm font-bold uppercase tracking-[.14em] text-blue-700">Secure access</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">{step === "complete" ? "Login UI verified" : "Login to your account"}</h2><p className="mt-2 text-slate-600">{signedInName ? `Signed in with ChatGPT as ${signedInName}.` : "Choose your role and verify your registered mobile."}</p>
      {step !== "complete" ? <div className="mt-8 space-y-6"><fieldset><legend className="mb-3 text-sm font-semibold">I am a</legend><div className="grid grid-cols-2 gap-2">{(["hospital", "anesthetist", "surgeon", "admin"] as UserRole[]).map((item) => <button key={item} type="button" onClick={() => setRole(item)} className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${role === item ? "border-blue-600 bg-blue-50 text-blue-800 ring-2 ring-blue-100" : "border-slate-200 hover:border-slate-400"}`}>{ROLE_LABELS[item]}</button>)}</div></fieldset>
        <div className="space-y-2"><Label htmlFor="mobile">Mobile number</Label><div className="flex"><span className="grid h-11 place-items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm font-semibold">+91</span><Input id="mobile" inputMode="numeric" maxLength={10} value={mobile} disabled={step === "otp"} onChange={(event) => setMobile(event.target.value.replace(/\D/g, ""))} className="h-11 rounded-l-none" placeholder="98765 43210" /></div></div>
        {step === "otp" && <div className="space-y-3"><Label>6-digit OTP</Label><InputOTP maxLength={6} value={otp} onChange={setOtp}><InputOTPGroup>{Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} />)}</InputOTPGroup></InputOTP><div className="flex items-center justify-between text-sm"><button type="button" className="font-semibold text-blue-700" onClick={() => { setStep("mobile"); setOtp(""); }}>Change number</button><button type="button" className="font-semibold text-blue-700">Resend OTP</button></div></div>}
        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}<Button className="h-12 w-full rounded-xl bg-blue-700 text-base hover:bg-blue-800" onClick={step === "mobile" ? requestOtp : verifyOtp}>{step === "mobile" ? "Send OTP" : "Verify & continue"}</Button><p className="text-center text-xs leading-5 text-slate-500">This foundation login validates the OTP interface only. Live MSG91 verification is used by the hospital registration flow when production credentials are configured.</p></div>
      : <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-6"><CheckCircle2 className="size-10 text-emerald-600" /><h3 className="mt-4 text-xl font-semibold">Foundation flow complete</h3><p className="mt-2 text-sm text-emerald-900">The {ROLE_LABELS[role]} role and OTP inputs passed client validation. No real session is created until the provider integration is added.</p><Button asChild className="mt-5 rounded-xl bg-emerald-700 hover:bg-emerald-800"><Link href="/">Return home</Link></Button></div>}
    </div></section></main>;
}
