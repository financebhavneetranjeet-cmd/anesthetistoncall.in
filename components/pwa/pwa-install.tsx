"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone() {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function PwaInstall() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [open, setOpen] = useState(false);
  const [installed, setInstalled] = useState(true);

  useEffect(() => {
    const initialise = window.requestAnimationFrame(() => {
      setMobile(window.matchMedia("(max-width: 639px), (pointer: coarse)").matches);
      setIos(isIosDevice());
      setInstalled(isStandalone());
    });
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    }

    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const finish = () => { setInstalled(true); setOpen(false); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", finish);
    return () => {
      window.cancelAnimationFrame(initialise);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", finish);
    };
  }, []);

  if (!mobile || installed) return null;

  async function install() {
    if (!prompt) { setOpen(true); return; }
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    setPrompt(null);
  }

  return <>
    <button type="button" onClick={() => void install()} className="fixed right-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-50 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0b3159] px-4 py-2 text-sm font-bold text-white shadow-lg ring-1 ring-white/30 sm:hidden" aria-haspopup="dialog">
      <Download className="size-4" aria-hidden="true" /> Install App
    </button>
    {open && <div className="fixed inset-0 z-[70] grid place-items-end bg-slate-950/50 p-3 sm:place-items-center" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="install-title" className="w-full max-w-md rounded-2xl bg-white p-5 text-slate-950 shadow-2xl">
        <div className="flex items-start justify-between gap-4"><div><h2 id="install-title" className="text-xl font-bold">Install Anesthetist on Call</h2><p className="mt-1 text-sm leading-6 text-slate-600">{ios ? "On iPhone or iPad, use Safari’s Add to Home Screen option." : "Use your browser menu to install this app on your home screen."}</p></div><button type="button" onClick={() => setOpen(false)} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-slate-100" aria-label="Close install instructions"><X className="size-5" /></button></div>
        {ios ? <ol className="mt-5 space-y-3 rounded-xl bg-blue-50 p-4 text-sm font-semibold text-blue-950"><li className="flex gap-3"><Share className="size-5 shrink-0" />1. Tap Share in Safari.</li><li>2. Tap Add to Home Screen.</li><li>3. Tap Add.</li></ol> : <p className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-950">Open the browser menu and choose Install app or Add to Home screen.</p>}
      </section>
    </div>}
  </>;
}
