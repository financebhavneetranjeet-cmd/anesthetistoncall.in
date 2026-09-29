import { env } from "cloudflare:workers";
import webPush from "web-push";
import { isAdminMobile } from "./login";

type PushPayload = { title: string; body: string; url: string; tag: string };

export async function sendWebPush(userId: string, payload: PushPayload, notificationId?: string) {
  if (!env.DB || !env.WEB_PUSH_PUBLIC_KEY || !env.WEB_PUSH_PRIVATE_KEY) return;
  webPush.setVapidDetails("mailto:notifications@anesthetistoncall.in", env.WEB_PUSH_PUBLIC_KEY, env.WEB_PUSH_PRIVATE_KEY);
  const rows = await env.DB.prepare("SELECT id,endpoint,p256dh,auth FROM push_subscriptions WHERE user_id=?").bind(userId).all<{ id: string; endpoint: string; p256dh: string; auth: string }>();
  await Promise.all(rows.results.map(async (subscription) => {
    try {
      await webPush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(payload), { TTL: 300, urgency: "high" });
      if (payload.tag.startsWith("registration:")) console.info("Admin push sent successfully", { registrationId: payload.tag.slice(13), subscriptionId: subscription.id });
      if (notificationId) await env.DB!.prepare("INSERT INTO notification_deliveries(id,notification_id,channel,status) VALUES(?,?,'push','sent')").bind(crypto.randomUUID(), notificationId).run();
    } catch (error) {
      const statusCode = Number((error as { statusCode?: number }).statusCode ?? 0);
      if (statusCode === 404 || statusCode === 410) {
        await env.DB!.prepare("DELETE FROM push_subscriptions WHERE id=?").bind(subscription.id).run();
        if (payload.tag.startsWith("registration:")) console.info("Invalid Admin subscription removed", { subscriptionId: subscription.id, statusCode });
      }
      if (payload.tag.startsWith("registration:")) console.error("Admin push failed", { registrationId: payload.tag.slice(13), subscriptionId: subscription.id, statusCode: statusCode || undefined });
      if (notificationId) await env.DB!.prepare("INSERT INTO notification_deliveries(id,notification_id,channel,status,error_code) VALUES(?,?,'push','failed',?)").bind(crypto.randomUUID(), notificationId, statusCode ? `HTTP_${statusCode}` : "PUSH_SEND_FAILED").run();
    }
  }));
}

export async function sendWebPushForCase(caseId: string, kind: string) {
  if (!env.DB) return;
  const notices = await env.DB.prepare("SELECT id,user_id AS userId,title,body FROM notifications WHERE case_id=? AND kind=?").bind(caseId, kind).all<{ id: string; userId: string; title: string; body: string }>();
  await Promise.all(notices.results.map((notice) => sendWebPush(notice.userId, { title: notice.title, body: notice.body, url: `/cases#case-${caseId}`, tag: notice.id }, notice.id)));
}

// Called only for a newly committed registration. The registration ID is the
// notification tag, so duplicate subscriptions on a device collapse safely.
export async function notifyAdminsOfRegistration(registration: { id: string; role: "hospital" | "diagnostic_center" | "anesthetist" | "surgeon"; name: string }) {
  if (!env.DB) return;
  const admins = await env.DB.prepare("SELECT u.id, u.mobile FROM users u WHERE u.role='admin' AND u.status='verified' AND u.account_status='active' AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id=u.id)").all<{ id: string; mobile: string }>();
  const authorized = admins.results.filter(admin => isAdminMobile(admin.mobile));
  const counts = await Promise.all(authorized.map(async admin => {
    const row = await env.DB!.prepare("SELECT COUNT(*) AS count FROM push_subscriptions WHERE user_id=?").bind(admin.id).first<{ count: number }>();
    return row?.count ?? 0;
  }));
  console.info("Admin subscriptions found", { registrationId: registration.id, count: counts.reduce((a, b) => a + b, 0) });
  if (!env.WEB_PUSH_PUBLIC_KEY || !env.WEB_PUSH_PRIVATE_KEY) {
    console.error("Admin registration push failed", { registrationId: registration.id, reason: "VAPID_UNAVAILABLE" });
    return;
  }
  const role = { hospital: "Hospital", diagnostic_center: "Diagnostic Center", anesthetist: "Anaesthetist", surgeon: "Surgeon" }[registration.role];
  const name = registration.name.slice(0, 140);
  const url = registration.role === "hospital" || registration.role === "diagnostic_center" ? "/admin" : "/admin/clinicians";
  const payload = { title: "New Registration Received", body: `New ${role} registration: ${name}. Tap to review and approve. (${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST)`, url, tag: `registration:${registration.id}` };
  await Promise.all(authorized.map(async admin => {
    try {
      await sendWebPush(admin.id, payload);
      console.info("Admin registration push completed", { registrationId: registration.id, adminId: admin.id });
    } catch (error) {
      console.error("Admin registration push failed", { registrationId: registration.id, adminId: admin.id, reason: error instanceof Error ? error.name : "UNKNOWN" });
    }
  }));
}
