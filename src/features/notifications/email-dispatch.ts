import "server-only";

import { processNotificationJob } from "@/features/notifications/jobs";
import { createUntypedClient } from "@/lib/supabase/admin";

const EMAIL_BATCH_SIZE = 20;

/** Claims up to 20 queued notification emails and sends each one. */
export async function dispatchClaimedEmailJobs(requestId: string) {
  const client = createUntypedClient();
  const { data, error } = await client.rpc("notifications_claim_email", { batch_size: EMAIL_BATCH_SIZE });
  if (error) return { ok: false as const, processed: 0 };
  let processed = 0;
  for (const id of (data ?? []) as string[]) {
    const result = await processNotificationJob(id, requestId);
    if (result.sent) processed++;
  }
  return { ok: true as const, processed };
}
