// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/viewings/components/propose-viewing-modal", () => ({
  ProposeViewingModal: () => <button type="button">Propose viewing times</button>,
}));

import { ConversationViewingActions } from "./conversation-viewing-actions";

afterEach(cleanup);

describe("ConversationViewingActions", () => {
  it("offers viewing times only, with no call or video controls", () => {
    render(<ConversationViewingActions listingId="l1" applicationId="a1" />);
    expect(screen.getByRole("heading", { name: "Book a viewing" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Propose viewing times" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /call|video/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Instant Connect/)).not.toBeInTheDocument();
  });

  it("explains when viewing times are not available yet", () => {
    render(<ConversationViewingActions listingId="l1" applicationId={null} />);
    expect(screen.getByText(/unlock when this renter submits an application/)).toBeVisible();
  });
});
