import { describe, expect, it } from "vitest";

import { discoveryRequestErrorMessage, emptyResultsErrorMessage } from "./request-status";

describe("discoveryRequestErrorMessage", () => {
  it("keeps offline, rate-limit, validation, and server failures distinct", () => {
    expect(discoveryRequestErrorMessage("server_error", false)).toContain("offline");
    expect(discoveryRequestErrorMessage("rate_limited", true)).toContain("temporarily limited");
    expect(discoveryRequestErrorMessage("validation_failed", true)).toContain("Recenter");
    expect(discoveryRequestErrorMessage("server_error", true)).toContain("previous results");
  });
});

describe("emptyResultsErrorMessage", () => {
  it("drops the promise of previous results when there are none to keep", () => {
    expect(emptyResultsErrorMessage(discoveryRequestErrorMessage("server_error", true))).toBe("Homes in this area could not be loaded. Try again in a moment.");
    expect(emptyResultsErrorMessage(discoveryRequestErrorMessage("server_error", false))).toContain("offline");
  });
});
