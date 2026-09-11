import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser, isApprovedHospital, isVerifiedClinician } from "@/lib/server/session";
import { CasesDashboard } from "./cases-dashboard";
export const dynamic="force-dynamic";
export default async function CasesPage(){const user=await getSessionUser();if(!user)return <main className="grid min-h-screen place-items-center bg-slate-50 p-4"><div className="rounded-3xl bg-white p-8 shadow"><h1 className="text-2xl font-bold">Login required</h1><Link href="/login" className="mt-5 inline-block text-blue-700">Login with OTP</Link></div></main>;if(!isApprovedHospital(user)&&!isVerifiedClinician(user))redirect("/account/pending");return <CasesDashboard role={user.role} approved={user.hospitalApprovalStatus==="approved"} viewerUserId={user.id} />;}
