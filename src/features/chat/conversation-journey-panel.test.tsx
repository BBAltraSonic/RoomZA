// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./journey-step-actions", () => ({
  JourneyStepActions: ({ actions }: { actions: { kind: string; label?: string }[] }) => (
    <>{actions.map((action) => <span key={action.kind + (action.label ?? "")}>action:{action.label ?? action.kind}</span>)}</>
  ),
}));
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { ConversationJourneyPanel } from "./conversation-journey-panel";

const baseProps = {
  journey: null,
  conversationId: "conversation-1",
  applicationId: "application-1",
  listingId: "listing-1",
  listingTitle: "A calm home",
};

describe("ConversationJourneyPanel", () => {
  afterEach(() => { cleanup(); refresh.mockClear(); });

  it("shows the journey header once on phones: opening it reveals only the steps", () => {
    const { container } = render(<ConversationJourneyPanel {...baseProps} applicationId={null} isLandlord={false} />);
    const mobile = container.querySelector("section[aria-label='Rental journey']")!;
    expect(mobile.textContent?.match(/Rental journey/gi)).toHaveLength(1);
    expect(mobile.textContent?.match(/20%/g)).toHaveLength(1);
    expect(mobile.querySelectorAll("[role='progressbar']")).toHaveLength(1);
  });

  it("lets a renter in an inquiry apply from the stuck step", () => {
    render(<ConversationJourneyPanel {...baseProps} applicationId={null} isLandlord={false} />);
    expect(screen.getAllByText("action:apply")).toHaveLength(2);
  });

  it("lets a landlord in an inquiry invite the renter to apply", () => {
    render(<ConversationJourneyPanel {...baseProps} applicationId={null} isLandlord />);
    expect(screen.getAllByText("action:Invite to apply")).toHaveLength(2);
    expect(screen.queryByText("action:apply")).toBeNull();
  });

  it("describes an inquiry as awaiting an application for its owner", () => {
    render(<ConversationJourneyPanel {...baseProps} applicationId={null} isLandlord />);
    expect(screen.queryByText("Application received")).toBeNull();
    expect(screen.getAllByText("Awaiting application").length).toBeGreaterThan(0);
  });

  it("does not invent progress when a linked application could not be loaded", () => {
    render(<ConversationJourneyPanel {...baseProps} isLandlord />);
    expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
    expect(screen.queryAllByText("20%")).toHaveLength(0);
    expect(screen.getAllByText("Application progress unavailable").length).toBeGreaterThan(0);
    const reload = screen.getAllByRole("button", { name: "Reload progress" })[0]!;
    fireEvent.click(reload);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("Application progress unavailable").length).toBeGreaterThan(0);
  });

  it("keeps the renter's next step when no application is attached", () => {
    render(<ConversationJourneyPanel {...baseProps} applicationId={null} isLandlord={false} />);
    expect(screen.getAllByText("Apply for this home").length).toBeGreaterThan(0);
    expect(screen.queryByText("Application progress unavailable")).toBeNull();
  });
});
