import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), dispatchEmail: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createUntypedClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock("@/features/notifications/email-dispatch", () => ({ dispatchClaimedEmailJobs: mocks.dispatchEmail }));

import { POST } from "./route";

function sweepRequest(authorization?: string) {
  return new Request("https://roomza.test/api/cron/notifications/sweep", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("POST /api/cron/notifications/sweep", () => {
  it("should refuse a request without the cron secret", async () => {
    vi.stubEnv("CRON_SECRET", "cron-secret");
    expect((await POST(sweepRequest())).status).toBe(401);
    expect((await POST(sweepRequest("Bearer wrong"))).status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.dispatchEmail).not.toHaveBeenCalled();
  });

  it("should run reminders, emails and pushes through the service-role client", async () => {
    vi.stubEnv("CRON_SECRET", "cron-secret");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    vi.stubEnv("VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_SUBJECT", "https://roomza.test");
    mocks.dispatchEmail.mockResolvedValue({ ok: true, processed: 2 });
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "notifications_claim_push") return { data: [], error: null };
      return { data: {}, error: null };
    });

    const response = await POST(sweepRequest("Bearer cron-secret"));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      data: { sent: 0, failed: 0, expired: 0, pushSkipped: false },
    });
    expect(mocks.dispatchEmail).toHaveBeenCalledTimes(1);
    expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual(
      expect.arrayContaining(["notifications_process_reminders", "notifications_claim_push", "notifications_metrics"]),
    );
  });

  it("should report the sweep as unavailable when the push queue cannot be read", async () => {
    vi.stubEnv("CRON_SECRET", "cron-secret");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
    vi.stubEnv("VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_SUBJECT", "https://roomza.test");
    mocks.dispatchEmail.mockResolvedValue({ ok: true, processed: 0 });
    mocks.rpc.mockImplementation(async (name: string) =>
      name === "notifications_claim_push" ? { data: null, error: { code: "57014" } } : { data: {}, error: null });

    const response = await POST(sweepRequest("Bearer cron-secret"));

    expect(response.status).toBe(503);
  });
});
