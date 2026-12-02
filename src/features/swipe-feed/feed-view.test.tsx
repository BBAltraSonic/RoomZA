// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ListingCardModel } from "@/features/map-discovery/lib/types";

const favorites = vi.hoisted(() => ({
  authenticated: false,
  saved: new Set<string>(),
  toggleFavorite: vi.fn(),
}));
const toastMock = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }));
const push = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...props }: { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a> }));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt, fill, ...props }: { src: string; alt: string; fill?: boolean }) => <img src={src} alt={alt} data-fill={fill ? "" : undefined} {...props} />,
  getImageProps: ({ src, sizes }: { src: string; sizes?: string }) => ({ props: { src, sizes } }),
}));
vi.mock("sonner", () => ({ toast: toastMock }));
vi.mock("@/features/map-discovery/hooks/use-favorites", () => ({
  useFavorites: () => ({
    authenticated: favorites.authenticated,
    isFavorite: (id: string) => favorites.saved.has(id),
    toggleFavorite: favorites.toggleFavorite,
  }),
}));
vi.mock("@/features/showings/contact-sheet", () => ({ ContactSheet: () => <button type="button">Contact</button> }));
vi.mock("@/features/applications/application-modal", () => ({ ApplicationModal: ({ trigger }: { trigger: ReactNode }) => trigger }));
vi.mock("@/features/admin/components/report-panel", () => ({ ReportPanel: () => null }));
vi.mock("@/features/chat/actions", () => ({ getOrCreateInquiryConversation: vi.fn() }));
vi.mock("@/features/purchase/actions", () => ({ contactSellerForPurchase: vi.fn(), requestPurchaseViewing: vi.fn() }));
vi.mock("@/features/purchase/use-purchase-progress", () => ({ usePurchaseProgress: () => [] }));

import { Activity } from "react";

import { FeedView, type FeedViewProps } from "./feed-view";
import { SESSION_PASSES_KEY } from "./session-passes";
import { GUEST_SAVES_KEY } from "./guest-saves";

const listing = (id: string, title: string): ListingCardModel => ({
  id, title, area: "Parkhurst", imageUrls: [`https://cdn.test/${id}.jpg`], price: 6000, listingType: "rent",
  bedrooms: 1, bathrooms: 1, propertyType: "cottage", rating: null, reviewCount: null, distanceKm: null,
});
const listings = [listing("a", "Garden cottage"), listing("b", "City loft"), listing("c", "Beach flat")];

function detailResponse(id: string) {
  return new Response(JSON.stringify({
    ok: true,
    data: {
      id, title: `Home ${id}`, address: "4 Oak Avenue", price: 6000, listing_type: "rent", latitude: -26.15, longitude: 28.03,
      bedrooms: 1, bathrooms: 1, property_type: "cottage", parking_type: "none", parking_count: 0, electricity_type: "prepaid",
      water_availability: "municipal", lease_duration: "12_months", availability_date: "2026-12-01", created_at: "2026-11-10T10:00:00.000Z",
      metadata: null, images: [], deposit_amount: 6000, admin_fee: 0,
    },
  }), { status: 200 });
}

function renderFeed(props: Partial<FeedViewProps> = {}) {
  const onCursorChange = vi.fn();
  const onClose = vi.fn();
  render(
    <FeedView listings={listings} listingMode="rent" surface="mobile" onCursorChange={onCursorChange} onClose={onClose} onOpenOnMap={vi.fn()} {...props} />,
  );
  return { onCursorChange, onClose };
}

const currentCard = () => screen.getByRole("article");
const pressInCard = (name: string) => fireEvent.click(within(currentCard()).getByRole("button", { name }));

beforeEach(() => {
  favorites.authenticated = false;
  favorites.saved = new Set();
  favorites.toggleFavorite.mockReset().mockResolvedValue(true);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => detailResponse(String(url).split("/").pop()!.split("?")[0]!)));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
  toastMock.mockClear();
  push.mockClear();
});

describe("FeedView", () => {
  it("should_show_one_listing_at_a_time_with_its_position", () => {
    renderFeed();
    expect(currentCard()).toHaveAccessibleName("Garden cottage");
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
  });

  it("should_keep_the_card_behind_out_of_reach_of_assistive_tech", () => {
    renderFeed();
    const behind = document.querySelector('[data-listing-id="b"]')!;
    expect(behind).toHaveAttribute("aria-hidden", "true");
    expect(behind).toHaveAttribute("inert");
  });

  it("should_move_on_after_a_pass_and_remember_it_for_the_session", async () => {
    const { onCursorChange } = renderFeed();
    pressInCard("Pass");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    expect(onCursorChange).toHaveBeenLastCalledWith("b");
    expect(JSON.parse(window.sessionStorage.getItem(SESSION_PASSES_KEY)!)).toEqual(["a"]);
  });

  it("should_tell_the_map_which_card_is_on_screen_and_which_come_next", async () => {
    const onQueueChange = vi.fn();
    renderFeed({ onQueueChange });
    expect(onQueueChange).toHaveBeenLastCalledWith({ current: "a", upcoming: ["b", "c"] });
    pressInCard("Pass");
    await waitFor(() => expect(onQueueChange).toHaveBeenLastCalledWith({ current: "b", upcoming: ["c"] }));
    const calls = onQueueChange.mock.calls.length;
    // Nothing changed, so nothing is reported again.
    fireEvent.scroll(currentCard());
    expect(onQueueChange).toHaveBeenCalledTimes(calls);
  });

  it("should_start_again_at_the_first_card_after_search_this_area", async () => {
    const onCursorChange = vi.fn();
    const view = render(<FeedView listings={listings} listingMode="rent" surface="desktop" onCursorChange={onCursorChange} restartToken={0} />);
    fireEvent.click(within(currentCard()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    view.rerender(<FeedView listings={listings} listingMode="rent" surface="desktop" onCursorChange={onCursorChange} restartToken={1} />);
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Garden cottage"));
    expect(onCursorChange).toHaveBeenLastCalledWith("a");
  });

  it("should_not_replay_an_old_restart_when_it_comes_back_from_behind_the_map", async () => {
    const feed = (mode: "visible" | "hidden") => (
      <Activity mode={mode}><FeedView listings={listings} listingMode="rent" surface="mobile" onCursorChange={vi.fn()} restartToken={1} openListingId="c" /></Activity>
    );
    const view = render(feed("visible"));
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Beach flat"));
    view.rerender(feed("hidden"));
    view.rerender(feed("visible"));
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Beach flat"));
    expect(screen.getByText("3 / 3")).toBeInTheDocument();
  });

  it("should_open_the_card_picked_on_the_map_and_never_report_the_one_it_left", async () => {
    const onCursorChange = vi.fn();
    const feed = (mode: "visible" | "hidden", openListingId?: string) => (
      <Activity mode={mode}><FeedView listings={listings} listingMode="rent" surface="mobile" onCursorChange={onCursorChange} openListingId={openListingId} /></Activity>
    );
    const view = render(feed("visible"));
    pressInCard("Pass");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    view.rerender(feed("hidden", "c"));
    onCursorChange.mockClear();
    view.rerender(feed("visible", "c"));
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Beach flat"));
    expect(onCursorChange).not.toHaveBeenCalledWith("b");
  });

  it("should_bring_back_the_last_listing_on_undo", async () => {
    renderFeed();
    pressInCard("Pass");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    pressInCard("Undo");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Garden cottage"));
  });

  it("should_save_for_a_guest_on_this_device_without_sending_them_to_sign_in", async () => {
    renderFeed();
    pressInCard("Save");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    expect(JSON.parse(window.localStorage.getItem(GUEST_SAVES_KEY)!)).toEqual([{ id: "a", listingType: "rent" }]);
    expect(push).not.toHaveBeenCalled();
    expect(toastMock).toHaveBeenCalledTimes(1);

    pressInCard("Save");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Beach flat"));
    expect(toastMock).toHaveBeenCalledTimes(1);
  });

  it("should_remove_a_guest_save_on_undo", async () => {
    renderFeed();
    pressInCard("Save");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    pressInCard("Undo");
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Garden cottage"));
    expect(within(currentCard()).getByRole("button", { name: "Save" })).toHaveAttribute("aria-pressed", "false");
    expect(JSON.parse(window.localStorage.getItem(GUEST_SAVES_KEY)!)).toEqual([]);
  });

  it("should_save_to_favourites_when_signed_in", async () => {
    favorites.authenticated = true;
    renderFeed();
    pressInCard("Save");
    await waitFor(() => expect(favorites.toggleFavorite).toHaveBeenCalledWith("a", { listingType: "rent" }));
    expect(window.localStorage.getItem(GUEST_SAVES_KEY)).toBeNull();
  });

  it("should_pass_and_save_from_the_keyboard", async () => {
    renderFeed();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    fireEvent.keyDown(window, { key: "z" });
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Garden cottage"));
  });

  it("should_go_back_to_the_map_from_the_photo_and_with_m_or_escape", () => {
    const { onClose } = renderFeed();
    fireEvent.click(screen.getByRole("button", { name: "Map" }));
    fireEvent.keyDown(window, { key: "m" });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("should_fill_the_card_with_the_photo_and_keep_no_header_row", () => {
    renderFeed();
    const feed = screen.getByRole("region", { name: "Listing feed" });
    expect(feed.querySelector("header")).toBeNull();
    const stage = within(currentCard()).getByText("Garden cottage").closest<HTMLElement>('[data-slot="feed-media-stage"]')!;
    expect(stage.style.height).toBe("100%");
    // The controls sit over the photo, not in a row above it.
    expect(document.querySelector('[data-slot="feed-overlay-controls"]')).toContainElement(screen.getByRole("button", { name: "Map" }));
    expect(document.querySelector('[data-slot="feed-action-dock"]')).toHaveAttribute("data-on-photo", "true");
  });

  it("should_run_edge_to_edge_on_phones_while_open", () => {
    renderFeed();
    // The page lets the photo run under the dock and floats the categories on it (globals.css).
    expect(document.body.dataset.feedImmersive).toBe("true");
    cleanup();
    expect(document.body.dataset.feedImmersive).toBeUndefined();
  });

  it("should_leave_the_desktop_page_as_it_is", () => {
    renderFeed({ surface: "desktop" });
    expect(document.body.dataset.feedImmersive).toBeUndefined();
  });

  it("should_say_list_on_desktop_where_the_list_comes_back", () => {
    renderFeed({ surface: "desktop" });
    expect(screen.getByRole("button", { name: "List" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Map" })).not.toBeInTheDocument();
  });

  it("should_name_the_filters_that_are_on_and_clear_them_on_desktop", () => {
    const onClear = vi.fn();
    renderFeed({ surface: "desktop", filters: { label: "Furnished", onClear } });
    expect(screen.getByRole("group", { name: "Filters on" })).toHaveTextContent("Furnished");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters: Furnished" }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  describe("as the only explore view (no onClose or onOpenOnMap)", () => {
    const renderPage = (props: Partial<FeedViewProps> = {}) => renderFeed({ onClose: undefined, onOpenOnMap: undefined, ...props });

    it("should_offer_no_way_back_to_the_map_or_list", () => {
      renderPage();
      expect(screen.queryByRole("button", { name: "Map" })).not.toBeInTheDocument();
      cleanup();
      renderPage({ surface: "desktop" });
      expect(screen.queryByRole("button", { name: "List" })).not.toBeInTheDocument();
      // The position stays.
      expect(screen.getByText("1 / 3")).toBeInTheDocument();
    });

    it("should_ignore_m_and_escape", () => {
      renderPage();
      fireEvent.keyDown(window, { key: "m" });
      fireEvent.keyDown(window, { key: "Escape" });
      expect(currentCard()).toHaveAccessibleName("Garden cottage");
    });

    it("should_hide_open_on_map_in_the_details", async () => {
      renderPage();
      await within(currentCard()).findByRole("heading", { name: "Location" });
      expect(within(currentCard()).queryByRole("button", { name: /Open on map/ })).not.toBeInTheDocument();
    });

    it("should_end_without_a_back_button_and_point_to_another_area", () => {
      renderPage({ listings: [] });
      expect(screen.getByRole("heading", { name: "No listings in this area yet" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Back to/ })).not.toBeInTheDocument();
    });

    it("should_put_the_browse_controls_on_the_top_row", () => {
      renderPage({ surface: "desktop", toolbar: <button type="button">Rent</button> });
      const toolbar = document.querySelector<HTMLElement>('[data-slot="feed-toolbar"]')!;
      expect(document.querySelector('[data-slot="feed-overlay-controls"]')).toContainElement(toolbar);
      expect(within(toolbar).getByRole("button", { name: "Rent" })).toBeInTheDocument();
      // Nothing steals focus when the feed is the page itself.
      expect(document.body).toHaveFocus();
    });
  });

  it("should_leave_the_filter_count_to_the_filters_button_on_phones", () => {
    // The top row is full on a phone: Map, the categories, Filters (with its count) and the position.
    renderFeed({ filters: { label: "Furnished", onClear: vi.fn() } });
    expect(screen.queryByRole("group", { name: "Filters on" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Map" })).toHaveTextContent("");
  });

  it("should_keep_pass_undo_and_save_on_the_side_rail_then_in_the_bar_once_scrolled", () => {
    renderFeed();
    const card = currentCard();
    const rail = card.querySelector<HTMLElement>('[data-slot="feed-side-rail"]')!;
    for (const name of ["Pass", "Undo", "Save"]) expect(within(rail).getByRole("button", { name })).toBeInTheDocument();
    const dock = card.querySelector<HTMLElement>('[data-slot="feed-action-dock"]')!;
    expect(within(dock).queryByRole("button", { name: "Pass" })).not.toBeInTheDocument();
    // Reading the details: the rail scrolls away with the photo, so the bar takes ✕ ↶ ♡.
    card.scrollTop = 200;
    fireEvent.scroll(card);
    for (const name of ["Pass", "Undo", "Save"]) expect(within(dock).getByRole("button", { name })).toBeInTheDocument();
  });

  it("should_give_the_top_row_a_solid_strip_while_reading_the_details", () => {
    renderFeed();
    const shade = document.querySelector('[data-slot="feed-top-shade"]')!;
    expect(shade).not.toHaveAttribute("data-solid");
    const card = currentCard();
    card.scrollTop = 200;
    fireEvent.scroll(card);
    expect(shade).toHaveAttribute("data-solid", "true");
    card.scrollTop = 0;
    fireEvent.scroll(card);
    expect(shade).not.toHaveAttribute("data-solid");
  });

  it("should_show_no_filter_pill_when_no_filter_is_on", () => {
    renderFeed();
    expect(screen.queryByRole("group", { name: "Filters on" })).not.toBeInTheDocument();
  });

  it("should_offer_passed_listings_again_at_the_end", async () => {
    renderFeed({ listings: [listings[0]!] });
    pressInCard("Pass");
    await screen.findByRole("heading", { name: "You've seen every listing in this area" });
    fireEvent.click(screen.getByRole("button", { name: "Show passed listings" }));
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Garden cottage"));
  });

  it("should_open_at_a_listing_from_the_map_and_follow_later_pin_taps", async () => {
    const { onCursorChange } = renderFeed({ openListingId: "b" });
    expect(currentCard()).toHaveAccessibleName("City loft");
    cleanup();
    const view = <FeedView listings={listings} listingMode="rent" surface="mobile" onCursorChange={onCursorChange} onClose={vi.fn()} onOpenOnMap={vi.fn()} openListingId="b" />;
    const { rerender } = render(view);
    rerender(<FeedView listings={listings} listingMode="rent" surface="mobile" onCursorChange={onCursorChange} onClose={vi.fn()} onOpenOnMap={vi.fn()} openListingId="c" />);
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Beach flat"));
  });

  it("should_keep_a_linked_listing_that_is_not_in_the_results", async () => {
    renderFeed({ openListingId: "zz" });
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Home zz"));
  });

  it("should_say_a_linked_listing_is_unavailable_and_carry_on_with_the_area", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const id = String(url).split("/").pop()!.split("?")[0]!;
      return id === "gone" ? new Response("{}", { status: 404 }) : detailResponse(id);
    }));
    const { onCursorChange } = renderFeed({ openListingId: "gone" });

    expect(await screen.findByText("That listing is no longer available.")).toBeInTheDocument();
    // The queue moves past the gone listing on the next tick.
    await waitFor(() => expect(currentCard()).toHaveAccessibleName("Garden cottage"));
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(onCursorChange).toHaveBeenLastCalledWith("a");

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("That listing is no longer available.")).not.toBeInTheDocument();
  });

  it("should_skip_a_listing_from_the_results_that_has_since_been_removed", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const id = String(url).split("/").pop()!.split("?")[0]!;
      return id === "a" ? new Response("{}", { status: 404 }) : detailResponse(id);
    }));
    renderFeed();

    await waitFor(() => expect(currentCard()).toHaveAccessibleName("City loft"));
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.queryByText("That listing is no longer available.")).not.toBeInTheDocument();
  });

  it("should_load_structured_details_and_the_actions_below_the_photo", async () => {
    renderFeed();
    const card = currentCard();
    expect(await within(card).findByRole("heading", { name: "Due before move-in" })).toBeInTheDocument();
    expect(within(card).getByRole("group", { name: "Property actions" })).toBeInTheDocument();
    expect(within(card).getByRole("heading", { name: "Lease and utilities" })).toBeInTheDocument();
  });

  it("should_show_the_description_without_live_tour_extras", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const response = detailResponse(String(url).split("/").pop()!.split("?")[0]!);
      const payload = await response.json();
      payload.data = { ...payload.data, description: "Garden cottage with its own entrance.", liveTourId: "tour-9" };
      return new Response(JSON.stringify(payload), { status: 200 });
    }));
    renderFeed();
    const card = currentCard();

    const about = await within(card).findByRole("region", { name: "About this home" });
    expect(within(about).getByText("Garden cottage with its own entrance.")).toBeInTheDocument();
    expect(within(card).queryByRole("link", { name: "Join live video tour" })).not.toBeInTheDocument();
  });

  it("should_say_so_when_nothing_matches", () => {
    renderFeed({ listings: [] });
    expect(screen.getByRole("heading", { name: "No listings in this area yet" })).toBeInTheDocument();
  });

  it("should_say_the_search_failed_instead_of_calling_the_area_empty", () => {
    const onRetry = vi.fn();
    renderFeed({ listings: [], resultsError: { message: "Listings could not be loaded. Check your connection.", onRetry } });
    expect(screen.getByRole("alert")).toHaveTextContent("Listings could not be loaded. Check your connection.");
    expect(screen.queryByRole("heading", { name: "No listings in this area yet" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("should_keep_the_cards_it_has_when_a_later_search_fails", () => {
    renderFeed({ resultsError: { message: "Listings could not be loaded.", onRetry: vi.fn() } });
    expect(currentCard()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});
