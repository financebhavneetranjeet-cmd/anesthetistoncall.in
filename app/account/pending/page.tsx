import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock3, ShieldAlert, ShieldCheck } from "lucide-react";
import { getSessionUser, isVerifiedPlatformUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export default async function PendingAccountPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "admin" && user.status === "verified") redirect("/admin");
  if (isVerifiedPlatformUser(user)) redirect("/cases");

  const suspended = user.status === "suspended";
  const role = user.role === "hospital" ? "Hospital" : user.role === "surgeon" ? "Surgeon" : "Anaesthetist";
  const detail = suspended
    ? "This account has been suspended. Contact the platform administrator before trying to sign in again."
    : user.role === "hospital"
      ? "Your mobile is verified. Case posting will unlock after the administrator approves your hospital."
      : "Your mobile is verified. Case responses and availability will unlock after your professional details and PMC certificate are approved.";

  return <main className="grid min-h-screen place-items-center bg-[#f3f7fb] px-4 py-10 text-slate-950"><section className="w-full max-w-xl rounded-[2rem] border border-slate-200 bg-white p-7 text-center shadow-[0_22px_70px_rgba(15,23,42,.1)] sm:p-10"><span className={`mx-auto grid size-16 place-items-center rounded-full ${suspended ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{suspended ? <ShieldAlert className="size-8" /> : <Clock3 className="size-8" />}</span><p className="mt-6 text-sm font-bold uppercase tracking-[.12em] text-blue-700">{role} account</p><h1 className="mt-2 font-serif text-3xl font-semibold">{suspended ? "Account access suspended" : "Verification pending"}</h1><p className="mt-4 leading-7 text-slate-600">{detail}</p><div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-sm"><p className="flex items-center gap-2 font-semibold"><ShieldCheck className="size-5 text-emerald-600" /> Mobile verification complete</p><p className="mt-2 text-slate-600">Signed in as {user.fullName}</p></div><Link href="/" className="mt-7 inline-flex rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800">Return to home</Link></section></main>;
}
