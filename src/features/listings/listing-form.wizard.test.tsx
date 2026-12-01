// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

const actions = vi.hoisted(() => ({
  createListing: vi.fn(),
  updateListing: vi.fn(),
  publishListing: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
vi.mock("./actions", () => actions);
vi.mock("./location-picker-loader", () => ({
  LocationPickerLoader: ({ defaultAddress, defaultLat, defaultLng }: { defaultAddress?: string; defaultLat?: number; defaultLng?: number }) => (
    <>
      <input type="hidden" name="address" value={defaultAddress ?? ""} />
      <input type="hidden" name="latitude" value={defaultLat ?? ""} />
      <input type="hidden" name="longitude" value={defaultLng ?? ""} />
    </>
  ),
}));
vi.mock("./image-uploader", () => ({ ImageUploader: () => <p>Photo uploader</p> }));
vi.mock("./components/instant-connect-publisher", () => ({ InstantConnectPublisher: () => null }));

import { ListingForm } from "./listing-form";

const basics = {
  id: "8d0f7780-3c3b-4b0a-9a64-0f6f4f4b2b1a",
  updated_at: "2026-11-30T10:00:00.000Z",
  listing_type: "rent" as const,
  title: "Garden flat in Observatory",
  property_type: "apartment" as const,
  price: 9500,
  address: "4 Lower Main Road, Observatory",
  latitude: -33.94,
  longitude: 18.47,
};

const complete = {
  ...basics,
  bedrooms: 1,
  bathrooms: 1,
  parking_type: "uncovered" as const,
  parking_count: 1,
  electricity_type: "prepaid" as const,
  water_availability: "municipal" as const,
  lease_duration: "12_months" as const,
  availability_date: "2027-01-01",
};

beforeEach(() => {
  window.history.replaceState(null, "", "/dashboard/listings/x/edit");
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ListingForm as a step-by-step wizard", () => {
  it("should_reopen_a_new_draft_on_the_first_unanswered_question", () => {
    render(<ListingForm mode="edit" listingStatus="draft" mapApiKey="k" defaultValues={basics} />);
    expect(screen.getByRole("heading", { name: "Rooms and parking" })).toBeVisible();
    expect(screen.getByText("Details · Step 1 of 5")).toBeInTheDocument();
  });

  it("should_keep_people_on_a_screen_until_its_required_answers_are_in", async () => {
    render(<ListingForm mode="edit" listingStatus="draft" mapApiKey="k" defaultValues={basics} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "Rooms and parking" })).toBeVisible();
    expect(within(document.getElementById("step-rooms")!).getByText("Enter the number of bedrooms")).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText("Bedrooms")).toHaveFocus());
    expect(actions.updateListing).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "More bedrooms" }));
    fireEvent.click(screen.getByRole("button", { name: "More bathrooms" }));
    fireEvent.click(screen.getByRole("radio", { name: "None" }));
    expect(screen.getByLabelText("Parking bays")).toHaveValue(0);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "How do power and water work?" })).toBeVisible();
  });

  it("should_save_a_complete_draft_as_people_continue", async () => {
    actions.updateListing.mockResolvedValue({ success: true, data: { listingId: complete.id, updatedAt: "2026-11-30T10:05:00.000Z" } });
    window.history.replaceState(null, "", "/dashboard/listings/x/edit#costs");
    render(<ListingForm mode="edit" listingStatus="draft" mapApiKey="k" defaultValues={complete} />);
    expect(screen.getByRole("heading", { name: "What will it really cost?" })).toBeVisible();

    fireEvent.click(screen.getAllByRole("radio", { name: "Included" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "What does it come with?" })).toBeVisible());
    expect(actions.updateListing).toHaveBeenCalledTimes(1);
    const sent = actions.updateListing.mock.calls[0]![1] as FormData;
    expect(sent.get("electricity_included")).toBe("true");
    expect(sent.get("bedrooms")).toBe("1");
    expect(screen.getAllByText("Draft saved").length).toBeGreaterThan(0);
  });

  it("should_open_a_live_listing_on_its_overview_with_a_way_into_each_section", () => {
    render(<ListingForm mode="edit" listingStatus="published" mapApiKey="k" defaultValues={complete} defaultImages={[]} />);
    expect(screen.getByRole("heading", { name: "Your listing" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Rooms and parking/ }));
    expect(screen.getByRole("heading", { name: "Rooms and parking" })).toBeVisible();
    expect(screen.getByLabelText("Bedrooms")).toHaveValue(1);
    expect(window.location.hash).toBe("#rooms");
  });

  it("should_list_what_stops_a_draft_going_live", () => {
    window.history.replaceState(null, "", "/dashboard/listings/x/edit#review");
    render(<ListingForm mode="edit" listingStatus="draft" mapApiKey="k" defaultValues={complete} defaultImages={[]} />);
    expect(screen.getByRole("heading", { name: "Review and publish" })).toBeVisible();
    expect(screen.getByText("1 thing needs finishing before this can go live.")).toBeInTheDocument();
    expect(screen.getByText("Add at least 3 photos. You have 0.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Publish listing" }));
    expect(actions.updateListing).not.toHaveBeenCalled();
    expect(screen.getByText("Finish these details to publish")).toBeInTheDocument();
  });
});
