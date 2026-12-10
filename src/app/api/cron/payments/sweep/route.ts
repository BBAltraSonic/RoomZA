import { z } from "zod";

import { createPaystackClient } from "@/features/payments/paystack";
import { createRefundStore, dispatchDepositRefunds } from "@/features/payments/refunds";
import { runDepositSweep } from "@/features/payments/sweep";
import { apiFailure, apiSuccess, getRequestId } from "@/lib/api";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { createUntypedClient } from "@/lib/supabase/admin";

const sweepCounts = z.object({
  cancelled: z.number().int(),
  refundsStarted: z.number().int(),
  autoReleased: z.number().int(),
  reminders: z.number().int(),
});

/**
 * Deposit sweep (docs/deposit-payments-proposal.md): cancels abandoned
 * checkouts, starts uncontested refunds, releases deposits the renter never
 * answered, then sends waiting refunds to Paystack. Called every five minutes by
 * Supabase pg_cron on Vercel (or the roomza-notifications Worker on Cloudflare). pg_cron also runs the timed rules on their
 * own every 15 minutes; only this route can send refunds.
 */
async function handleSweep(request: Request) {
  const requestId = getRequestId(request);
  if (!isAuthorizedCronRequest(request)) {
    return apiFailure({ code: "unauthorized", message: "Unauthorized" }, 401, { requestId });
  }

  const client = createUntypedClient();
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  const result = await runDepositSweep({
    secretKey,
    liveSwitch: process.env.PAYSTACK_LIVE_PAYMENTS,
    sweep: async () => {
      const { data, error } = await client.rpc("pinpoint_deposit_sweep");
      if (error) throw new Error(`pinpoint_deposit_sweep failed: ${error.code ?? "unknown"}`);
      return sweepCounts.parse(data);
    },
    dispatch: () => dispatchDepositRefunds({
      paystack: createPaystackClient({ secretKey: secretKey ?? "" }),
      store: createRefundStore(client),
    }),
  });

  if (!result.ok) {
    return apiFailure({ code: "server_error", message: "The deposit sweep did not finish." }, 500, { requestId });
  }
  return apiSuccess({ swept: result.swept, refunds: result.refunds }, { requestId });
}

export const GET = handleSweep;
export const POST = handleSweep;
