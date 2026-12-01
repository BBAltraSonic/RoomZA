// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useState } from "react";
import { DiscoveryShell } from "./discovery-shell";
import { DiscoveryDetailSurface } from "./discovery-detail-surface";
import { DiscoveryResultsSummary } from "./discovery-results-summary";
import { DiscoverySearch } from "@/components/navigation/discovery-search-dock";

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Browse({ category = "service", count = 4, loading = false, error = false, retry = vi.fn() }: {
  category?: string; count?: number; loading?: boolean; error?: boolean; retry?: () => void;
}) {
  const [detail, setDetail] = useState(false);
  return <DiscoveryShell sheetKey={category} resultsLabel="Nearby results" detailLabel="Listing details"
    resultsSummary={<DiscoveryResultsSummary label="Services" count={count} loading={loading} error={error} onRetry={retry} />}
    header={<header>Navigation<DiscoverySearch view="map"><input aria-label="Search listings" /></DiscoverySearch></header>}
    map={<button>Map marker</button>}
    results={<div><button onClick={() => setDetail(true)}>Open listing</button><p>Listing cards</p></div>}
    detail={detail ? <DiscoveryDetailSurface label="Listing details" onClose={() => setDetail(false)}><button onClick={() => setDetail(false)}>Back to results</button><p>Complete details</p></DiscoveryDetailSurface> : undefined} />;
}
const sheet = () => document.querySelector<HTMLElement>("[data-snap]")!;

it("starts in Browse with the list visible and toggles Full List and Show map", () => {
  render(<Browse />);
  expect(sheet()).toHaveAttribute("data-snap", "browse");
  expect(screen.getByText("Listing cards")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "↑ Full list" }));
  expect(sheet()).toHaveAttribute("data-snap", "full");
  fireEvent.click(screen.getByRole("button", { name: "↓ Show map" }));
  expect(sheet()).toHaveAttribute("data-snap", "browse");
});

it("keeps one search input docked and never moves the sheet on search focus", () => {
  render(<Browse />);
  const input = screen.getByRole("textbox", { name: "Search listings" });
  expect(input.closest('[data-slot="discovery-search-dock"]')).not.toBeNull();
  fireEvent.focus(input);
  expect(sheet()).toHaveAttribute("data-snap", "browse");
  fireEvent.click(screen.getByRole("button", { name: "↑ Full list" }));
  fireEvent.focus(input);
  expect(sheet()).toHaveAttribute("data-snap", "full");
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
});

it("persists positions separately for Services, Shopping, Places and Events", () => {
  for (const [category, snap] of [["service", "browse"], ["shopping", "full"], ["tourism", "browse"], ["event", "full"]] as const) {
    render(<Browse category={category} />);
    expect(sheet()).toHaveAttribute("data-snap", "browse");
    if (snap === "full") fireEvent.click(screen.getByRole("button", { name: "↑ Full list" }));
    cleanup();
    render(<Browse category={category} />);
    expect(sheet()).toHaveAttribute("data-snap", snap);
    cleanup();
  }
});

it("restores a stored Peek position as Browse", () => {
  window.sessionStorage.setItem("pinpoint:discovery-sheet:service", "peek");
  render(<Browse />);
  expect(sheet()).toHaveAttribute("data-snap", "browse");
});

it("shows loading, failed refresh with retry, and empty states in the Browse header", () => {
  const retry = vi.fn();
  const view = render(<Browse loading />);
  expect(screen.getByRole("status")).toHaveTextContent("Checking services");
  view.rerender(<Browse error retry={retry} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Previous results kept");
  fireEvent.click(screen.getByRole("button", { name: "Retry services" }));
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.getByText("Listing cards")).toBeVisible();
  view.rerender(<Browse count={0} />);
  expect(screen.getByRole("status")).toHaveTextContent("No matching listings");
});

it("restores Browse and the prior scroll position after contained detail dismissal", () => {
  render(<Browse />);
  const scroller = document.querySelector<HTMLElement>(".scroll-contained")!;
  Object.defineProperties(scroller, { scrollHeight: { value: 2000 }, clientHeight: { value: 500 } });
  scroller.scrollTop = 240;
  fireEvent.scroll(scroller);
  fireEvent.click(screen.getByRole("button", { name: "Open listing" }));
  const details = screen.getByRole("group", { name: "Listing details" });
  expect(details.closest('[data-slot="mobile-detail-sheet"]')).not.toBeNull();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText("Navigation")).toBeVisible();
  expect(screen.getByRole("button", { name: "Map marker" })).toBeVisible();
  expect(within(details).getByRole("button", { name: "Back to results" })).toHaveFocus();
  fireEvent.keyDown(details, { key: "Escape" });
  expect(sheet()).toHaveAttribute("data-snap", "browse");
  expect(document.querySelector<HTMLElement>(".scroll-contained")!.scrollTop).toBe(240);
});

it("ignores invalid stored positions and works when storage is unavailable", () => {
  window.sessionStorage.setItem("pinpoint:discovery-sheet:service", "invalid");
  const view = render(<Browse />);
  expect(sheet()).toHaveAttribute("data-snap", "browse");
  view.unmount();
  const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  render(<Browse />);
  fireEvent.click(screen.getByRole("button", { name: "↑ Full list" }));
  expect(sheet()).toHaveAttribute("data-snap", "full");
  get.mockRestore(); set.mockRestore();
});

it("keeps desktop results and map operable while details float over the map", () => {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("min-width"), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  render(<Browse />);
  fireEvent.click(screen.getByRole("button", { name: "Open listing" }));
  expect(screen.getByText("Listing cards")).toBeVisible();
  expect(screen.getByRole("button", { name: "Map marker" })).toBeVisible();
  const details = document.querySelector('[data-slot="desktop-floating-details"]')!;
  expect(details.closest('[aria-label="Discovery map"]')).not.toBeNull();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Expand listing details" }));
  expect(details).toHaveAttribute("data-expanded", "true");
  fireEvent.click(screen.getByRole("button", { name: "Back to results" }));
  expect(document.querySelector('[data-slot="desktop-floating-details"]')).toBeNull();
  expect(screen.getByText("Listing cards")).toBeVisible();
});

it("puts a rail detail in place of the desktop list and brings the list back where it was", () => {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("min-width"), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  function RailBrowse() {
    const [open, setOpen] = useState(false);
    return <DiscoveryShell sheetKey="rail" resultsLabel="Nearby results" detailLabel="Listing feed" detailPlacement={open ? "rail" : "floating"}
      header={<header>Navigation</header>} map={<button>Map marker</button>}
      results={<div><button onClick={() => setOpen(true)}>Open feed</button><p>Listing cards</p></div>}
      detail={open ? <button onClick={() => setOpen(false)}>List</button> : undefined} />;
  }
  render(<RailBrowse />);
  const list = screen.getByRole("complementary", { name: "Nearby results" });
  fireEvent.click(screen.getByRole("button", { name: "Open feed" }));
  const feed = screen.getByRole("complementary", { name: "Listing feed" });
  expect(feed).toHaveAttribute("data-slot", "discovery-rail-detail");
  expect(feed.closest('[aria-label="Discovery map"]')).toBeNull();
  expect(document.querySelector('[data-slot="desktop-floating-details"]')).toBeNull();
  expect(screen.getByRole("button", { name: "Map marker" })).toBeVisible();
  // The list stays mounted under the feed, out of reach, so it returns as it was.
  expect(list).toBeInTheDocument();
  expect(list.parentElement).toHaveAttribute("inert");
  expect(screen.queryByRole("button", { name: "Open feed" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "List" }));
  expect(screen.queryByRole("complementary", { name: "Listing feed" })).not.toBeInTheDocument();
  expect(screen.getByRole("complementary", { name: "Nearby results" })).toBe(list);
  expect(list.parentElement).not.toHaveAttribute("inert");
});

it("puts a rail detail flush under the app bar on phones", () => {
  render(<DiscoveryShell sheetKey="rail-phone" resultsLabel="Nearby results" detailLabel="Listing feed" detailPlacement="rail"
    header={<header>Navigation</header>} map={<button>Map marker</button>} results={<p>Listing cards</p>} detail={<p>Feed</p>} />);
  const sheet = screen.getByRole("complementary", { name: "Listing feed" });
  expect(sheet).toHaveAttribute("data-flush", "true");
  expect(sheet.style.top).toBe("0px");
  expect(sheet.className).not.toContain("rounded-t-2xl");
  // Filters opened from the bar rise over the feed, since the sheet they normally open in is away.
  // The panel sits beside the feed, not in it, so it still opens while the map view hides the feed.
  expect(sheet.querySelector('[data-slot="discovery-feed-panel"]')).toBeNull();
  expect(sheet.parentElement!.querySelector('[data-slot="discovery-feed-panel"]')).not.toBeNull();
});

it("takes the feed's edge-to-edge look on phones from the first paint, before the feed itself has loaded", () => {
  const view = (props: { mobileView?: "detail" | "map"; detail?: boolean }) => <DiscoveryShell sheetKey="rail-phone" resultsLabel="Nearby results" detailLabel="Listing feed" detailPlacement="rail"
    header={<header>Navigation</header>} map={<button>Map marker</button>} results={<p>Listing cards</p>}
    detail={props.detail === false ? undefined : <p>Loading listing feed</p>} mobileView={props.mobileView} />;
  const { rerender } = render(view({}));
  // Only the shell holds it here: the detail is a stand-in for the feed's loading skeleton.
  expect(document.body.dataset.feedImmersive).toBe("true");
  rerender(view({ mobileView: "map" }));
  expect(document.body.dataset.feedImmersive).toBeUndefined();
  expect(document.body.dataset.feedMapView).toBe("true");
  rerender(view({}));
  expect(document.body.dataset.feedImmersive).toBe("true");
  rerender(view({ detail: false }));
  expect(document.body.dataset.feedImmersive).toBeUndefined();
  cleanup();
  expect(document.body.dataset.feedImmersive).toBeUndefined();
});

it("leaves the page as it is for a floating detail on phones and for the desktop rail", () => {
  render(<DiscoveryShell sheetKey="floating-phone" resultsLabel="Nearby results" header={<header>Navigation</header>} map={<button>Map marker</button>} results={<p>Listing cards</p>} detail={<p>Details</p>} />);
  expect(document.body.dataset.feedImmersive).toBeUndefined();
  cleanup();
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("min-width"), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  render(<DiscoveryShell sheetKey="rail-desktop" resultsLabel="Nearby results" detailPlacement="rail" header={<header>Navigation</header>} map={<button>Map marker</button>} results={<p>Listing cards</p>} detail={<p>Feed</p>} />);
  expect(document.body.dataset.feedImmersive).toBeUndefined();
});

it("steps the phone feed aside for the map view, keeping it mounted, and draws the overlay over the map", () => {
  const view = (mobileView: "detail" | "map") => <DiscoveryShell sheetKey="rail-phone" resultsLabel="Nearby results" detailLabel="Listing feed" detailPlacement="rail"
    header={<header>Navigation</header>} map={<button>Map marker</button>} results={<p>Listing cards</p>} detail={<p>Feed</p>}
    mobileView={mobileView} mobileMapOverlay={<p>Card row</p>} />;
  const { rerender } = render(view("detail"));
  expect(screen.queryByText("Card row")).not.toBeInTheDocument();
  const feed = screen.getByText("Feed");
  rerender(view("map"));
  expect(screen.getByText("Card row")).toBeInTheDocument();
  // Hidden, not unmounted: the same node comes back on the same card.
  expect(screen.queryByRole("complementary", { name: "Listing feed" })).not.toBeInTheDocument();
  expect(feed).toBeInTheDocument();
  expect(document.querySelector('[data-slot="discovery-feed-panel"]')).not.toBeNull();
  rerender(view("detail"));
  expect(screen.getByText("Feed")).toBe(feed);
  expect(screen.getByRole("complementary", { name: "Listing feed" })).toBeVisible();
  expect(screen.queryByText("Card row")).not.toBeInTheDocument();
});
