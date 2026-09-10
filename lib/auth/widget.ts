"use client";
import { mobileSchema } from "./otp";

type WidgetConfig = { widgetId: string; tokenAuth: string; identifier: string; success: (data: unknown) => void; failure: (data: unknown) => void };
declare global { interface Window { initSendOTP?: (config: WidgetConfig) => void } }
let scriptReady: Promise<void> | undefined;
let active = false;
async function loadWidget() {
  if (window.initSendOTP) return;
  if (!scriptReady) scriptReady = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = window.setTimeout(() => { script.remove(); reject(new Error("Mobile verification could not load. Please retry.")); }, 20000);
    script.src = "https://verify.msg91.com/otp-provider.js";
    script.async = true;
    script.onload = () => { window.clearTimeout(timer); if (window.initSendOTP) resolve(); else reject(new Error("Mobile verification is unavailable.")); };
    script.onerror = () => { window.clearTimeout(timer); script.remove(); reject(new Error("Check your connection and retry mobile verification.")); };
    document.head.appendChild(script);
  }).catch(error => { scriptReady = undefined; throw error; });
  await scriptReady;
}
function accessToken(data: unknown): string {
  const value = typeof data === "string" ? data : data && typeof data === "object" ? ((data as Record<string, unknown>)["access-token"] ?? (data as Record<string, unknown>).accessToken ?? (data as Record<string, unknown>).token ?? (data as Record<string, unknown>).message) : null;
  if (typeof value !== "string" || value.length > 12000 || value.split(".").length !== 3) throw new Error("Mobile verification did not complete. Please retry.");
  return value;
}
export async function verifyMobile(mobile: string, purpose: "login" | "registration") {
  const parsed = mobileSchema.safeParse(mobile);
  if (!parsed.success) throw new Error("Enter a valid 10-digit Indian mobile number.");
  if (active) throw new Error("A mobile verification is already in progress.");
  active = true;
  try {
    const configResponse = await fetch("/api/otp/widget", { cache: "no-store" });
    const config = await configResponse.json() as { widgetId?: string; tokenAuth?: string; error?: { message?: string } };
    if (!configResponse.ok || !config.widgetId || !config.tokenAuth) throw new Error(config.error?.message ?? "Mobile verification is not configured.");
    await loadWidget();
    const token = await new Promise<string>((resolve, reject) => {
      let finished = false;
      const timer = window.setTimeout(() => { finished = true; reject(new Error("Verification timed out. Please try again.")); }, 16 * 60000);
      const finish = (data: unknown, failed = false) => {
        if (finished) return;
        finished = true; window.clearTimeout(timer);
        try { if (failed) throw new Error("Mobile verification was cancelled or failed. Please retry."); resolve(accessToken(data)); } catch (error) { reject(error); }
      };
      try { window.initSendOTP!({ widgetId: config.widgetId!, tokenAuth: config.tokenAuth!, identifier: `91${parsed.data}`, success: data => finish(data), failure: data => finish(data, true) }); }
      catch (error) { window.clearTimeout(timer); finished = true; reject(error); }
    });
    const response = await fetch("/api/otp/widget", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mobile: parsed.data, purpose, accessToken: token }) });
    const result = await response.json() as { ok?: boolean; challengeId?: string; redirectTo?: string; error?: { message?: string } };
    if (!response.ok || !result.ok) throw new Error(result.error?.message ?? "Mobile verification failed.");
    return result;
  } finally { active = false; }
}
