// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

import { LISTING_HANDOFF_KEY, saveListingHandoff } from "@/features/assistant/business/listing-handoff";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
vi.mock("./actions", () => ({ createListingDraft: vi.fn(), addAssistantWritingToDraft: vi.fn() }));
vi.mock("./location-picker-loader", () => ({ LocationPickerLoader: () => null }));

import { ListingDraftForm } from "./listing-draft-form";

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("ListingDraftForm with an assistant suggestion", () => {
  it("should_open_empty_without_a_suggestion", () => {
    render(<ListingDraftForm />);
    expect(screen.getByLabelText("Listing headline")).toHaveValue("");
    expect(screen.queryByText(/Filled in from the assistant/)).not.toBeInTheDocument();
  });

  it("should_fill_in_the_suggestion_and_say_what_will_be_added", () => {
    saveListingHandoff({ title: "2-bedroom apartment in Bellville", description: "A bright flat.", propertyType: "apartment", listingType: "sale", price: 1_250_000, features: ["wifi", "balcony"] });
    render(<ListingDraftForm />);
    expect(screen.getByLabelText("Listing headline")).toHaveValue("2-bedroom apartment in Bellville");
    expect(screen.getByRole("radio", { name: "For sale" })).toBeChecked();
    expect(screen.getByLabelText("Purchase price (ZAR)")).toHaveValue(1_250_000);
    expect(screen.getByRole("status")).toHaveTextContent("the suggested description and 2 features will be added to it");
  });

  it("should_start_blank_and_forget_the_suggestion_when_asked", () => {
    saveListingHandoff({ title: "2-bedroom apartment in Bellville", description: "", propertyType: null, listingType: "rent", price: null, features: [] });
    render(<ListingDraftForm />);
    fireEvent.click(screen.getByRole("button", { name: "Start blank" }));
    expect(screen.getByLabelText("Listing headline")).toHaveValue("");
    expect(window.sessionStorage.getItem(LISTING_HANDOFF_KEY)).toBeNull();
  });
});

describe("ListingDraftForm as a step-by-step wizard", () => {
  it("should_open_on_the_first_question_with_progress_on_basics", () => {
    render(<ListingDraftForm mapApiKey="test-key" />);
    expect(screen.getByRole("heading", { name: "What would you like to do?" })).toBeVisible();
    expect(screen.getByText("Basics · Step 1 of 4")).toBeInTheDocument();
    const progress = screen.getByRole("navigation", { name: "Listing progress" });
    expect(within(progress).getByText("Basics").closest("li")).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("radio", { name: "For rent" })).toBeChecked();
  });

  it("should_hold_people_on_a_question_until_it_is_answered", () => {
    render(<ListingDraftForm mapApiKey="test-key" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "What kind of place is it?" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "What kind of place is it?" })).toBeVisible();
    expect(screen.getByText("Select a property type")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "House" }));
    expect(screen.queryByText("Select a property type")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "Name it and set the rent" })).toBeVisible();
  });

  it("should_ask_for_the_rent_before_moving_on_to_the_location", () => {
    render(<ListingDraftForm mapApiKey="test-key" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("radio", { name: "Apartment" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Listing headline"), { target: { value: "Garden flat in Observatory" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByText("Enter the monthly rent")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Monthly rent (ZAR)"), { target: { value: "9500" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("heading", { name: "Where is it?" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Create private draft" })).toBeInTheDocument();
  });

  it("should_go_back_without_losing_answers", () => {
    render(<ListingDraftForm mapApiKey="test-key" />);
    fireEvent.click(screen.getByRole("radio", { name: "For sale" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("radio", { name: "For sale" })).toBeChecked();
  });
});
