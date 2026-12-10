import { afterEach, describe, expect, it, vi } from "vitest";

import { isAuthorizedCronRequest } from "@/lib/cron-auth";

function cronRequest(authorization?: string) {
  return new Request("https://roomza.test/api/cron/anything", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("isAuthorizedCronRequest", () => {
  it("should accept the configured bearer secret", () => {
    vi.stubEnv("CRON_SECRET", "cron-secret-fixture");
    expect(isAuthorizedCronRequest(cronRequest("Bearer cron-secret-fixture"))).toBe(true);
  });

  it("should refuse a missing or wrong secret", () => {
    vi.stubEnv("CRON_SECRET", "cron-secret-fixture");
    expect(isAuthorizedCronRequest(cronRequest())).toBe(false);
    expect(isAuthorizedCronRequest(cronRequest("Bearer wrong"))).toBe(false);
    expect(isAuthorizedCronRequest(cronRequest("cron-secret-fixture"))).toBe(false);
  });

  it("should refuse every request while no secret is configured", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(isAuthorizedCronRequest(cronRequest("Bearer "))).toBe(false);
    expect(isAuthorizedCronRequest(cronRequest())).toBe(false);
  });
});
