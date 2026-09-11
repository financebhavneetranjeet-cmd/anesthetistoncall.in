"use client";
import { mobileSchema } from "./otp";

type WidgetConfig = { widgetId: string; tokenAuth: string; identifier: string; success: (data: unknown) => void; failure: (data: unknown) => void };
export type MobileVerificationState = "loading" | "awaiting-otp" | "verifying";
type VerificationOptions = { onState?: (state: MobileVerificationState) => void };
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
function friendlyNetworkError(error: unknown): Error {
  if (error instanceof DOMException && error.name === "TimeoutError") return new Error("The verification service took too long to respond. Please retry.");
  return error instanceof Error ? error : new Error("Mobile verification failed. Please retry.");
}

export async function verifyMobile(mobile: string, purpose: "login" | "registration", options: VerificationOptions = {}) {
  const parsed = mobileSchema.safeParse(mobile);
  if (!parsed.success) throw new Error("Enter a valid 10-digit Indian mobile number.");
  if (active) throw new Error("A mobile verification is already in progress.");
  active = true;
  try {
    options.onState?.("loading");
    const configResponse = await fetch("/api/otp/widget", { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const config = await configResponse.json().catch(() => null) as { widgetId?: string; tokenAuth?: string; error?: { message?: string } } | null;
    if (!configResponse.ok || !config?.widgetId || !config.tokenAuth) throw new Error(config?.error?.message ?? "Mobile verification is not configured.");
    await loadWidget();
    const token = await new Promise<string>((resolve, reject) => {
      let finished = false;
      const timer = window.setTimeout(() => { finished = true; reject(new Error("Verification timed out. Please try again.")); }, 16 * 60000);
      const finish = (data: unknown, failed = false) => {
        if (finished) return;
        finished = true; window.clearTimeout(timer);
        try { if (failed) throw new Error("Mobile verification was cancelled or failed. Please retry."); resolve(accessToken(data)); } catch (error) { reject(error); }
      };
      try {
        window.initSendOTP!({ widgetId: config.widgetId!, tokenAuth: config.tokenAuth!, identifier: `91${parsed.data}`, success: data => finish(data), failure: data => finish(data, true) });
        options.onState?.("awaiting-otp");
      }
      catch (error) { window.clearTimeout(timer); finished = true; reject(error); }
    });
    options.onState?.("verifying");
    const response = await fetch("/api/otp/widget", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mobile: parsed.data, purpose, accessToken: token }), signal: AbortSignal.timeout(20000) });
    const result = await response.json().catch(() => null) as { ok?: boolean; challengeId?: string; redirectTo?: string; error?: { message?: string } } | null;
    if (!response.ok || !result?.ok) throw new Error(result?.error?.message ?? "Mobile verification failed.");
    return result;
  } catch (error) {
    throw friendlyNetworkError(error);
  } finally { active = false; }
}
