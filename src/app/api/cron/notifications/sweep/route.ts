import { dispatchClaimedEmailJobs } from "@/features/notifications/email-dispatch";
import { runNotificationSweep, type NotificationRpc, type VapidKeys } from "@/features/notifications/push-sweep";
import { apiFailure, apiSuccess, getRequestId } from "@/lib/api";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { logger } from "@/lib/logger";
import { createUntypedClient } from "@/lib/supabase/admin";

// Up to 10 push batches with a 10 s send timeout each, plus 20 emails.
export const maxDuration = 60;

function vapidKeys(): VapidKeys | null {
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const publicKey = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const subject = process.env.VAPID_SUBJECT || process.env.NEXT_PUBLIC_APP_URL;
  return privateKey && publicKey && subject ? { privateKey, publicKey, subject } : null;
}

/**
 * Notification sweep for the Vercel deployment: reminder events, queued
 * emails and Web Push deliveries. Supabase pg_cron calls it every minute
 * (supabase/migrations/20261119120000_schedule_app_crons_with_pg_net.sql).
 */
export async function POST(request: Request) {
  const requestId = getRequestId(request);
  if (!isAuthorizedCronRequest(request)) {
    return apiFailure({ code: "unauthorized", message: "Unauthorized" }, 401, { requestId });
  }

  const client = createUntypedClient();
  const rpc = (async (name: string, args?: Record<string, unknown>) => {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error(`${name} failed: ${error.code ?? "unknown"}`);
    return data;
  }) as NotificationRpc;

  try {
    const result = await runNotificationSweep({
      rpc,
      vapid: vapidKeys(),
      runEmailSweep: async () => {
        const email = await dispatchClaimedEmailJobs(requestId);
        if (!email.ok) throw new Error("email dispatch unavailable");
      },
    });
    return apiSuccess(result, { requestId });
  } catch {
    logger.error("Notification sweep failed", { requestId, code: "dispatch_failed" });
    return apiFailure({ code: "service_unavailable", message: "The notification sweep did not finish." }, 503, { requestId });
  }
}
