import { env } from "cloudflare:workers";
import Link from "next/link";
import { requireChatGPTUser } from "../chatgpt-auth";
import { isAdmin } from "@/lib/server/admin";
import { AdminHospitalList, type PendingHospital } from "./pending-hospitals";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireChatGPTUser("/admin");
  const allowed = await isAdmin();
  if (!allowed) return <main className="grid min-h-screen place-items-center bg-slate-50 p-4"><section className="max-w-lg rounded-3xl border border-amber-200 bg-white p-8 shadow-sm"><h1 className="text-2xl font-semibold">Admin access not configured</h1><p className="mt-3 text-slate-600">Signed in as {user.email}. Add this address to the secure ADMIN_EMAILS setting to enable hospital approvals.</p><Link className="mt-6 inline-block font-semibold text-blue-700" href="/">Return home</Link></section></main>;
  const result = env.DB ? await env.DB.prepare(`SELECT h.id, h.name, h.address, h.city, h.google_place_id AS googlePlaceId, h.approval_status AS approvalStatus, h.created_at AS createdAt, u.full_name AS contactName, u.mobile, u.email FROM hospitals h JOIN users u ON u.id = h.owner_user_id WHERE h.approval_status = 'pending' ORDER BY h.created_at ASC`).all<PendingHospital>() : { results: [] };
  return <AdminHospitalList initialHospitals={result.results} adminName={user.displayName} />;
}
