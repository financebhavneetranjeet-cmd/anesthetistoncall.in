import { env } from "cloudflare:workers";
import webPush from "web-push";

type PushPayload = { title: string; body: string; url: string; tag: string };

export async function sendWebPush(userId: string, payload: PushPayload, notificationId?: string) {
  if (!env.DB || !env.WEB_PUSH_PUBLIC_KEY || !env.WEB_PUSH_PRIVATE_KEY) return;
  webPush.setVapidDetails("mailto:notifications@anesthetistoncall.in", env.WEB_PUSH_PUBLIC_KEY, env.WEB_PUSH_PRIVATE_KEY);
  const rows = await env.DB.prepare("SELECT id,endpoint,p256dh,auth FROM push_subscriptions WHERE user_id=?").bind(userId).all<{ id: string; endpoint: string; p256dh: string; auth: string }>();
  await Promise.all(rows.results.map(async (subscription) => {
    try {
      await webPush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify(payload), { TTL: 300, urgency: "high" });
      if (notificationId) await env.DB!.prepare("INSERT INTO notification_deliveries(id,notification_id,channel,status) VALUES(?,?,'push','sent')").bind(crypto.randomUUID(), notificationId).run();
    } catch (error) {
      const statusCode = Number((error as { statusCode?: number }).statusCode ?? 0);
      if (statusCode === 404 || statusCode === 410) await env.DB!.prepare("DELETE FROM push_subscriptions WHERE id=?").bind(subscription.id).run();
      if (notificationId) await env.DB!.prepare("INSERT INTO notification_deliveries(id,notification_id,channel,status,error_code) VALUES(?,?,'push','failed',?)").bind(crypto.randomUUID(), notificationId, statusCode ? `HTTP_${statusCode}` : "PUSH_SEND_FAILED").run();
    }
  }));
}

export async function sendWebPushForCase(caseId: string, kind: string) {
  if (!env.DB) return;
  const notices = await env.DB.prepare("SELECT id,user_id AS userId,title,body FROM notifications WHERE case_id=? AND kind=?").bind(caseId, kind).all<{ id: string; userId: string; title: string; body: string }>();
  await Promise.all(notices.results.map((notice) => sendWebPush(notice.userId, { title: notice.title, body: notice.body, url: `/cases#case-${caseId}`, tag: notice.id }, notice.id)));
}
