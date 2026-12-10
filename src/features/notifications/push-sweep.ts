// Shared by the Vercel route /api/cron/notifications/sweep and the Cloudflare
// notifications Worker. Keep imports relative (or type-only) so the Worker can
// bundle this file without the app's "@/" path alias.
import { buildPushPayload, type PushSubscription } from "@block65/webcrypto-web-push";

import { logger } from "../../lib/logger";
import { isAllowedPushEndpoint } from "./contract";
import { notificationForDisplay, type NotificationInboxRow } from "./inbox-contract";

export type PushDelivery = {
  id: string;
  leaseToken: string;
  accountId: string;
  attempt: number;
  previews: boolean;
  event: NotificationInboxRow;
  subscription: Omit<PushSubscription, "expirationTime">;
};

/** Calls a service-role Postgres function and returns its result, throwing on failure. */
export type NotificationRpc = <T>(name: string, args?: Record<string, unknown>) => Promise<T>;

export type VapidKeys = { subject: string; publicKey: string; privateKey: string };

export type NotificationSweepDeps = {
  rpc: NotificationRpc;
  /** Null leaves push deliveries queued (for example before VAPID keys are configured). */
  vapid: VapidKeys | null;
  /** Sends claimed email jobs. A failure is logged and does not stop pushes. */
  runEmailSweep: () => Promise<void>;
};

export type NotificationSweepResult = { sent: number; failed: number; expired: number; pushSkipped: boolean };

const PUSH_BATCH_SIZE = 5;
const MAX_PUSH_BATCHES = 10;

export function pushContent(delivery: Pick<PushDelivery, "event" | "previews" | "accountId">) {
  const item = notificationForDisplay(delivery.event);
  return {
    id: item.id,
    accountId: delivery.accountId,
    title: delivery.previews ? item.title : "Pinpoint update",
    body: delivery.previews ? item.message.slice(0, 220) : "You have a new update. Open Pinpoint to view it.",
    href: item.href ?? "/profile/notifications",
  };
}

async function deliverPush(deps: NotificationSweepDeps & { vapid: VapidKeys }, delivery: PushDelivery) {
  const { rpc, vapid } = deps;
  let outcome = "retry";
  let errorCode: string | null = null;
  try {
    if (!isAllowedPushEndpoint(delivery.subscription.endpoint)) {
      outcome = "skipped";
      errorCode = "invalid_endpoint";
    } else {
      // Consent can change between claim and send, so check it again.
      const authorization = await rpc<{ allowed: boolean; previews: boolean }>("notifications_authorize_push", {
        target: delivery.id,
        lease: delivery.leaseToken,
      });
      if (!authorization.allowed) {
        await rpc("notifications_finish_push", { target: delivery.id, lease: delivery.leaseToken, outcome: "skipped", error_code: null });
        return "skipped" as const;
      }
      const payload = await buildPushPayload(
        { data: pushContent({ ...delivery, previews: authorization.previews }), options: { ttl: 60, urgency: "normal" } },
        { ...delivery.subscription, expirationTime: null },
        vapid,
      );
      const response = await fetch(delivery.subscription.endpoint, { ...payload, signal: AbortSignal.timeout(10_000), redirect: "error" });
      await response.body?.cancel();
      if (response.ok) outcome = "sent";
      else if (response.status === 404 || response.status === 410) outcome = "gone";
      else errorCode = `push_http_${response.status}`;
    }
  } catch {
    errorCode = "push_transport_failed";
  }
  await rpc("notifications_finish_push", { target: delivery.id, lease: delivery.leaseToken, outcome, error_code: errorCode });
  return outcome;
}

/**
 * One notification sweep: reminder events, the email queue, then up to
 * 50 push deliveries, five at a time. Each push is bounded by a 10 s timeout
 * and by its database lease, so an overlapping sweep cannot send it twice.
 */
export async function runNotificationSweep(deps: NotificationSweepDeps): Promise<NotificationSweepResult> {
  const requestId = crypto.randomUUID();
  let reminders: unknown;
  try {
    reminders = await deps.rpc("notifications_process_reminders", { batch_size: 100 });
  } catch {
    logger.warn("Reminder sweep unavailable", { requestId, code: "reminder_sweep_failed" });
  }
  try {
    await deps.runEmailSweep();
  } catch {
    logger.warn("Notification email sweep unavailable", { requestId, code: "email_sweep_failed" });
  }

  const counts = { sent: 0, failed: 0, expired: 0 };
  let total = 0;
  const { vapid } = deps;
  if (!vapid) {
    logger.warn("Push delivery skipped: VAPID keys are not configured", { requestId, code: "push_not_configured" });
  } else {
    for (let batch = 0; batch < MAX_PUSH_BATCHES; batch++) {
      const deliveries = await deps.rpc<PushDelivery[]>("notifications_claim_push", { batch_size: PUSH_BATCH_SIZE });
      if (!deliveries.length) break;
      total += deliveries.length;
      const outcomes = await Promise.all(deliveries.map((delivery) => deliverPush({ ...deps, vapid }, delivery)));
      for (const outcome of outcomes) {
        if (outcome === "sent") counts.sent++;
        else if (outcome === "gone") counts.expired++;
        else if (outcome === "retry") counts.failed++;
      }
    }
  }

  const metrics = await deps.rpc("notifications_metrics");
  logger.info("Notification sweep completed", { requestId, reminders, total, ...counts, metrics });
  return { ...counts, pushSkipped: !vapid };
}
