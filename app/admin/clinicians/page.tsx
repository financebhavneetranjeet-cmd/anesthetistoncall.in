import { env } from "cloudflare:workers";
import Link from "next/link";
import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { isAdmin } from "@/lib/server/admin";
import { ClinicianApprovals, type PendingClinician } from "./clinician-approvals";

export const dynamic = "force-dynamic";
export default async function ClinicianAdminPage() {
  await requireChatGPTUser("/admin/clinicians");
  if (!await isAdmin()) return <main className="grid min-h-screen place-items-center"><div><h1 className="text-2xl font-semibold">Admin access required</h1><Link href="/" className="text-blue-700">Return home</Link></div></main>;
  const result = env.DB ? await env.DB.prepare(`SELECT cp.id, u.full_name AS fullName, u.role, u.mobile, u.email, cp.state_council AS stateCouncil, cp.registration_number AS registrationNumber, cp.qualification, cp.city, cp.created_at AS createdAt, (SELECT COUNT(*) FROM verification_documents vd WHERE vd.user_id = u.id) AS documentCount FROM clinician_profiles cp JOIN users u ON u.id = cp.user_id WHERE cp.verification_status = 'pending' ORDER BY cp.created_at ASC`).all<PendingClinician>() : { results: [] };
  return <ClinicianApprovals initialClinicians={result.results} />;
}
