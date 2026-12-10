import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Checks the `Authorization: Bearer <CRON_SECRET>` header sent by the
 * schedulers (Supabase pg_cron through pg_net, or the Cloudflare
 * notifications Worker). Both sides are hashed first so the comparison takes
 * the same time whatever the header length. With no secret configured, every
 * request is refused.
 */
export function isAuthorizedCronRequest(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  const supplied = createHash("sha256").update(request.headers.get("authorization") ?? "").digest();
  return timingSafeEqual(expected, supplied);
}
