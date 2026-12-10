import { dispatchClaimedEmailJobs } from "@/features/notifications/email-dispatch";
import { getRequestId } from "@/lib/api";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";

/** Email-only sweep, called by the Cloudflare notifications Worker. */
export async function POST(request: Request) {
  if (!isAuthorizedCronRequest(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await dispatchClaimedEmailJobs(getRequestId(request));
  if (!result.ok) return Response.json({ error: "Dispatch unavailable" }, { status: 503 });
  return Response.json({ processed: result.processed }, { headers: { "Cache-Control": "no-store" } });
}
