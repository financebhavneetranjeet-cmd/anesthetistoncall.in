"use client";

import { mobileSchema, otpSchema } from "./otp";

type WidgetConfig = {
  widgetId: string;
  tokenAuth: string;
  exposeMethods: true;
  captchaRenderId: string;
  success: (data: unknown) => void;
  failure: (data: unknown) => void;
};

type ProviderCallback = (data: unknown) => void;

declare global {
  interface Window {
    initSendOTP?: (config: WidgetConfig) => void;
    sendOtp?: (identifier: string, success?: ProviderCallback, failure?: ProviderCallback) => void;
    retryOtp?: (channel: string | null, success?: ProviderCallback, failure?: ProviderCallback) => void;
    verifyOtp?: (otp: string, success?: ProviderCallback, failure?: ProviderCallback) => void;
  }
}

export type OtpPurpose = "login" | "registration";
export type VerifiedMobileResult = {
  ok: true;
  challengeId?: string;
  mobile?: string;
  redirectTo?: "/admin" | "/cases" | "/account/pending";
};

let scriptReady: Promise<void> | undefined;
let widgetReady: Promise<void> | undefined;
let widgetCaptchaRenderId: string | undefined;
let widgetCaptchaElement: HTMLElement | null = null;
let providerOperationActive = false;

async function loadWidgetScript() {
  if (window.initSendOTP) return;
  if (!scriptReady) {
    scriptReady = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[src="https://verify.msg91.com/otp-provider.js"]');
      if (existing) {
        const waitForExisting = window.setInterval(() => {
          if (!window.initSendOTP) return;
          window.clearInterval(waitForExisting);
          window.clearTimeout(existingTimeout);
          resolve();
        }, 100);
        const existingTimeout = window.setTimeout(() => {
          window.clearInterval(waitForExisting);
          if (!window.initSendOTP) reject(new Error("OTP_SERVICE_UNAVAILABLE"));
        }, 15_000);
        return;
      }

      const script = document.createElement("script");
      const timer = window.setTimeout(() => {
        script.remove();
        reject(new Error("OTP_SERVICE_TIMEOUT"));
      }, 20_000);
      script.src = "https://verify.msg91.com/otp-provider.js";
      script.async = true;
      script.onload = () => {
        window.clearTimeout(timer);
        if (window.initSendOTP) resolve();
        else reject(new Error("OTP_SERVICE_UNAVAILABLE"));
      };
      script.onerror = () => {
        window.clearTimeout(timer);
        script.remove();
        reject(new Error("OTP_NETWORK_ERROR"));
      };
      document.head.appendChild(script);
    }).catch((error) => {
      scriptReady = undefined;
      throw error;
    });
  }
  await scriptReady;
}

async function waitForExposedMethods() {
  if (window.sendOtp && window.retryOtp && window.verifyOtp) return;
  await new Promise<void>((resolve, reject) => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      if (window.sendOtp && window.retryOtp && window.verifyOtp) {
        window.clearInterval(timer);
        resolve();
      } else if (Date.now() - startedAt > 10_000) {
        window.clearInterval(timer);
        reject(new Error("OTP_SERVICE_UNAVAILABLE"));
      }
    }, 100);
  });
}

export async function initialiseOtpWidget(captchaRenderId: string) {
  const captchaElement = document.getElementById(captchaRenderId);
  if (widgetCaptchaRenderId && (widgetCaptchaRenderId !== captchaRenderId || widgetCaptchaElement !== captchaElement)) {
    widgetReady = undefined;
  }
  widgetCaptchaRenderId = captchaRenderId;
  widgetCaptchaElement = captchaElement;
  if (!widgetReady) {
    widgetReady = (async () => {
      const configResponse = await fetch("/api/otp/widget", {
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      const config = (await configResponse.json().catch(() => null)) as {
        widgetId?: string;
        tokenAuth?: string;
        error?: { message?: string };
      } | null;
      if (!configResponse.ok || !config?.widgetId || !config.tokenAuth) {
        throw new Error(config?.error?.message ?? "OTP_NOT_CONFIGURED");
      }

      await loadWidgetScript();
      window.initSendOTP!({
        widgetId: config.widgetId,
        tokenAuth: config.tokenAuth,
        exposeMethods: true,
        captchaRenderId,
        success: () => undefined,
        failure: () => undefined,
      });
      await waitForExposedMethods();
    })().catch((error) => {
      widgetReady = undefined;
      widgetCaptchaRenderId = undefined;
      widgetCaptchaElement = null;
      throw error;
    });
  }
  await widgetReady;
}

function providerCall(invoke: (success: ProviderCallback, failure: ProviderCallback) => void) {
  if (providerOperationActive) return Promise.reject(new Error("OTP_REQUEST_IN_PROGRESS"));
  providerOperationActive = true;
  return new Promise<unknown>((resolve, reject) => {
    let finished = false;
    const timer = window.setTimeout(() => {
      if (finished) return;
      finished = true;
      providerOperationActive = false;
      reject(new Error("OTP_SERVICE_TIMEOUT"));
    }, 30_000);
    const finish = (data: unknown, failed: boolean) => {
      if (finished) return;
      finished = true;
      providerOperationActive = false;
      window.clearTimeout(timer);
      if (failed) reject(data);
      else resolve(data);
    };
    try {
      invoke((data) => finish(data, false), (data) => finish(data, true));
    } catch (error) {
      finish(error, true);
    }
  });
}

export async function sendMobileOtp(mobile: string) {
  const parsed = mobileSchema.safeParse(mobile);
  if (!parsed.success) throw new Error("INVALID_MOBILE");
  if (!window.sendOtp) throw new Error("OTP_SERVICE_UNAVAILABLE");
  await providerCall((success, failure) => window.sendOtp!(`91${parsed.data}`, success, failure));
}

export async function resendMobileOtp() {
  if (!window.retryOtp) throw new Error("OTP_SERVICE_UNAVAILABLE");
  await providerCall((success, failure) => window.retryOtp!(null, success, failure));
}

function accessToken(data: unknown): string {
  const record = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const value = typeof data === "string"
    ? data
    : record?.["access-token"] ?? record?.accessToken ?? record?.token ?? record?.message;
  if (typeof value !== "string" || value.length > 12_000 || value.split(".").length !== 3) {
    throw new Error("OTP_VERIFICATION_INCOMPLETE");
  }
  return value;
}

export async function verifyMobileOtp(otp: string) {
  const parsed = otpSchema.safeParse(otp);
  if (!parsed.success) throw new Error("INVALID_OTP_FORMAT");
  if (!window.verifyOtp) throw new Error("OTP_SERVICE_UNAVAILABLE");
  return accessToken(await providerCall((success, failure) => window.verifyOtp!(parsed.data, success, failure)));
}

export async function exchangeVerifiedMobile(mobile: string, purpose: OtpPurpose, accessToken: string) {
  const response = await fetch("/api/otp/widget", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mobile, purpose, accessToken }),
    signal: AbortSignal.timeout(20_000),
  });
  const result = (await response.json().catch(() => null)) as (VerifiedMobileResult & {
    error?: { message?: string; code?: string };
  }) | null;
  if (!response.ok || !result?.ok) {
    const error = new Error(result?.error?.message ?? "Mobile verification failed. Please retry.");
    error.name = result?.error?.code ?? "OTP_VERIFY_FAILED";
    throw error;
  }
  return result;
}

function providerText(error: unknown): string {
  if (error instanceof Error) return `${error.name} ${error.message}`.toLowerCase();
  if (typeof error === "string") return error.toLowerCase();
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    return [record.type, record.code, record.message, record.error, record.description]
      .filter((value): value is string => typeof value === "string")
      .join(" ")
      .toLowerCase();
  }
  return "";
}

export function friendlyOtpError(error: unknown, phase: "send" | "verify" | "resend") {
  const detail = providerText(error);
  if (detail.includes("invalid_mobile") || detail.includes("invalid mobile")) return "Enter a valid 10-digit Indian mobile number.";
  if (detail.includes("invalid_otp_format")) return "Enter the complete 6-digit OTP.";
  if (detail.includes("expired")) return "This OTP has expired. Tap Resend OTP for a new code.";
  if (detail.includes("incorrect") || detail.includes("invalid otp") || detail.includes("not match") || detail.includes("mismatch")) return "Incorrect OTP. Check the code and try again.";
  if (detail.includes("captcha")) return "Complete the security check, then try again.";
  if (detail.includes("rate") || detail.includes("limit") || detail.includes("too many")) return "Too many attempts. Please wait before trying again.";
  if (detail.includes("already") && detail.includes("used")) return "This verification has already been used. Request a new OTP.";
  if (detail.includes("not configured") || detail.includes("being configured")) return "Mobile verification is being configured. Please try again later.";
  if (detail.includes("timeout") || detail.includes("network") || detail.includes("failed to fetch")) return "The OTP service could not be reached. Check your connection and retry.";
  if (error instanceof Error && error.message && !error.message.startsWith("OTP_")) return error.message;
  if (phase === "verify") return "OTP verification failed. Check the code or request a new OTP.";
  if (phase === "resend") return "A new OTP could not be sent. Please retry.";
  return "OTP could not be sent. Please retry.";
}
