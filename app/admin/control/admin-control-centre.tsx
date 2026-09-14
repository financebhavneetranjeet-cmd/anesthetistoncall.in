"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "@/components/native-link";
import {
  Activity,
  BriefcaseMedical,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
type Stats = {
  users: number;
  pendingHospitals: number;
  pendingClinicians: number;
  pendingCases: number;
  openCases: number;
  assignedCases: number;
  completedCases: number;
};
type User = {
  id: string;
  fullName: string;
  mobile: string;
  email: string | null;
  role: string;
  status: string;
};
type Case = {
  id: string;
  procedureName: string;
  hospitalName: string;
  status: string;
  urgency: string;
  scheduledAt: string;
};
type Delivery = {
  id: string;
  title: string;
  channel: string;
  status: string;
  errorCode: string | null;
  retryCount: number;
  attemptedAt: string;
};
type Audit = {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string | null;
  createdAt: string;
};
export function AdminControlCentre() {
  const [data, setData] = useState<{
    stats: Stats;
    users: User[];
    cases: Case[];
    deliveries: Delivery[];
    audit: Audit[];
  } | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [caseStatus, setCaseStatus] = useState("all");
  const [tab, setTab] = useState("users");
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    const p = new URLSearchParams({ q, role, caseStatus });
    const r = await fetch(`/api/admin/control?${p}`);
    const j = (await r.json()) as {
      stats: Stats;
      users: User[];
      cases: Case[];
      deliveries: Delivery[];
      audit: Audit[];
      error?: { message?: string };
    };
    if (r.ok) setData(j);
    else setMsg(j.error?.message ?? "Unable to load dashboard.");
  }, [q, role, caseStatus]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);
  async function action(url: string, body?: object) {
    const r = await fetch(url, {
      method: "POST",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = (await r.json()) as { error?: { message?: string } };
    setMsg(r.ok ? "Action completed." : (j.error?.message ?? "Action failed."));
    if (r.ok) void load();
  }
  return (
    <main className="min-h-dvh bg-slate-100 px-3 py-5 text-slate-950 sm:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-blue-700">
              ADMIN CONTROL CENTRE
            </p>
            <h1 className="text-2xl font-bold sm:text-3xl">
              Platform overview
            </h1>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Link href="/admin/performance" className="grid min-h-11 place-items-center rounded-xl border bg-white px-3 py-2 text-center sm:px-4">Ranking controls</Link>
            <Link href="/admin/reviews" className="grid min-h-11 place-items-center rounded-xl border bg-white px-3 py-2 text-center sm:px-4">Review moderation</Link>
            <Link href="/admin/incidents" className="grid min-h-11 place-items-center rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-center font-semibold text-red-800 sm:px-4">Cancellation & no-show review</Link>
            <Link href="/admin/safety" className="grid min-h-11 place-items-center rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-center font-semibold text-red-900 sm:px-4">Clinical safety governance</Link>
            <Link
              href="/admin"
              className="grid min-h-11 place-items-center rounded-xl border bg-white px-3 py-2 text-center sm:px-4"
            >
              Hospital approvals
            </Link>
            <Link
              href="/admin/clinicians"
              className="grid min-h-11 place-items-center rounded-xl border bg-white px-3 py-2 text-center sm:px-4"
            >
              Clinician approvals
            </Link>
            <Link
              href="/admin/cases"
              className="col-span-2 grid min-h-11 place-items-center rounded-xl bg-blue-700 px-4 py-2 text-white"
            >
              Case approvals
            </Link>
          </div>
        </header>
        {msg && (
          <p className="mt-4 rounded-xl bg-blue-50 p-3 text-blue-900">{msg}</p>
        )}
        <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {data && (
            <>
              <Metric
                icon={<Users />}
                label="All users"
                value={data.stats.users}
              />
              <Metric
                icon={<ShieldCheck />}
                label="Pending approvals"
                value={
                  data.stats.pendingHospitals +
                  data.stats.pendingClinicians +
                  data.stats.pendingCases
                }
              />
              <Metric
                icon={<BriefcaseMedical />}
                label="Open / assigned"
                value={data.stats.openCases + data.stats.assignedCases}
              />
              <Metric
                icon={<Activity />}
                label="Completed cases"
                value={data.stats.completedCases}
              />
            </>
          )}
        </section>
        <section className="mt-6 rounded-2xl border bg-white p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_180px_180px]">
            <label className="flex items-center gap-2 rounded-xl border px-3">
              <Search className="size-4 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, mobile, hospital or case"
                className="min-w-0 flex-1 py-3 outline-none"
              />
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-xl border p-3"
            >
              <option value="all">All roles</option>
              <option value="hospital">Hospitals</option>
              <option value="anesthetist">Anesthetists</option>
              <option value="surgeon">Surgeons</option>
            </select>
            <select
              value={caseStatus}
              onChange={(e) => setCaseStatus(e.target.value)}
              className="rounded-xl border p-3"
            >
              <option value="all">All case statuses</option>
              <option value="pending_approval">Pending</option>
              <option value="open">Open</option>
              <option value="offered">Offered</option>
              <option value="assigned">Assigned</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </section>
        <nav className="scrollbar-none mt-6 flex snap-x gap-2 overflow-x-auto overscroll-x-contain pb-2">
          {[
            ["users", "Users"],
            ["cases", "Cases"],
            ["delivery", "Delivery log"],
            ["audit", "Audit log"],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`min-h-11 shrink-0 snap-start whitespace-nowrap rounded-xl px-4 py-2 font-semibold ${tab === id ? "bg-slate-900 text-white" : "border bg-white"}`}
            >
              {label}
            </button>
          ))}
        </nav>
        <section className="overflow-hidden rounded-2xl border bg-white">
          {!data ? (
            <p className="p-6 sm:p-8">Loading…</p>
          ) : tab === "users" ? (
            <div>
              {data.users.map((u) => (
                <article
                  key={u.id}
                  className="grid min-w-0 gap-3 border-b p-4 last:border-0 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <b className="break-words">{u.fullName}</b>
                    <p className="break-words text-sm text-slate-500">
                      {u.role} · {u.mobile} · {u.email ?? "No email"}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      void action(`/api/admin/users/${u.id}/status`, {
                        status:
                          u.status === "suspended" ? "verified" : "suspended",
                      })
                    }
                    className={`min-h-11 w-full rounded-lg px-3 py-2 text-sm font-semibold sm:w-auto ${u.status === "suspended" ? "bg-emerald-700 text-white" : "border border-red-200 text-red-700"}`}
                  >
                    {u.status === "suspended" ? "Reactivate" : "Suspend"}
                  </button>
                </article>
              ))}
            </div>
          ) : tab === "cases" ? (
            <div>
              {data.cases.map((c) => (
                <article
                  key={c.id}
                  className="grid min-w-0 gap-3 border-b p-4 last:border-0 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <b className="break-words">{c.procedureName}</b>
                    <p className="break-words text-sm text-slate-500">
                      {c.hospitalName} · {c.urgency} ·{" "}
                      {c.status.replace("_", " ")}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    {c.status === "pending_approval" && (
                      <button
                        onClick={() =>
                          void action(`/api/admin/cases/${c.id}/approve`)
                        }
                        className="min-h-11 rounded-lg bg-emerald-700 px-3 py-2 text-sm text-white"
                      >
                        Approve
                      </button>
                    )}
                    {!["completed", "cancelled"].includes(c.status) && (
                      <button
                        onClick={() =>
                          confirm("Cancel this case?") &&
                          void action(`/api/admin/cases/${c.id}/status`, {
                            status: "cancelled",
                          })
                        }
                        className="min-h-11 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : tab === "delivery" ? (
            <div>
              {data.deliveries.map((d) => (
                <article
                  key={d.id}
                  className="grid min-w-0 gap-3 border-b p-4 last:border-0 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <b className="break-words">{d.title}</b>
                    <p className="break-words text-sm text-slate-500">
                      {d.channel} ·{" "}
                      {d.channel === "sms" && d.status === "sent"
                        ? "Accepted by provider"
                        : d.status}{" "}
                      {d.errorCode ? `· ${d.errorCode}` : ""} · retries{" "}
                      {d.retryCount}
                    </p>
                  </div>
                  {["failed", "skipped"].includes(d.status) && (
                    <button
                      onClick={() =>
                        void action(`/api/admin/deliveries/${d.id}/retry`)
                      }
                      className="min-h-11 w-full rounded-lg border px-3 py-2 text-sm sm:w-auto"
                    >
                      Retry
                    </button>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div>
              {data.audit.map((a) => (
                <article
                  key={a.id}
                  className="min-w-0 border-b p-4 last:border-0"
                >
                  <b className="break-words">{a.action.replaceAll("_", " ")}</b>
                  <p className="break-words text-sm text-slate-500">
                    {a.actorEmail} · {a.targetType} ·{" "}
                    {new Date(a.createdAt).toLocaleString("en-IN")}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
function Metric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-[#0b3159] p-3 text-white sm:p-4">
      <span className="text-cyan-300">{icon}</span>
      <p className="mt-3 text-2xl font-bold sm:mt-4 sm:text-3xl">{value}</p>
      <p className="break-words text-sm leading-5 text-blue-100">{label}</p>
    </div>
  );
}
