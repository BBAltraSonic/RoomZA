import { afterEach, describe, expect, it, vi } from "vitest";

import { runNotificationSweep, type NotificationRpc } from "./push-sweep";

const event = {
  id: "11111111-1111-4111-8111-111111111111",
  type: "new_message" as const,
  payload: { message: "Private fixture preview" },
  read_at: null,
  created_at: "2026-10-13T00:00:00Z",
};
const delivery = {
  id: "delivery",
  leaseToken: "lease",
  accountId: "fixture",
  attempt: 1,
  previews: true,
  event,
  subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/fixture", keys: { p256dh: "p", auth: "a" } },
};

function fakeRpc(handlers: Record<string, unknown>) {
  const calls: string[] = [];
  const rpc = (async (name: string) => {
    calls.push(name);
    if (!(name in handlers)) throw new Error(`unexpected rpc ${name}`);
    return handlers[name];
  }) as NotificationRpc;
  return { rpc, calls };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("runNotificationSweep", () => {
  it("should run reminders and the email sweep but leave pushes queued when VAPID keys are missing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { rpc, calls } = fakeRpc({ notifications_process_reminders: {}, notifications_metrics: {} });
    const runEmailSweep = vi.fn().mockResolvedValue(undefined);

    const result = await runNotificationSweep({ rpc, vapid: null, runEmailSweep });

    expect(runEmailSweep).toHaveBeenCalledTimes(1);
    expect(calls).toContain("notifications_process_reminders");
    expect(calls).not.toContain("notifications_claim_push");
    expect(result).toEqual({ sent: 0, failed: 0, expired: 0, pushSkipped: true });
  });

  it("should keep sending pushes when the email sweep fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    let claims = 0;
    const finished: unknown[] = [];
    const rpc = (async (name: string, args?: unknown) => {
      if (name === "notifications_claim_push") return claims++ === 0 ? [{ ...delivery, subscription: { ...delivery.subscription, endpoint: "https://evil.example/push" } }] : [];
      if (name === "notifications_finish_push") { finished.push(args); return true; }
      return {};
    }) as NotificationRpc;

    const result = await runNotificationSweep({
      rpc,
      vapid: { subject: "https://fixture.invalid", publicKey: "pub", privateKey: "priv" },
      runEmailSweep: async () => { throw new Error("email down"); },
    });

    // The disallowed endpoint is skipped without any network call.
    expect(finished).toEqual([{ target: "delivery", lease: "lease", outcome: "skipped", error_code: "invalid_endpoint" }]);
    expect(result).toMatchObject({ sent: 0, failed: 0, expired: 0, pushSkipped: false });
  });
});
