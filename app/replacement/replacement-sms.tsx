"use client";
import { useCallback, useEffect, useState } from "react";

type Draft = { recipients: { name: string; number: string }[]; message: string };
export function ReplacementSms({ caseId, autoLoad = false }: { caseId: string; autoLoad?: boolean }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ios, setIos] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setError(""); setDraft(null);
    try {
      const response = await fetch(`/api/replacements/${encodeURIComponent(caseId)}/sms`, { cache: "no-store" });
      const data = await response.json() as Draft & { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? "Unable to prepare SMS.");
      setDraft(data);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Please retry."); }
    finally { setBusy(false); }
  }, [caseId]);
  useEffect(() => { setIos(/iPhone|iPad|iPod/.test(navigator.userAgent)); if (autoLoad) void load(); }, [autoLoad, load]);
  const smsUrl = (numbers: string[]) => `sms:${numbers.join(",")}${ios ? "&" : "?"}body=${encodeURIComponent(draft?.message ?? "")}`;
  async function openSms(event: React.MouseEvent<HTMLAnchorElement>, numbers: string[]) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/replacements/${encodeURIComponent(caseId)}/sms`, {cache:"no-store"});
      const current = await response.json() as Draft & {error?: {message?:string}};
      if (!response.ok) throw new Error(current.error?.message ?? "This request is no longer available.");
      const eligible = numbers.filter(number => current.recipients.some(item => item.number === number));
      setDraft(current);
      if (!eligible.length) throw new Error("These recipients are no longer available. Please review the refreshed list.");
      window.location.href = `sms:${eligible.join(",")}${ios ? "&" : "?"}body=${encodeURIComponent(current.message)}`;
    } catch (cause) { setDraft(null); setError(cause instanceof Error ? cause.message : "Unable to check availability. Please retry."); }
    finally { setBusy(false); }
  }
  const button = "inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-4 py-3 text-center text-sm font-bold text-white";
  return <section className="mt-4 rounded-2xl border bg-white p-4">
    <button type="button" onClick={() => void load()} disabled={busy} className={`${button} disabled:opacity-50`}>{busy ? "Checking available numbers…" : draft ? "Refresh available numbers" : "Send SMS to the available anesthetists"}</button>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    {draft && (draft.recipients.length ? <>
      <p className="mt-3 font-semibold">{draft.recipients.length} other anaesthetists available now in the hospital’s city</p>
      <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm">{draft.message}</p>
      <div className="mt-3 grid gap-2">{Array.from({ length: Math.ceil(draft.recipients.length / 10) }, (_, batch) => {
        const recipients = draft.recipients.slice(batch * 10, batch * 10 + 10);
        return <a key={batch} href={smsUrl(recipients.map(item => item.number))} onClick={event => void openSms(event, recipients.map(item => item.number))} className={button}>Open phone SMS — {recipients.length} recipients{draft.recipients.length > 10 ? ` (batch ${batch + 1})` : ""}</a>;
      })}</div>
      <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-blue-700">Send individually / view numbers</summary><ul className="mt-2 space-y-2">{draft.recipients.map(item => <li key={item.number}><a href={smsUrl([item.number])} onClick={event => void openSms(event, [item.number])} className="inline-flex min-h-11 items-center break-all text-sm text-blue-700 underline">SMS {item.name} · {item.number}</a></li>)}</ul></details>
      <p className="mt-3 text-xs text-slate-600">Review and tap Send in your phone’s SMS app. Group-message behaviour and SMS charges depend on your phone and provider. Use individual links if your app does not support multiple recipients. Delivery is not confirmed by this website.</p>
    </> : <p role="status" className="mt-3 text-sm text-slate-600">No other anaesthetists with a valid mobile number are available now in this city. You can refresh later.</p>)}
  </section>;
}
