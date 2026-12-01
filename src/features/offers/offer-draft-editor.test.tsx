// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { OfferWorkspaceDetail } from "./workspace-contract";

vi.mock("@/features/discovery/media-fields", () => ({ MediaFields: () => null, DealPriceFields: () => null, MediaReviewPreview: () => null }));

const mocks = vi.hoisted(() => ({ request: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("./workspace-request", () => ({ requestOfferWorkspace: mocks.request }));
vi.mock("@/features/map-discovery/location-selector", () => ({ LocationSelector: () => <button type="button">Choose location</button> }));
import { OfferDraftEditor } from "./offer-draft-editor";
import { OFFER_PERMISSION_STATEMENT, OFFER_PERMISSION_VERSION } from "./permission-contract";

const offerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const detail: OfferWorkspaceDetail = { offer: { id: offerId, version: 2, pendingRevisionId: null, withdrawnAt: null, updatedAt: "2026-10-01T12:00:00Z", draft: { title: "Original" } }, placeLabel: null, submission: null, history: [] };
afterEach(() => { cleanup(); window.location.hash = ""; });
beforeEach(() => vi.resetAllMocks());
const openReview = () => { window.location.hash = "#review"; };
describe("private editor conflict and submission behavior", () => {
  it("saves the post's Visit and booking links and previews their exact destinations", async () => {
    mocks.request.mockResolvedValue({ ok: true, data: { offerId, version: 3, pendingRevisionId: null } });
    openReview();
    render(<OfferDraftEditor detail={detail} />);
    fireEvent.change(screen.getByLabelText("Visit link"), { target: { value: "https://example.com/specific-offer" } });
    fireEvent.change(screen.getByLabelText("Booking link"), { target: { value: "https://example.com/book-offer" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText("Private draft saved.");
    expect(mocks.request.mock.calls[0]?.[0]).toMatchObject({ command: "save", draft: { visitUrl: "https://example.com/specific-offer", bookingUrl: "https://example.com/book-offer" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview draft" }));
    expect(screen.getByRole("link", { name: "https://example.com/specific-offer" })).toHaveAttribute("href", "https://example.com/specific-offer");
  });
  it("updates server publication status after approval while retaining unsaved form text", () => {
    const { rerender } = render(<OfferDraftEditor detail={detail} />);
    fireEvent.change(screen.getByLabelText("Offer title"), { target: { value: "Unsent text" } });
    rerender(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, version: 3, publication: { status: "live", checkedAt: detail.offer.updatedAt, revisionId: offerId, confirmedAt: detail.offer.updatedAt, startsAt: detail.offer.updatedAt, endsAt: "2099-01-01T00:00:00Z" } } }} />);
    expect(screen.getByText("Live")).toBeVisible();
    expect(screen.getByLabelText("Offer title")).toHaveValue("Unsent text");
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("This offer changed");
  });
  it("keeps unsaved text and blocks another save after HTTP 409", async () => {
    mocks.request.mockResolvedValue({ ok: false, status: 409, message: "Offer changed elsewhere." });
    render(<OfferDraftEditor detail={detail} />);
    fireEvent.change(screen.getByLabelText("Offer title"), { target: { value: "Keep my text" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Offer title")).toHaveValue("Keep my text");
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Load latest version" })).toBeEnabled();
    expect(mocks.request).toHaveBeenCalledOnce();
  });
  it("saves a partial draft with its captured version, then validates submission", async () => {
    mocks.request.mockResolvedValue({ ok: true, data: { offerId, version: 3, pendingRevisionId: null } });
    openReview();
    render(<OfferDraftEditor detail={detail} />);
    fireEvent.change(screen.getByLabelText("Offer title"), { target: { value: "Revised" } });
    expect(screen.getByRole("button", { name: "Submit for confirmation" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText("Private draft saved.");
    expect(mocks.request).toHaveBeenCalledWith({ command: "save", offerId, expectedVersion: 2, draft: { title: "Revised", publicContact: {}, contactConsent: false } });
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(OFFER_PERMISSION_STATEMENT) }));
    fireEvent.click(screen.getByRole("button", { name: "Submit for confirmation" }));
    await screen.findByRole("alert");
    expect(mocks.request).toHaveBeenCalledOnce();
  });
  it("keeps the editor to the draft, without version or submission history", () => {
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, pendingRevisionId: offerId }, submission: { id: offerId, content: { title: "Immutable submission" }, submittedAt: detail.offer.updatedAt } }} />);
    fireEvent.change(screen.getByLabelText("Offer title"), { target: { value: "Later private text" } });
    expect(screen.queryByText("Immutable submission")).not.toBeInTheDocument();
    expect(screen.queryByText(/Version 2/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Recent history" })).not.toBeInTheDocument();
    expect(screen.getByText("Unsaved changes")).toBeVisible();
    expect(screen.getByRole("button", { name: "Submit for confirmation" })).toBeDisabled();
  });
  it("requires an explicit withdrawal confirmation", async () => {
    mocks.request.mockResolvedValue({ ok: true, data: { offerId, version: 3, pendingRevisionId: null } });
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, pendingRevisionId: offerId } }} />);
    fireEvent.click(screen.getByRole("button", { name: "Withdraw offer" }));
    expect(mocks.request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm withdrawal" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith({ command: "withdraw", offerId, expectedVersion: 2 }));
    await screen.findByText("Withdrawn");
  });
  it("requires fresh confirmation and retains a stable revision ID after an uncertain outcome", async () => {
    mocks.request.mockResolvedValue({ ok: false, status: 500, message: "Try again" });
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, draft: {
      publicContact: { whatsapp: "+27215550100" }, contactConsent: true,
      title: "Offer", benefit: "Benefit", terms: "Terms", shopName: "Shop", address: "Public address",
      areaId: offerId, latitude: -33.96, longitude: 18.47,
      startsAt: "2099-10-01T00:00:00Z", endsAt: "2100-10-01T00:00:00Z",
      mediaIds: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab"], mediaRightsConfirmed: true,
    } } }} />);
    const submit = screen.getByRole("button", { name: "Submit for confirmation" });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(OFFER_PERMISSION_STATEMENT) }));
    fireEvent.click(submit);
    await screen.findByRole("alert");
    expect(mocks.request.mock.calls.at(0)?.[0]).toMatchObject({ command: "submit", expectedVersion: 2, permissionConfirmed: true, permissionVersion: OFFER_PERMISSION_VERSION });
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.request).toHaveBeenCalledTimes(2));
    expect(mocks.request.mock.calls.at(1)?.[0]).toEqual(mocks.request.mock.calls.at(0)?.[0]);
  });
});

const complete = {
  publicContact: { whatsapp: "+27215550100" }, contactConsent: true,
  title: "Offer", benefit: "Benefit", terms: "Terms", shopName: "Shop", address: "Public address",
  areaId: offerId, latitude: -33.96, longitude: 18.47,
  startsAt: "2099-10-01T00:00:00Z", endsAt: "2100-10-01T00:00:00Z",
  mediaIds: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab"], mediaRightsConfirmed: true,
};

describe("offer creation one question at a time", () => {
  it("opens a new offer on its first question, with every later answer off screen", () => {
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, draft: {} } }} />);
    expect(screen.getByRole("heading", { name: "What's the offer?" })).toBeVisible();
    expect(screen.getByLabelText("Offer title")).toBeVisible();
    expect(screen.getByLabelText("Exact terms")).not.toBeVisible();
    expect(screen.getByLabelText("Shop name")).not.toBeVisible();
    expect(screen.getByRole("navigation", { name: "Offer progress" })).toBeVisible();
    expect(screen.getByText("Offer · Step 1 of 4")).toBeVisible();
  });

  it("explains what is missing instead of moving on, then saves and moves on once answered", async () => {
    mocks.request.mockResolvedValue({ ok: true, data: { offerId, version: 3, pendingRevisionId: null } });
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, draft: {} } }} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Give the offer a short title.")).toBeVisible();
    expect(screen.getByText("Say what shoppers get.")).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Offer title"), { target: { value: "2-for-1 coffees" } });
    fireEvent.change(screen.getByLabelText("What shoppers get"), { target: { value: "Buy one large coffee, get one free." } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { name: "Any conditions?" })).toBeVisible();
    expect(mocks.request).toHaveBeenCalledWith({ command: "save", offerId, expectedVersion: 2, draft: { title: "2-for-1 coffees", benefit: "Buy one large coffee, get one free.", publicContact: {}, contactConsent: false } });
  });

  it("adds common conditions with a tap", () => {
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, draft: { title: "T", benefit: "B" } } }} />);
    expect(screen.getByRole("heading", { name: "Any conditions?" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "While stocks last" }));
    fireEvent.click(screen.getByRole("button", { name: "One per customer" }));
    expect(screen.getByLabelText("Exact terms")).toHaveValue("While stocks last\nOne per customer");
    fireEvent.click(screen.getByRole("button", { name: "While stocks last" }));
    expect(screen.getByLabelText("Exact terms")).toHaveValue("One per customer");
    expect(screen.getByRole("button", { name: "One per customer" })).toHaveAttribute("aria-pressed", "true");
  });

  it("fills the dates from quick choices", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T07:35:00Z"));
    try {
      render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, draft: { title: "T", benefit: "B", terms: "Terms" } } }} />);
      expect(screen.getByRole("heading", { name: "When does it run?" })).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Now" }));
      fireEvent.click(screen.getByRole("button", { name: "1 week" }));
      expect(screen.getByLabelText("Or pick a date and time")).toHaveValue("2026-12-01T09:35");
      expect(screen.getByLabelText("Or pick when it ends")).toHaveValue("2026-12-07T23:59");
    } finally { vi.useRealTimers(); }
  });

  it("opens a finished draft on the review, with a way back into every answer", () => {
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, draft: complete } }} />);
    expect(screen.getByRole("heading", { name: "Review and submit" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /^Edit Shop:/ }));
    expect(screen.getByRole("heading", { name: "Which shop is it at?" })).toBeVisible();
    expect(screen.getByLabelText("Shop name")).toHaveValue("Shop");
  });

  it("flags what blocks submission on the review and links to the screen that fixes it", () => {
    openReview();
    render(<OfferDraftEditor detail={{ ...detail, offer: { ...detail.offer, draft: { ...complete, mediaIds: undefined, mediaRightsConfirmed: undefined } } }} />);
    expect(screen.getByText("1 thing needs finishing before you can submit.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Withdraw offer" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Fix Photos:/ }));
    expect(screen.getByRole("heading", { name: "Add photos" })).toBeVisible();
  });
});
