"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "@/components/native-link";
import { availabilityDates, validateAvailabilityRange, formatAvailabilityTime, withTimePeriod, availabilityTimestamp } from "@/lib/availability-time";
type Slot = { id: string; status: string; startAt: string; endAt: string; preferredArea?: string };
type Booking = { id: string; procedureName: string; hospitalName: string; startAt: string; endAt?: string; durationMinutes?: number; bookingStatus: string; status: string; finalFeePaise: number };
type CalendarResponse = { ok?: boolean; slots?: Slot[]; bookings?: Booking[]; error?: { message?: string } };
const formatTime = formatAvailabilityTime;
function AvailabilityTimePicker({ name, label }: { name: string; label: string }) {
  const [value, setValue] = useState("");
  const [period, setPeriod] = useState("AM");
  const display = value ? `${Number(value.slice(0, 2)) % 12 || 12}:${value.slice(3)} ${period}` : "Select time";
  return <div><label htmlFor={`${name}-time`} className="text-base font-medium">{label}</label><div className="mt-1 flex gap-2">
    <div className="relative flex h-12 min-w-0 flex-1 items-center rounded-xl border bg-white px-3 focus-within:ring-2 focus-within:ring-blue-700"><span aria-hidden="true">{display}</span><span aria-hidden="true" className="ml-auto">◷</span><input id={`${name}-time`} required name={name} type="time" lang="en-US" value={value} aria-label={`${label}, ${display}`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={event => { setValue(event.target.value); if (event.target.value) setPeriod(Number(event.target.value.slice(0, 2)) >= 12 ? "PM" : "AM"); }} /></div>
    <select aria-label={`${label} AM or PM`} value={period} className="h-12 rounded-xl border bg-white px-3 text-base" onChange={event => { setPeriod(event.target.value); if (value) setValue(withTimePeriod(value, event.target.value)); }}><option>AM</option><option>PM</option></select>
  </div></div>;
}
export function CalendarDashboard({ role }: { role: string }) {
  const [slots, setSlots] = useState<Slot[]>([]), [bookings, setBookings] = useState<Booking[]>([]);
  const [msg, setMsg] = useState(""), [saving, setSaving] = useState(false);
  const [day, setDay] = useState("today"), [dates, setDates] = useState(() => availabilityDates());
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/calendar", { cache: "no-store" }), d = await r.json() as CalendarResponse;
      if (!r.ok || d.ok === false) throw new Error(d.error?.message || "Could not load availability.");
      setSlots(d.slots ?? []); setBookings(d.bookings ?? []);
    } catch (error) { setMsg(error instanceof Error ? error.message : "Could not load availability. Please try again."); }
  }, []);
  useEffect(() => { const initial = setTimeout(() => void load(), 0); const timer = setInterval(() => setDates(availabilityDates()), 30_000); return () => { clearTimeout(initial); clearInterval(timer); }; }, [load]);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (saving) return;
    const form = e.currentTarget, f = new FormData(form), currentDates = availabilityDates();
    setDates(currentDates);
    const date = day === "tomorrow" ? currentDates.tomorrow : currentDates.today;
    const start = new Date(availabilityTimestamp(date, String(f.get("start")))), end = new Date(availabilityTimestamp(date, String(f.get("end"))));
    const error = validateAvailabilityRange(String(start), String(end));
    if (error) { setMsg(error); return; }
    setSaving(true); setMsg("");
    try {
      const r = await fetch("/api/calendar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: f.get("status"), startAt: start.toISOString(), endAt: end.toISOString(), preferredArea: "Amritsar" }) });
      const d = await r.json() as CalendarResponse;
      if (!r.ok || d.ok === false) throw new Error(d.error?.message || "Could not save availability. Please try again.");
      await load(); setMsg("Availability saved.");
    } catch (error) { setMsg(error instanceof Error ? error.message : "Could not save availability. Check your connection and try again."); }
    finally { setSaving(false); }
  }
  async function remove(id: string) {
    try {
      const r = await fetch(`/api/calendar?id=${encodeURIComponent(id)}`, { method: "DELETE" }), d = await r.json() as CalendarResponse;
      if (!r.ok || d.ok === false) throw new Error(d.error?.message || "Could not remove availability.");
      await load(); setMsg("Availability removed.");
    } catch (error) { setMsg(error instanceof Error ? error.message : "Could not remove availability."); }
  }
  const field = "mt-1 h-12 w-full min-w-0 rounded-xl border bg-white px-3 text-base";
  return <main className="min-h-dvh bg-slate-50 p-3 sm:p-8"><div className="mx-auto max-w-5xl">
    <Link href="/cases" className="font-semibold text-blue-700">← Cases</Link>
    <h1 className="mt-4 text-3xl font-bold">Show Your Availability</h1>
    {role === "anesthetist" && <form onSubmit={save} className="mt-5 grid gap-4 rounded-2xl border bg-white p-4 sm:grid-cols-2">
      <label className="text-base font-medium">Status<select name="status" className={field}><option value="available">Available</option><option value="unavailable">Unavailable</option></select></label>
      <label className="text-base font-medium">Location<input value="Amritsar" readOnly className={`${field} bg-slate-50`} /></label>
      <fieldset className="sm:col-span-2"><legend className="mb-2 text-base font-medium">Day</legend><div className="grid grid-cols-2 gap-3">{["today", "tomorrow"].map(value => <button key={value} type="button" aria-pressed={day === value} onClick={() => { setDay(value); setDates(availabilityDates()); setMsg(""); }} className={`min-h-12 rounded-xl border p-3 text-base font-semibold ${day === value ? "border-blue-700 bg-blue-700 text-white" : "bg-white text-slate-800"}`}>{value === "today" ? "Today" : "Tomorrow"}</button>)}</div><p className="mt-2 text-sm text-slate-600">{new Date(`${day === "tomorrow" ? dates.tomorrow : dates.today}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full" })}</p></fieldset>
      <AvailabilityTimePicker name="start" label="Start Time" />
      <AvailabilityTimePicker name="end" label="End Time" />
      <button type="submit" disabled={saving} className="min-h-12 rounded-xl bg-blue-700 p-3 text-base font-bold text-white disabled:opacity-60 sm:col-span-2">{saving ? "Saving…" : "Add Availability"}</button>
    </form>}
    {msg && <p role="status" aria-live="polite" className="mt-3 rounded-xl bg-blue-50 p-3">{msg}</p>}
    {role === "anesthetist" && <><h2 className="mt-7 text-xl font-bold">My availability</h2><div className="mt-3 space-y-2">{slots.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-3"><span><b className="capitalize">{s.status}</b> · {formatTime(s.startAt)} – {formatTime(s.endAt)} {s.preferredArea ? `· ${s.preferredArea}` : ""}</span><button type="button" onClick={() => void remove(s.id)} className="min-h-11 px-3 text-red-700">Remove</button></div>)}{!slots.length && <p className="rounded-xl border bg-white p-4">No availability added yet.</p>}</div></>}
    <h2 className="mt-7 text-xl font-bold">Confirmed & upcoming cases</h2><div className="mt-3 grid gap-3">{bookings.map(b => <article key={b.id} className="rounded-2xl border bg-white p-4"><b>{b.hospitalName} → {b.procedureName}</b><p>{formatTime(b.startAt)} · {b.durationMinutes ?? "Booked"} min</p><p className="text-sm capitalize text-blue-700">{b.bookingStatus ?? b.status}{b.finalFeePaise ? ` · ₹${(b.finalFeePaise / 100).toLocaleString("en-IN")}` : ""}</p></article>)}{!bookings.length && <p className="rounded-2xl border bg-white p-5">No upcoming bookings.</p>}</div>
  </div></main>;
}
