"use client";

import { useState, type ReactNode } from "react";
import Link from "@/components/native-link";
import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Hospital,
  LockKeyhole,
  ShieldCheck,
  Stethoscope,
  UserRoundCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Account = { fullName: string; role: string; verified: boolean };

export function HomePage({ account, chatgptName }: { account: Account | null; chatgptName: string | null }) {
  const [joinOpen, setJoinOpen] = useState(false);

  const primaryHref = account && !account.verified
    ? "/account/pending"
    : account?.role === "hospital"
      ? "/cases/new"
      : account
        ? "/cases"
        : "/login";
  const primaryLabel = account && !account.verified
    ? "View verification status"
    : account?.role === "hospital"
      ? "Post a hospital case"
      : account
        ? "View open cases"
        : "Login with mobile OTP";

  return <main className="min-h-dvh bg-[#f3f7fb] pb-[calc(6rem+env(safe-area-inset-bottom))] text-slate-950 sm:pb-10">
    <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4"><Link className="flex min-w-0 items-center gap-3" href="/"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-700 text-2xl font-black text-white sm:size-11 sm:rounded-2xl">+</span><span className="min-w-0"><strong className="block font-serif text-lg leading-tight">Anesthetist on Call</strong><small className="block text-slate-500">Amritsar verified network</small></span></Link><nav className="hidden items-center gap-1.5 sm:flex"><Link href="/cases" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950">Cases</Link><Link href="/availability" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950">Availability</Link><Link href="/members" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-950">Members</Link><Button asChild variant="outline" className="ml-2 rounded-xl"><Link href="/login">{account ? account.fullName : "Login"}</Link></Button></nav></div></header>

    <section className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-10"><div className="overflow-hidden rounded-3xl bg-[#0b3159] text-white shadow-[0_24px_70px_rgba(11,49,89,.22)] sm:rounded-[2rem]"><div className="grid gap-7 p-5 sm:p-10 lg:grid-cols-[1.35fr_.85fr] lg:p-12"><div><span className="inline-flex rounded-full bg-cyan-300 px-3 py-1 text-xs font-bold uppercase tracking-[.1em] text-[#0b3159] sm:tracking-[.12em]">Live coordination for Amritsar</span><h1 className="mt-5 max-w-3xl font-serif text-[2.05rem] font-semibold leading-[1.08] sm:text-5xl sm:leading-[1.04]">The right anaesthesia support, without the phone-call scramble.</h1><p className="mt-5 max-w-2xl text-base leading-7 text-blue-100 sm:text-lg sm:leading-8">Hospitals post a case. Verified anaesthetists and surgeons respond. The hospital selects one clinician, then private case details are unlocked.</p><div className="mt-7 grid gap-3 sm:flex sm:flex-wrap"><Button asChild size="lg" className="w-full justify-between rounded-xl bg-white text-[#0b3159] hover:bg-blue-50 sm:w-auto"><Link href={primaryHref}>{primaryLabel}<ArrowRight /></Link></Button><Button size="lg" variant="outline" className="w-full rounded-xl border-blue-300 bg-blue-700/40 text-white hover:bg-blue-700 sm:w-auto" onClick={() => setJoinOpen(true)}><Stethoscope /> Join the network</Button></div><p className="mt-5 text-sm leading-6 text-blue-100">{account ? `Signed in as ${account.fullName} · ${roleLabel(account.role)}` : chatgptName ? `ChatGPT account recognised as ${chatgptName}. Mobile verification is still required for platform access.` : "Mobile OTP, document checks and admin approval protect the network."}</p></div><div className="rounded-2xl border border-white/15 bg-white/10 p-5 sm:p-6"><p className="text-sm font-bold uppercase tracking-[.12em] text-cyan-200">Choose your path</p><PathLink href="/register/hospital" icon={<Building2 />} title="I represent a hospital" copy="Register, get approved and post cases." /><PathLink href="/register/clinician" icon={<Stethoscope />} title="I am a clinician" copy="Register as an anaesthetist or surgeon." /><PathLink href="/login" icon={<UserRoundCheck />} title="I am already registered" copy="Verify your mobile and open your dashboard." last /></div></div></div></section>

    <section id="how-it-works" className="mx-auto grid max-w-6xl gap-5 px-3 sm:px-6 lg:grid-cols-[1.45fr_.75fr]"><div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><p className="text-sm font-semibold text-blue-700">One clear workflow</p><h2 className="mt-1 font-serif text-2xl font-semibold sm:text-3xl">From case post to confirmed assignment</h2><div className="mt-6 grid gap-4 sm:mt-7 sm:grid-cols-2"><WorkflowStep number="1" icon={<Hospital />} title="Hospital posts the case" copy="Procedure, time, anaesthesia type and offered fee are submitted without public patient identifiers." /><WorkflowStep number="2" icon={<ShieldCheck />} title="Admin checks it" copy="Only approved cases reach the verified clinical network." /><WorkflowStep number="3" icon={<BellRing />} title="Clinicians respond" copy="Verified anaesthetists or surgeons can submit availability and an optional fee." /><WorkflowStep number="4" icon={<LockKeyhole />} title="Hospital assigns one" copy="The selected clinician accepts; only then are private coordination details shared." /></div><div className="mt-7 grid gap-3 sm:flex sm:flex-wrap"><Button asChild className="w-full rounded-xl bg-blue-700 hover:bg-blue-800 sm:w-auto"><Link href="/cases">Open case board</Link></Button><Button asChild variant="outline" className="w-full rounded-xl sm:w-auto"><Link href="/availability">Set availability</Link></Button><Button asChild variant="outline" className="w-full rounded-xl sm:w-auto"><Link href="/members">Registered members</Link></Button></div></div>
      <aside className="space-y-5"><div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6"><div className="flex items-center justify-between"><h2 className="font-serif text-xl font-semibold">Verified by role</h2><ShieldCheck className="text-emerald-700" /></div><TrustItem icon={<UserRoundCheck />} title="Anaesthetists & surgeons" copy="Medical registration, qualification and admin approval" /><TrustItem icon={<Building2 />} title="Hospitals" copy="Authorised mobile, hospital details and admin approval" /></div><div className="rounded-3xl border border-slate-200 bg-white p-6"><h2 className="font-serif text-xl font-semibold">Patient privacy</h2><p className="mt-3 text-sm leading-6 text-slate-600">Public case cards exclude patient-identifying information. Private clinical and contact details are available only to the hospital and the assigned clinician.</p><div className="mt-5 flex items-center gap-2 text-sm font-semibold text-blue-800"><CheckCircle2 className="size-5 text-emerald-600" /> Secure, role-based access</div></div></aside>
    </section>
    <footer className="mx-auto mt-8 flex max-w-6xl justify-end border-t border-slate-200 px-3 pt-4 sm:mt-10 sm:px-6">
      <Link href="/admin" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2" aria-label="Open Admin Panel">
        <LockKeyhole className="size-3.5" aria-hidden="true" /> Admin
      </Link>
    </footer>
    <MobileNav primaryHref={primaryHref} /><JoinDialog open={joinOpen} onOpenChange={setJoinOpen} />
  </main>;
}

function roleLabel(role: string) { return role === "admin" ? "Administrator" : role === "hospital" ? "Hospital" : role === "surgeon" ? "Surgeon" : "Anaesthetist"; }
function PathLink({ href, icon, title, copy, last = false }: { href: string; icon: ReactNode; title: string; copy: string; last?: boolean }) { return <Link href={href} className={`group flex items-center gap-3 py-4 ${last ? "" : "border-b border-white/15"}`}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 text-cyan-200 [&>svg]:size-5">{icon}</span><span className="min-w-0 flex-1"><strong className="block">{title}</strong><small className="text-sm text-blue-100">{copy}</small></span><ArrowRight className="size-4 text-blue-200 transition group-hover:translate-x-1" /></Link>; }
function TrustItem({ icon, title, copy }: { icon: ReactNode; title: string; copy: string }) { return <div className="mt-5 flex gap-3 text-sm"><span className="text-emerald-700 [&>svg]:size-5">{icon}</span><div><strong>{title}</strong><p className="mt-1 text-slate-600">{copy}</p></div></div>; }
function WorkflowStep({ number, icon, title, copy }: { number: string; icon: ReactNode; title: string; copy: string }) { return <article className="rounded-2xl border border-slate-200 bg-slate-50 p-5"><div className="flex items-center justify-between"><span className="grid size-10 place-items-center rounded-xl bg-blue-700 text-white [&>svg]:size-5">{icon}</span><span className="font-serif text-3xl font-semibold text-slate-300">{number}</span></div><h3 className="mt-5 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{copy}</p></article>; }
function MobileNav({ primaryHref }: { primaryHref: string }) { return <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-1 pt-2 pb-[calc(.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,.08)] backdrop-blur sm:hidden"><Link href="/" className="grid min-h-12 place-items-center gap-1 text-[.7rem] font-semibold text-blue-700"><Hospital className="size-5" />Home</Link><Link href="/members" className="grid min-h-12 place-items-center gap-1 text-[.7rem] font-medium text-slate-600"><CalendarClock className="size-5" />Members</Link><Link href={primaryHref} className="grid min-h-12 place-items-center gap-1 text-[.7rem] font-medium text-slate-600"><span className="grid size-7 place-items-center rounded-full bg-blue-700 text-white">+</span>Action</Link><Link href="/availability" className="grid min-h-12 place-items-center gap-1 text-[.7rem] font-medium text-slate-600"><Clock3 className="size-5" />Available</Link><Link href="/login" className="grid min-h-12 place-items-center gap-1 text-[.7rem] font-medium text-slate-600"><UserRoundCheck className="size-5" />Login</Link></nav>; }
function JoinDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (value: boolean) => void }) { return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="rounded-2xl"><DialogHeader><DialogTitle>Join the verified network</DialogTitle><DialogDescription>Choose the registration that matches your role. Mobile verification and admin approval are required.</DialogDescription></DialogHeader><div className="space-y-3"><Button asChild className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700"><Link href="/register/hospital"><Building2 /> Register a hospital</Link></Button><Button asChild variant="outline" className="w-full rounded-xl"><Link href="/register/clinician"><Stethoscope /> Register as anaesthetist or surgeon</Link></Button></div></DialogContent></Dialog>; }
