"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MapPin } from "lucide-react";

export function ShareLocation({ onUpdated }: { onUpdated?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(body: object) {
    const response = await fetch("/api/availability/location", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unable to save location. Please retry.");
    onUpdated?.();
  }
  async function share() {
    setBusy(true); setMessage("");
    try {
      if (!navigator.geolocation) throw new Error("Location is unavailable on this device.");
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 }));
      await save({ share: true, latitude: position.coords.latitude, longitude: position.coords.longitude });
      setMessage("Approximate location shared for 24 hours while you are available.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Location permission was denied or unavailable. Enable location access and retry.");
    } finally { setBusy(false); }
  }
  async function stop() {
    setBusy(true);
    try { await save({ share: false }); setMessage("Location sharing stopped."); }
    catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="rounded-xl border border-blue-100 bg-blue-50 p-4"><p className="mb-3 text-sm text-slate-700">Share your approximate location with verified members while available. Your exact position is not shown.</p><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => void share()}><MapPin />{busy ? "Please wait…" : "Share My Location"}</Button><Button variant="outline" disabled={busy} onClick={() => void stop()}>Stop Sharing Location</Button></div>{message && <p role="status" className="mt-3 text-sm">{message}</p>}</div>;
}
