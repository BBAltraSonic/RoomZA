// @vitest-environment jsdom

/**
 * Discovery_Page_Experience — filter ↔ URL synchronization + viewport re-query.
 *
 * Verifies the filter/URL wiring in `discovery-page.tsx` around
 * `handleFilterChange`, the filter-initialized `FilterState`, and the
 * Viewport_Query effect (which depends on `searchParams`):
 *  - Req 6.1: changing Active_Filters updates the URL query string
 *    (`minPrice`, `maxPrice`, `beds`, `baths`, `type`, `q`) within 500 ms.
 *  - Req 6.2: removing a filter value deletes its URL parameter.
 *  - Req 6.3: loading with filter params present initializes Active_Filters.
 *  - Req 1.4: an Active_Filters change re-issues the Viewport_Query for the
 *    current bounds using the updated filters.
 *  - Req 1.5: the Viewport_Query includes the active `q`, `minPrice`,
 *    `maxPrice`, `beds`, `baths`, and `type` values from the URL.
 *  - Req 13.5: the Active_Filters + search query are reproducible from the URL
 *    so the same URL yields the same filtered view.
 *
 * These are example-based component tests (not property tests). Mocks mirror the
 * sibling discovery-page.*.test.tsx files so the file is self-contained.
 */

import { clearFeedCache } from "@/features/discovery/feed-cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { FilterState } from "./filter-bar";
import type { QuickFilterKey } from "./lib/types";

// --- Module mocks --------------------------------------------------------

// next/navigation: stable pathname + a per-test reassignable search params +
// a router whose `replace` records the URL it was asked to navigate to. Tests
// can opt in to making `replace` update `searchParamsMock` (simulating the URL
// actually changing) to exercise the re-query path (Req 1.4).
const routerMock = {
  replace: vi.fn(),
  push: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};
// Records in-place URL updates (see ./discovery-url); tests can make it commit to searchParamsMock.
const replaceUrlMock = vi.fn();
// These tests are about the request for the area on screen; widening an empty area is covered in widen-search.test.ts.
vi.mock("@/features/map-discovery/lib/widen-search", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/map-discovery/lib/widen-search")>();
  return { ...actual, searchWidening: async <T,>(bounds: Parameters<typeof actual.searchWidening>[0], load: (area: typeof bounds) => Promise<readonly T[]>) => ({ items: await load(bounds), widened: null }) };
});

vi.mock("./discovery-url", () => ({ replaceDiscoveryUrl: (url: string) => replaceUrlMock(url) }));
let searchParamsMock = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParamsMock,
  usePathname: () => "/",
  useRouter: () => routerMock,
}));

// The map is dynamically imported (ssr:false) and pulls in MapLibre,
// which is irrelevant to filter/URL behavior. Replace it with a light stub that
// exposes a button to drive `onBoundsChange` (the sole trigger of a
// Viewport_Query) with a deterministic bounds so the emitted bbox is stable.
let lastPassedListingIds: ReadonlySet<string> | undefined;
vi.mock("./map-view-loader", () => ({
  MapViewLoader: ({
    onBoundsChange,
    searchTarget,
    passedListingIds,
  }: {
    onBoundsChange?: (b: { west: number; south: number; east: number; north: number }) => void;
    searchTarget?: { center: { lat: number; lng: number } } | null;
    passedListingIds?: ReadonlySet<string>;
  }) => {
    lastPassedListingIds = passedListingIds;
    return (
    <div data-testid="map-stub" data-location-center={searchTarget ? `${searchTarget.center.lat},${searchTarget.center.lng}` : undefined}>
      <button
        type="button"
        onClick={() => onBoundsChange?.({ west: 18.4, south: -33.95, east: 18.5, north: -33.9 })}
      >
        set-bounds
      </button>
      <button type="button" onClick={() => onBoundsChange?.({ west: 27.9, south: -26.3, east: 28.2, north: -26.1 })}>set-wrong-area-bounds</button>
      <button type="button" onClick={() => onBoundsChange?.({ west: 18.4, south: -34, east: 18.6, north: -33.9 })}>set-place-bounds</button>
    </div>
    );
  },
}));

// Capture the props handed to the FilterBar (there are desktop + mobile
// instances; both receive the same `filters`/`onFilterChange`) and expose
// buttons that drive `onFilterChange` with deterministic filter states so the
// URL sync can be asserted without wrestling the real dropdown UI.
let lastFilterBarFilters: FilterState | null = null;
vi.mock("./filter-bar", () => ({
  FilterBar: ({
    filters,
    onFilterChange,
  }: {
    filters: FilterState;
    onFilterChange: (filters: FilterState) => void;
  }) => {
    lastFilterBarFilters = filters;
    return (
      <div data-testid="filter-bar-stub">
        <button
          type="button"
          onClick={() =>
            onFilterChange({
              price: { min: 5000, max: 15000 },
              beds: 2,
              baths: 1,
              propertyTypes: ["apartment", "house"],
            })
          }
        >
          apply-all-filters
        </button>
        <button type="button" onClick={() => onFilterChange({ beds: 2 })}>
          apply-beds-only
        </button>
      </div>
    );
  },
}));

// The premium card transitively imports next/image + chat widgets; stub it.
vi.mock("@/components/premium/property-card", () => ({
  PropertyCard: ({ property }: { property?: { title?: string } }) => (
    <div data-testid="property-card">{property?.title}</div>
  ),
  SaveIconButton: () => <span data-testid="save-icon" />,
}));

// The detail panel transitively imports server actions, chat, and next/image.
vi.mock("./listing-detail-panel", () => ({
  ListingDetailPanel: ({ listing }: { listing?: { title?: string } }) => (
    <div data-testid="detail-panel">{listing?.title}</div>
  ),
}));

vi.mock("next/image", () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { alt?: string }) => <img alt={props.alt ?? ""} />,
}));

vi.mock("./location-selector", () => ({
  LocationSelector: ({ onSelect }: { onSelect: (location: {
    id: string;
    label: string;
    fullAddress: string;
    center: { lat: number; lng: number };
    bounds: { west: number; south: number; east: number; north: number };
  }) => void }) => (
    <button type="button" onClick={() => onSelect({
      id: "7a4f8a21-694b-43de-8e72-efc81947b4b5",
      label: "Rondebosch",
      fullAddress: "Rondebosch, Cape Town, South Africa",
      center: { lat: -33.96, lng: 18.47 },
      bounds: { west: 18.46, south: -33.97, east: 18.49, north: -33.95 },
    })}>choose-rondebosch</button>
  ),
}));

// Favorites are orthogonal to filter/URL behavior; stub them so they never touch storage.
vi.mock("./hooks/use-favorites", () => ({
  useFavorites: () => ({
    favorites: new Set<string>(),
    isFavorite: () => false,
    toggleFavorite: () => {},
    isLoading: false,
    error: null,
    authenticated: false,
  }),
}));

let lastQuickFilter: QuickFilterKey | null = null;
vi.mock("./desktop-filter-row", () => ({
  // The swipe feed opens on first render when it is on, and names the quick filter in its top row.
  homesShownAnnouncement: (count: number) => `${count} homes shown.`,
  propertyQuickFilterLabel: (filter: QuickFilterKey) => filter,
  PropertyQuickFilters: ({ activeQuickFilter, onQuickFilterChange }: { activeQuickFilter: QuickFilterKey; onQuickFilterChange: (filter: QuickFilterKey) => void }) => { lastQuickFilter = activeQuickFilter; return <div><button onClick={() => onQuickFilterChange("furnished")}>quick-furnished</button><button onClick={() => onQuickFilterChange("all")}>quick-all</button></div>; },
}));
vi.mock("./mobile/explore-sections", () => ({
  DiscoveryExploreSections: ({
    activeQuickFilter,
    onQuickFilterChange,
  }: {
    activeQuickFilter: QuickFilterKey;
    onQuickFilterChange: (filter: QuickFilterKey) => void;
  }) => {
    lastQuickFilter = activeQuickFilter;
    return (
      <div data-active-quick-filter={activeQuickFilter}>
        <button type="button" onClick={() => onQuickFilterChange("furnished")}>quick-furnished</button>
        <button type="button" onClick={() => onQuickFilterChange("all")}>quick-all</button>
      </div>
    );
  },
}));

import { GUEST_SAVES_KEY } from "@/features/swipe-feed/guest-saves";
import { SESSION_PASSES_KEY } from "@/features/swipe-feed/session-passes";

import { DiscoveryPage } from "./discovery-page";

// --- fetch harness -------------------------------------------------------

/** Records every fetch URL so Viewport_Query params can be asserted. */
let fetchUrls: string[] = [];

function viewportUrls() {
  return fetchUrls.filter((url) => url.startsWith("/api/listings?"));
}

/** Parse the query string of the most recent Viewport_Query fetch. */
function lastViewportParams() {
  const urls = viewportUrls();
  const url = urls[urls.length - 1]!;
  return new URLSearchParams(url.slice(url.indexOf("?") + 1));
}

/** Parse the URL string handed to the most recent in-place URL update. */
function lastReplaceParams() {
  const calls = replaceUrlMock.mock.calls;
  const arg = calls[calls.length - 1]![0] as string;
  return new URLSearchParams(arg.slice(arg.indexOf("?") + 1));
}

beforeEach(() => {
  clearFeedCache();
  searchParamsMock = new URLSearchParams();
  replaceUrlMock.mockReset();
  routerMock.push.mockClear();
  routerMock.prefetch.mockClear();
  fetchUrls = [];
  lastFilterBarFilters = null;
  lastQuickFilter = null;

  // Real timers: no Viewport_Query fires until bounds are set, the geolocation
  // timer never arms (jsdom has no navigator.geolocation), and viewport fetches
  // resolve immediately (clearing their 2000ms timeout in `.finally`). Real
  // timers let `waitFor` flush the real promise microtasks.
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      fetchUrls.push(url);
      if (url.startsWith("/api/discovery/places")) return Promise.resolve({ ok: true, json: async () => ({ data: { places: [] } }) } as unknown as Response);
      if (url.startsWith("/api/places/")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: { place: {
            id: url.split("/").at(-1), fullAddress: "Rondebosch, Cape Town, South Africa",
            label: "Rondebosch", center: { lat: -33.96, lng: 18.47 },
            bounds: { west: 18.46, south: -33.97, east: 18.49, north: -33.95 },
          } } }),
        } as unknown as Response);
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ ok: true, data: { listings: [] } }),
      } as unknown as Response);
    }),
  );

  // jsdom doesn't implement these; discovery children call them defensively.
  Element.prototype.scrollIntoView = vi.fn();
  if (!window.matchMedia) {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("min-width: 1024px"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// --- helpers -------------------------------------------------------------

function renderPage() {
  const view = render(<DiscoveryPage mapApiKey="test-key" />);
  fireEvent.click(screen.getByRole("button", { name: /^Filters/ }));
  return view;
}

/** Fire the map bounds callback (the only trigger of a Viewport_Query). */
async function issueQuery() {
  await act(async () => {
    fireEvent.click(screen.getAllByText("set-bounds")[0]!);
  });
}

// --- tests ---------------------------------------------------------------

describe("DiscoveryPage updates its URL without a server round trip", () => {
  // router.replace re-fetches the route from the server before the URL, and so
  // the UI, changes. On a phone that left Buy and Filters looking dead for seconds.
  it("should_switch_to_buy_in_place_when_buy_is_tapped", () => {
    renderPage();

    fireEvent.click(screen.getAllByRole("group", { name: "Listing market" })[0]!.querySelectorAll("button")[1]!);

    expect(lastReplaceParams().get("mode")).toBe("buy");
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("should_apply_filters_in_place_when_a_filter_changes", () => {
    renderPage();

    fireEvent.click(screen.getAllByText("apply-beds-only")[0]!);

    expect(lastReplaceParams().get("beds")).toBe("2");
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("should_apply_quick_filters_in_place_when_one_is_chosen", () => {
    renderPage();

    fireEvent.click(screen.getAllByText("quick-furnished")[0]!);

    expect(lastReplaceParams().get("quick")).toBe("furnished");
    expect(routerMock.replace).not.toHaveBeenCalled();
  });
});

describe("DiscoveryPage filter ↔ URL initialization (Req 6.3)", () => {
  it("uses the nationwide catalogue for aliases without a map key and keeps the stable area ID and buy filters", async () => {
    searchParamsMock = new URLSearchParams("mode=buy&minPrice=500000&type=house&q=Cape+Town");
    const location = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", providerId: "geonames:964420", label: "Gqeberha", secondaryLabel: "Nelson Mandela Bay, Eastern Cape, South Africa", fullAddress: "Gqeberha, Eastern Cape, South Africa", center: { lat: -33.96, lng: 25.6 }, bounds: { west: 25.55, south: -34.01, east: 25.65, north: -33.91 }, extentKind: "viewport" };
    let releaseOld!: (response: Response) => void;
    const oldRequest = new Promise<Response>(resolve => { releaseOld = resolve; });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      fetchUrls.push(url);
      if (new URL(url, "https://pinpoint.test").searchParams.get("q")?.toLowerCase() === "cape town") return oldRequest;
      if (url.startsWith("/api/discovery/places")) return { ok: true, json: async () => ({ data: { places: [location] } }) };
      return { ok: true, json: async () => ({ data: { listings: [] } }) };
    }));
    render(<DiscoveryPage />);
    const input = screen.getAllByRole("combobox", { name: "Search listings" })[0]!;
    fireEvent.change(input, { target: { value: "Port Elizabeth" } });
    await screen.findByRole("option", { name: /^Gqeberha(?! and areas around)/ });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    const selected = new URL(routerMock.push.mock.calls.at(-1)![0], "https://pinpoint.test").searchParams;
    expect(selected.get("areaId")).toBe(location.id);
    expect(selected.get("mode")).toBe("buy");
    expect(selected.get("minPrice")).toBe("500000");
    expect(selected.get("type")).toBe("house");
    expect(selected.has("q")).toBe(false);
    expect(screen.getByTestId("map-stub")).toHaveAttribute("data-location-center", "-33.96,25.6");
    await act(async () => {
      releaseOld(new Response(JSON.stringify({ data: { places: [{ ...location, label: "Cape Town", center: { lat: -33.92, lng: 18.42 }, bounds: { west: 18.37, south: -33.97, east: 18.47, north: -33.87 } }] } })));
      await oldRequest;
    });
    expect(screen.getByTestId("map-stub")).toHaveAttribute("data-location-center", "-33.96,25.6");
    expect(fetchUrls).toContain("/api/discovery/places?q=Port+Elizabeth");
    expect(fetchUrls.every(url => url.startsWith("/api/"))).toBe(true);
  });
  it("initializes Active_Filters from filter params present in the URL", async () => {
    searchParamsMock = new URLSearchParams(
      "minPrice=5000&maxPrice=15000&beds=2&baths=1&type=apartment,house&q=sea+point",
    );

    renderPage();

    await waitFor(() => {
      expect(lastFilterBarFilters).not.toBeNull();
    });

    expect(lastFilterBarFilters).toEqual({
      price: { min: 5000, max: 15000 },
      beds: 2,
      baths: 1,
      propertyTypes: ["apartment", "house"],
    });
  });

  it("ignores retired Instant Connect filters in an old link", async () => {
    searchParamsMock = new URLSearchParams(
      "availableNow=1&liveTours=1&instantViewings=1&repliesUnder5=1",
    );

    renderPage();

    await waitFor(() => expect(lastFilterBarFilters).toBeDefined());
    for (const key of ["availableNow", "liveTours", "instantViewings", "repliesUnder5"]) {
      expect(lastFilterBarFilters).not.toHaveProperty(key);
    }
  });
});

describe("DiscoveryPage Viewport_Query filter params (Req 1.5, 13.5)", () => {
  it("includes the active q + filter params from the URL in the Viewport_Query", async () => {
    searchParamsMock = new URLSearchParams(
      "minPrice=5000&maxPrice=15000&beds=2&baths=1&type=apartment,house&q=sea+point",
    );

    renderPage();
    await issueQuery();

    await waitFor(() => {
      expect(viewportUrls().length).toBeGreaterThan(0);
    });

    const params = lastViewportParams();
    // The bounds stub emits west,south,east,north each to 6 decimals.
    expect(params.get("bbox")).toBe("18.400000,-33.950000,18.500000,-33.900000");
    expect(params.get("minPrice")).toBe("5000");
    expect(params.get("maxPrice")).toBe("15000");
    expect(params.get("beds")).toBe("2");
    expect(params.get("baths")).toBe("1");
    expect(params.get("type")).toBe("apartment,house");
    expect(params.get("q")).toBe("sea point");
  });

  it("reproduces the same filtered view for the same URL (Req 13.5)", async () => {
    const url = "minPrice=8000&beds=3&type=studio&q=gardens";

    searchParamsMock = new URLSearchParams(url);
    renderPage();
    await issueQuery();
    await waitFor(() => expect(viewportUrls().length).toBeGreaterThan(0));
    const first = viewportUrls()[viewportUrls().length - 1];

    // Tear down and remount from the identical URL.
    cleanup();
    fetchUrls = [];
    searchParamsMock = new URLSearchParams(url);
    renderPage();
    await issueQuery();
    await waitFor(() => expect(viewportUrls().length).toBeGreaterThan(0));
    const second = viewportUrls()[viewportUrls().length - 1];

    expect(second).toBe(first);
  });
});

describe("DiscoveryPage filter → URL synchronization (Req 6.1, 6.2)", () => {
  it("writes the changed filters to the URL query string within 500 ms", async () => {
    renderPage();

    // Changing Active_Filters synchronously replaces the URL (no debounce),
    // which is well within the 500 ms budget.
    await act(async () => {
      fireEvent.click(screen.getAllByText("apply-all-filters")[0]!);
    });

    expect(replaceUrlMock).toHaveBeenCalledTimes(1);
    const params = lastReplaceParams();
    expect(params.get("minPrice")).toBe("5000");
    expect(params.get("maxPrice")).toBe("15000");
    expect(params.get("beds")).toBe("2");
    expect(params.get("baths")).toBe("1");
    expect(params.get("type")).toBe("apartment,house");
  });

  it("deletes a filter's parameter from the URL when its value is removed", async () => {
    searchParamsMock = new URLSearchParams("minPrice=5000&maxPrice=15000&beds=2&baths=1");

    renderPage();

    // Apply a filter set that keeps only `beds`, dropping price + baths.
    await act(async () => {
      fireEvent.click(screen.getAllByText("apply-beds-only")[0]!);
    });

    const params = lastReplaceParams();
    expect(params.get("beds")).toBe("2");
    expect(params.get("minPrice")).toBeNull();
    expect(params.get("maxPrice")).toBeNull();
    expect(params.get("baths")).toBeNull();
  });
});

describe("Discovery empty-state recovery", () => {
  it("clears search and filters once while retaining the selected place, market and sort", async () => {
    searchParamsMock = new URLSearchParams("view=feed&mode=buy&area=Rondebosch&areaId=7a4f8a21-694b-43de-8e72-efc81947b4b5&q=missing&beds=2&sort=Closest&foo=keep");
    renderPage();
    await act(async () => { fireEvent.click(screen.getByText("set-place-bounds")); });
    const clear = (await screen.findAllByRole("button", { name: /^Clear (search and )?filters$/ }))[0]!;
    replaceUrlMock.mockClear();
    fireEvent.click(clear);
    expect(replaceUrlMock).toHaveBeenCalledTimes(1);
    const params = lastReplaceParams();
    expect(params.get("q")).toBeNull();
    expect(params.get("beds")).toBeNull();
    expect(params.get("areaId")).toBe("7a4f8a21-694b-43de-8e72-efc81947b4b5");
    expect(params.get("mode")).toBe("buy");
    expect(params.get("sort")).toBe("Closest");
    // The old map/feed switch is dropped; other unknown params are kept.
    expect(params.has("view")).toBe(false);
    expect(params.get("foo")).toBe("keep");
  });
});

describe("DiscoveryPage committed search request management", () => {
  it("does not request listings while typing and re-queries only after explicit Search", async () => {
    replaceUrlMock.mockImplementation((url: string) => {
      searchParamsMock = new URLSearchParams(url.slice(url.indexOf("?") + 1));
    });
    const view = renderPage();
    await issueQuery();
    await waitFor(() => expect(viewportUrls()).toHaveLength(1));

    const input = screen.getByRole("combobox", { name: "Search listings" });
    fireEvent.change(input, { target: { value: "B" } });
    fireEvent.change(input, { target: { value: "Br" } });
    fireEvent.change(input, { target: { value: "Braam" } });

    expect(viewportUrls()).toHaveLength(1);
    expect(replaceUrlMock).not.toHaveBeenCalled();

    fireEvent.submit(input.closest("form")!);
    view.rerender(<DiscoveryPage mapApiKey="test-key" />);

    await waitFor(() => expect(viewportUrls()).toHaveLength(2));
    expect(lastViewportParams().get("q")).toBe("Braam");
  });

  it("preserves the committed q when filters change while a different draft is being typed", () => {
    searchParamsMock = new URLSearchParams("q=Sea+Point&placeId=sea-point-place&foo=keep");
    renderPage();

    fireEvent.change(screen.getByRole("combobox", { name: "Search listings" }), {
      target: { value: "Uncommitted draft" },
    });
    fireEvent.click(screen.getAllByText("apply-beds-only")[0]!);

    const params = lastReplaceParams();
    expect(params.get("q")).toBe("Sea Point");
    expect(params.get("placeId")).toBeNull();
    expect(params.get("foo")).toBe("keep");
    expect(params.get("beds")).toBe("2");
  });
});

describe("DiscoveryPage shared location selection", () => {
  it("keeps the selected place in the URL without replacing Property filters", () => {
    searchParamsMock = new URLSearchParams("mode=buy&beds=2&q=apartment");
    const view = renderPage();

    fireEvent.click(screen.getAllByText("choose-rondebosch")[0]!);
    const selectedUrl = routerMock.push.mock.lastCall?.[0] as string;
    const selectedParams = new URLSearchParams(selectedUrl.split("?")[1]);
    expect(selectedParams.get("area")).toBe("Rondebosch, Cape Town, South Africa");
    expect(selectedParams.get("areaId")).toBe("7a4f8a21-694b-43de-8e72-efc81947b4b5");
    expect(selectedParams.get("mode")).toBe("buy");
    expect(selectedParams.get("beds")).toBe("2");
    expect(selectedParams.get("q")).toBe("apartment");

    searchParamsMock = selectedParams;
    view.rerender(<DiscoveryPage mapApiKey="test-key" />);
    fireEvent.click(screen.getAllByText("apply-beds-only")[0]!);
    expect(lastReplaceParams().get("areaId")).toBe("7a4f8a21-694b-43de-8e72-efc81947b4b5");
    expect(lastReplaceParams().get("area")).toBe("Rondebosch, Cape Town, South Africa");
  });
});

describe("DiscoveryPage legacy Feed URLs", () => {
  it("renders the map and an honest empty state for a legacy Feed URL", async () => {
    searchParamsMock = new URLSearchParams("view=feed&area=Rondebosch&areaId=7a4f8a21-694b-43de-8e72-efc81947b4b5");
    renderPage();
    await act(async () => { fireEvent.click(screen.getByText("set-place-bounds")); });
    await waitFor(() => expect(screen.getAllByText(/No homes in Rondebosch yet/).length).toBeGreaterThan(0));
    expect(screen.getByTestId("map-stub")).toBeInTheDocument();
    expect(lastViewportParams().get("bbox")).not.toBeNull();
  });

  it("upgrades an old geocoder-ID Feed link before querying listings", async () => {
    const stableId = "7a4f8a21-694b-43de-8e72-efc81947b4b5";
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      if (url.startsWith("/api/places?")) return Promise.resolve({ ok: true, json: async () => ({ data: { places: [{
        id: stableId, providerId: "neighbourhood.rondebosch", label: "Rondebosch",
        fullAddress: "Rondebosch, Cape Town, South Africa", center: { lat: -33.96, lng: 18.47 },
        bounds: { west: 18.46, south: -33.97, east: 18.49, north: -33.95 },
      }] } }) });
      return Promise.resolve({ ok: true, json: async () => ({ ok: true, data: { listings: [] } }) });
    }));
    searchParamsMock = new URLSearchParams("view=feed&area=Rondebosch&areaId=neighbourhood.rondebosch&mode=buy&beds=2&listingId=home-1");
    renderPage();
    await waitFor(() => expect(replaceUrlMock).toHaveBeenCalled());
    expect(fetchUrls.find((url) => url.startsWith("/api/places?"))).toContain("providerId=neighbourhood.rondebosch");
    expect(viewportUrls()).toHaveLength(0);
    const upgraded = lastReplaceParams();
    expect(upgraded.get("areaId")).toBe(stableId);
    expect(upgraded.get("mode")).toBe("buy");
    expect(upgraded.get("beds")).toBe("2");
    expect(upgraded.get("listingId")).toBe("home-1");
  });

  it.each(["feed", "map"])("shows an actionable location error in %s when an old geocoder ID cannot be matched", async (view) => {
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      return Promise.resolve({ ok: true, json: async () => ({ data: { places: [] } }) });
    }));
    searchParamsMock = new URLSearchParams(`view=${view}&area=Rondebosch&areaId=neighbourhood.missing`);
    renderPage();
    await waitFor(() => expect(screen.getAllByText(/This place could not be loaded/).length).toBeGreaterThan(0));
    expect(viewportUrls()).toHaveLength(0);
    // The only rewrite drops the meaningless view switch; the unmatched place is left as it was.
    expect(replaceUrlMock).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(lastReplaceParams())).toEqual({ area: "Rondebosch", areaId: "neighbourhood.missing" });
  });

  it("drops the old map/feed switch from the address and keeps everything else", () => {
    searchParamsMock = new URLSearchParams("view=map&mode=buy&beds=2&foo=keep");
    renderPage();
    expect(replaceUrlMock).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(lastReplaceParams())).toEqual({ mode: "buy", beds: "2", foo: "keep" });
  });

  it("ignores a late legacy-place resolution after the visitor changes place", async () => {
    let resolveFirst!: (value: unknown) => void;
    const firstResponse = new Promise<unknown>((resolve) => { resolveFirst = resolve; });
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      if (url.includes("providerId=neighbourhood.first")) return firstResponse;
      return Promise.resolve({ ok: true, json: async () => ({ data: { places: [{
        id: "93389b8d-ac51-4ac9-aa50-ed3129cc69c6", providerId: "neighbourhood.second",
        label: "Second", fullAddress: "Second, South Africa", center: { lat: -33.9, lng: 18.5 },
        bounds: { west: 18.4, south: -34, east: 18.6, north: -33.8 },
      }] } }) });
    }));
    searchParamsMock = new URLSearchParams("area=First&areaId=neighbourhood.first");
    const view = renderPage();
    searchParamsMock = new URLSearchParams("area=Second&areaId=neighbourhood.second");
    view.rerender(<DiscoveryPage mapApiKey="test-key" />);
    await waitFor(() => expect(replaceUrlMock).toHaveBeenCalledTimes(1));
    await act(async () => {
      resolveFirst({ ok: true, json: async () => ({ data: { places: [{
        id: "7a4f8a21-694b-43de-8e72-efc81947b4b5", providerId: "neighbourhood.first",
        label: "First", fullAddress: "First, South Africa", center: { lat: -33.9, lng: 18.5 },
        bounds: { west: 18.4, south: -34, east: 18.6, north: -33.8 },
      }] } }) });
    });
    expect(replaceUrlMock).toHaveBeenCalledTimes(1);
    expect(lastReplaceParams().get("areaId")).toBe("93389b8d-ac51-4ac9-aa50-ed3129cc69c6");
  });

  it("keeps selected place, Property mode, filters and listing context in the map category link", () => {
    searchParamsMock = new URLSearchParams("view=feed&area=Rondebosch&areaId=7a4f8a21-694b-43de-8e72-efc81947b4b5&mode=buy&beds=2&listingId=home-1");
    renderPage();
    expect(screen.queryByRole("button", { name: "Feed" })).not.toBeInTheDocument();
    expect(screen.getByTestId("map-stub")).toBeInTheDocument();
    const property = screen.getByRole("link", { name: /^Property/ });
    const params = new URL(property.getAttribute("href")!, "http://localhost").searchParams;
    expect(params.get("areaId")).toBe("7a4f8a21-694b-43de-8e72-efc81947b4b5");
    expect(params.get("mode")).toBe("buy");
    expect(params.get("beds")).toBe("2");
    expect(params.get("listingId")).toBe("home-1");
  });

  it("uses map bounds for legacy Feed URLs and keeps buy filters", async () => {
    searchParamsMock = new URLSearchParams("view=feed&area=Rondebosch%2C+Cape+Town%2C+South+Africa&areaId=7a4f8a21-694b-43de-8e72-efc81947b4b5&mode=buy&beds=2");
    renderPage();
    expect(viewportUrls()).toHaveLength(0);
    await act(async () => { fireEvent.click(screen.getByText("set-place-bounds")); });
    await waitFor(() => expect(viewportUrls()).toHaveLength(1));
    expect(screen.getByTestId("map-stub")).toBeInTheDocument();
    const params = lastViewportParams();
    expect(params.get("bbox")).not.toBeNull();
    expect(params.get("mode")).toBe("buy");
    expect(params.get("beds")).toBe("2");
  });

  it("waits for the stored place and its camera before requesting map results", async () => {
    const id = "7a4f8a21-694b-43de-8e72-efc81947b4b5";
    let resolvePlace!: (value: unknown) => void;
    const pendingPlace = new Promise(resolve => { resolvePlace = resolve; });
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      return Promise.resolve({ ok: true, json: () => url.startsWith("/api/places/") ? pendingPlace : Promise.resolve({ ok: true, data: { listings: [] } }) });
    }));
    searchParamsMock = new URLSearchParams(`view=map&area=Rondebosch&areaId=${id}`);
    renderPage();
    await act(async () => { fireEvent.click(screen.getByText("set-wrong-area-bounds")); });
    expect(viewportUrls()).toHaveLength(0);
    await act(async () => { resolvePlace({ data: { place: { id, label: "Rondebosch", fullAddress: "Rondebosch", center: { lat: -33.96, lng: 18.47 }, bounds: { west: 18.4, south: -34, east: 18.6, north: -33.9 } } } }); });
    expect(viewportUrls()).toHaveLength(0);
    await act(async () => { fireEvent.click(screen.getByText("set-place-bounds")); });
    await waitFor(() => expect(viewportUrls()).toHaveLength(1));
    expect(lastViewportParams().get("bbox")).toContain("18.400000");
  });

  it("ignores a late response from the previous place", async () => {
    const firstId = "7a4f8a21-694b-43de-8e72-efc81947b4b5";
    const secondId = "93389b8d-ac51-4ac9-aa50-ed3129cc69c6";
    let resolveFirst!: (value: unknown) => void;
    const firstPayload = new Promise<unknown>((resolve) => { resolveFirst = resolve; });
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      if (url.startsWith("/api/places/")) return Promise.resolve({ ok: true, json: async () => ({ data: { place: {
        id: url.split("/").at(-1), fullAddress: url.includes(secondId) ? "Observatory" : "Rondebosch",
        label: url.includes(secondId) ? "Observatory" : "Rondebosch", center: { lat: -33.96, lng: 18.47 },
        bounds: { west: 18.46, south: -33.97, east: 18.49, north: -33.95 },
      } } }) });
      const secondRequest = viewportUrls().length > 1;
      const listing = { id: secondRequest ? "new-home" : "old-home", title: secondRequest ? "New home" : "Old home", area: "Cape Town", price: 9000, latitude: -33.96, longitude: 18.47, bedrooms: 1, bathrooms: 1, imageUrls: [], availabilityDate: null, created_at: null };
      return Promise.resolve({ ok: true, json: () => secondRequest ? Promise.resolve({ ok: true, data: { listings: [listing] } }) : firstPayload });
    }));
    searchParamsMock = new URLSearchParams(`view=feed&area=Rondebosch&areaId=${firstId}`);
    const view = renderPage();
    await act(async () => { fireEvent.click(screen.getByText("set-place-bounds")); });
    await waitFor(() => expect(viewportUrls()).toHaveLength(1));
    searchParamsMock = new URLSearchParams(`view=feed&area=Observatory&areaId=${secondId}`);
    view.rerender(<DiscoveryPage mapApiKey="test-key" />);
    await waitFor(() => expect(screen.getAllByText("New home").length).toBeGreaterThan(0));
    await act(async () => {
      resolveFirst({ ok: true, data: { listings: [{ id: "old-home", title: "Old home", area: "Cape Town", price: 9000, latitude: -33.96, longitude: 18.47, bedrooms: 1, bathrooms: 1, imageUrls: [], availabilityDate: null, created_at: null }] } });
    });
    expect(screen.getAllByText("New home").length).toBeGreaterThan(0);
    expect(screen.queryByText("Old home")).not.toBeInTheDocument();
  });
});

describe("DiscoveryPage Quick Filter URL synchronization", () => {
  it("persists a non-default Quick Filter alongside advanced filters", async () => {
    searchParamsMock = new URLSearchParams("beds=2");
    renderPage();

    await act(async () => {
      fireEvent.click(screen.getAllByText("quick-furnished")[0]!);
    });

    const params = lastReplaceParams();
    expect(params.get("quick")).toBe("furnished");
    expect(params.get("beds")).toBe("2");
  });

  it("resolves an invalid value to All and clears Quick plus advanced filters", async () => {
    searchParamsMock = new URLSearchParams("quick=not-a-filter&beds=2&minPrice=5000&q=sea+point");
    renderPage();

    await waitFor(() => expect(lastQuickFilter).toBe("all"));
    await act(async () => {
      fireEvent.click(screen.getAllByText("quick-all")[0]!);
    });

    const params = lastReplaceParams();
    expect(params.get("quick")).toBeNull();
    expect(params.get("beds")).toBeNull();
    expect(params.get("minPrice")).toBeNull();
    expect(params.get("q")).toBe("sea point");
  });

  it("persists all Phase 2 live-map filters in the viewport query", async () => {
    searchParamsMock = new URLSearchParams(
      "availableNow=1&liveTours=1&instantViewings=1&repliesUnder5=1",
    );

    renderPage();
    await issueQuery();
    await waitFor(() => expect(viewportUrls().length).toBeGreaterThan(0));

    const params = lastViewportParams();
    expect(params.get("availableNow")).toBe("1");
    expect(params.get("liveTours")).toBe("1");
    expect(params.get("instantViewings")).toBe("1");
    expect(params.get("repliesUnder5")).toBe("1");
  });
});

describe("DiscoveryPage filter change re-issues the Viewport_Query (Req 1.4)", () => {
  it("re-requests listings for the current bounds using the updated filters", async () => {
    // Make the URL update commit the new URL to searchParamsMock so the
    // Viewport_Query effect (which depends on searchParams) re-runs, mirroring
    // Next.js updating useSearchParams after a navigation.
    replaceUrlMock.mockImplementation((url: string) => {
      searchParamsMock = new URLSearchParams(url.slice(url.indexOf("?") + 1));
    });

    renderPage();

    // First query for the current bounds carries no filters.
    await issueQuery();
    await waitFor(() => expect(viewportUrls().length).toBe(1));
    expect(lastViewportParams().get("minPrice")).toBeNull();

    // Changing the filters updates the URL and re-issues the query for the same
    // bounds with the new filter params.
    await act(async () => {
      fireEvent.click(screen.getAllByText("apply-all-filters")[0]!);
    });

    await waitFor(() => {
      expect(viewportUrls().length).toBe(2);
    });

    const params = lastViewportParams();
    expect(params.get("bbox")).toBe("18.400000,-33.950000,18.500000,-33.900000");
    expect(params.get("minPrice")).toBe("5000");
    expect(params.get("maxPrice")).toBe("15000");
    expect(params.get("beds")).toBe("2");
    expect(params.get("baths")).toBe("1");
    expect(params.get("type")).toBe("apartment,house");
  });
});

describe("DiscoveryPage shows what the swipe feed marked", () => {
  const home = (id: string, title: string) => ({ id, title, area: "Cape Town", price: 9000, latitude: -33.92, longitude: 18.45, bedrooms: 1, bathrooms: 1, imageUrls: [], availabilityDate: null, created_at: null });

  afterEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    lastPassedListingIds = undefined;
  });

  it("should_hand_the_map_the_listings_passed_this_session_when_the_feed_is_on", () => {
    window.sessionStorage.setItem(SESSION_PASSES_KEY, JSON.stringify(["home-1"]));
    render(<DiscoveryPage mapApiKey="test-key" swipeFeedMode="on" />);
    expect([...(lastPassedListingIds ?? [])]).toEqual(["home-1"]);
  });

  it("should_leave_the_pins_alone_when_the_feed_is_off", () => {
    window.sessionStorage.setItem(SESSION_PASSES_KEY, JSON.stringify(["home-1"]));
    render(<DiscoveryPage mapApiKey="test-key" />);
    expect(lastPassedListingIds).toBeUndefined();
  });

  it("should_list_guest_saves_under_the_favourites_chip_when_the_feed_is_on", async () => {
    window.localStorage.setItem(GUEST_SAVES_KEY, JSON.stringify([{ id: "home-2", listingType: "rent" }]));
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      return Promise.resolve({ ok: true, json: async () => ({ ok: true, data: { listings: [home("home-1", "Unsaved home"), home("home-2", "Saved home")] } }) });
    }));
    searchParamsMock = new URLSearchParams("quick=favourites");
    render(<DiscoveryPage mapApiKey="test-key" swipeFeedMode="on" />);
    await issueQuery();

    await waitFor(() => expect(screen.getAllByText("Saved home").length).toBeGreaterThan(0));
    expect(screen.queryByText("Unsaved home")).not.toBeInTheDocument();
  });

  it("should_dim_the_result_cards_of_listings_passed_this_session_when_the_feed_is_on", async () => {
    window.sessionStorage.setItem(SESSION_PASSES_KEY, JSON.stringify(["home-1"]));
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      return Promise.resolve({ ok: true, json: async () => ({ ok: true, data: { listings: [home("home-1", "Passed home"), home("home-2", "Kept home")] } }) });
    }));
    render(<DiscoveryPage mapApiKey="test-key" swipeFeedMode="on" />);
    await issueQuery();

    await waitFor(() => expect(screen.getAllByText("Kept home").length).toBeGreaterThan(0));
    const passedCards = screen.getAllByText("Passed home").map((node) => node.closest("[data-passed]"));
    expect(passedCards.every(Boolean)).toBe(true);
    expect(screen.getAllByText("Kept home").every((node) => !node.closest("[data-passed]"))).toBe(true);
  });

  it("should_leave_the_result_cards_alone_when_the_feed_is_off", async () => {
    window.sessionStorage.setItem(SESSION_PASSES_KEY, JSON.stringify(["home-1"]));
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      fetchUrls.push(url);
      return Promise.resolve({ ok: true, json: async () => ({ ok: true, data: { listings: [home("home-1", "Passed home")] } }) });
    }));
    render(<DiscoveryPage mapApiKey="test-key" />);
    await issueQuery();

    await waitFor(() => expect(screen.getAllByText("Passed home").length).toBeGreaterThan(0));
    expect(screen.getAllByText("Passed home").every((node) => !node.closest("[data-passed]"))).toBe(true);
  });
});
