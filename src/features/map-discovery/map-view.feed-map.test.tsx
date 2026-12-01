// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import { FEED_MAP_KEY_HIDDEN } from "@/features/swipe-feed/feed-map";
import { MAP_INTRO_PLAYED_KEY } from "./lib/map-intro";

const captured = vi.hoisted(() => {
  const bounds = { west: 18.4, south: -33.95, east: 18.5, north: -33.85 };
  const screenPoint = { x: 200, y: 400 };
  const mapApi = {
    getBounds: vi.fn(() => ({ getWest: () => bounds.west, getSouth: () => bounds.south, getEast: () => bounds.east, getNorth: () => bounds.north })),
    getCenter: vi.fn(() => ({ lng: 18.45, lat: -33.9 })),
    getZoom: vi.fn(() => 13),
    getMap: vi.fn(() => ({ setConfigProperty: vi.fn(), getContainer: () => ({ clientWidth: 400, clientHeight: 800 }) })),
    project: vi.fn(() => ({ ...screenPoint })),
    resize: vi.fn(),
    easeTo: vi.fn(),
    fitBounds: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    flyTo: vi.fn(),
    jumpTo: vi.fn(),
    isMoving: vi.fn(() => false),
    cameraForBounds: vi.fn(() => ({ center: { lng: 18.5, lat: -33.95 }, zoom: 12 })),
  };
  return { bounds, screenPoint, mapApi, mapProps: null as null | Record<string, unknown> };
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/maptiler", () => ({ getMapTilerStyleUrl: () => "https://api.maptiler.com/maps/base/style.json?key=test-token", reverseGeocode: vi.fn(async () => []), forwardGeocode: vi.fn(async () => []) }));
vi.mock("./hooks/use-favorites", () => ({ useFavorites: () => ({ isFavorite: () => false, toggleFavorite: vi.fn() }) }));
vi.mock("next/image", () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { alt?: string }) => <img alt={props.alt ?? ""} />,
}));
vi.mock("react-map-gl/maplibre", async () => {
  const React = await import("react");
  const MapLibreMap = React.forwardRef(function MockMapLibreMap(
    props: Record<string, unknown> & { children?: React.ReactNode },
    ref: React.ForwardedRef<typeof captured.mapApi>,
  ) {
    React.useImperativeHandle(ref, () => captured.mapApi);
    React.useEffect(() => {
      (props.onLoad as (() => void) | undefined)?.();
      // The mock models the SDK's one-time load event.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    captured.mapProps = props;
    return <div data-testid="maplibre-map">{props.children}</div>;
  });
  return {
    __esModule: true,
    default: MapLibreMap,
    Marker: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    Popup: ({ children }: { children?: React.ReactNode }) => <div data-testid="maplibre-popup">{children}</div>,
    Source: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    Layer: () => null,
  };
});

import { MapView, type MapViewProps } from "./map-view";

const listing = (id: string, lng = 18.45) => ({ id, title: `Home ${id}`, area: "Gardens", price: "R 5k", fullPrice: "R 5 000", coordinates: { lat: -33.9, lng } });
const listings = [listing("a"), listing("b", 18.46), listing("c", 18.47), listing("d", 18.48), listing("e", 18.49)];

function installBrowserStubs(desktop: boolean) {
  vi.stubGlobal("matchMedia", vi.fn().mockImplementation((query: string) => ({
    matches: desktop && query.includes("min-width"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
  vi.stubGlobal("requestAnimationFrame", vi.fn((callback: FrameRequestCallback) => { callback(0); return 1; }));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
}

const moveStart = (gesture: boolean) => (captured.mapProps?.onMoveStart as (event: { originalEvent?: Event }) => void)(gesture ? { originalEvent: new Event("mousedown") } : {});
const moveEnd = () => (captured.mapProps?.onMoveEnd as () => void)();

async function renderFeedMap(props: Partial<MapViewProps> = {}) {
  const onBoundsChange = vi.fn();
  const onAreaSearch = vi.fn();
  const base: MapViewProps = { mapApiKey: "test-token", listings, selectedListingId: "a", detailOpen: true, feedMap: true, upcomingListingIds: ["b", "c", "d", "e"], savedListingIds: new Set(["c"]), onBoundsChange, onAreaSearch, ...props };
  const view = render(<MapView {...base} />);
  await act(async () => {});
  act(() => { vi.runOnlyPendingTimers(); });
  onBoundsChange.mockClear();
  captured.mapApi.easeTo.mockClear();
  return { view, base, onBoundsChange, onAreaSearch, rerender: (next: Partial<MapViewProps>) => view.rerender(<MapView {...base} {...next} />) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  Object.assign(captured.screenPoint, { x: 200, y: 400 });
  captured.mapProps = null;
  for (const method of Object.values(captured.mapApi)) if ("mockClear" in method) method.mockClear();
  installBrowserStubs(true);
  sessionStorage.setItem(MAP_INTRO_PLAYED_KEY, "1");
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("MapView beside the feed: the camera", () => {
  it("should leave the map still when the next card's pin is already on screen", async () => {
    const { rerender, onBoundsChange } = await renderFeedMap();
    rerender({ selectedListingId: "b", upcomingListingIds: ["c", "d", "e"] });
    expect(captured.mapApi.easeTo).not.toHaveBeenCalled();
    expect(onBoundsChange).not.toHaveBeenCalled();
  });

  it("should pan an off-screen pin in without zooming, and not reload results for that move", async () => {
    const { rerender, onBoundsChange } = await renderFeedMap();
    Object.assign(captured.screenPoint, { x: 900, y: 400 });
    rerender({ selectedListingId: "b", upcomingListingIds: ["c", "d", "e"] });
    expect(captured.mapApi.easeTo).toHaveBeenCalledExactlyOnceWith({ center: [18.46, -33.9], duration: 450 });
    act(() => { moveStart(false); moveEnd(); vi.advanceTimersByTime(300); });
    expect(onBoundsChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Search this area" })).not.toBeInTheDocument();
  });

  it("should still fly to a pin someone clicks, without reloading results", async () => {
    const onSelectListing = vi.fn();
    const { rerender, onBoundsChange } = await renderFeedMap({ onSelectListing });
    fireEvent.click(screen.getByRole("button", { name: /^Home d - R 5k/ }));
    expect(onSelectListing).toHaveBeenCalledWith("d");
    rerender({ onSelectListing, selectedListingId: "d", upcomingListingIds: ["e"] });
    expect(captured.mapApi.easeTo).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ center: [18.48, -33.9], zoom: 13 }));
    act(() => { moveStart(false); moveEnd(); vi.advanceTimersByTime(300); });
    expect(onBoundsChange).not.toHaveBeenCalled();
  });

  it("should reload a dragged area on its own and start the feed again, with no button to press", async () => {
    const { onBoundsChange, onAreaSearch } = await renderFeedMap();
    captured.bounds.west = 18.2;
    act(() => { moveStart(true); moveEnd(); vi.advanceTimersByTime(300); });
    expect(onBoundsChange).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ west: 18.2 }));
    expect(onAreaSearch).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Search this area" })).not.toBeInTheDocument();
  });

  it("should treat the zoom buttons as a person moving the map", async () => {
    const { onBoundsChange, onAreaSearch } = await renderFeedMap();
    fireEvent.click(screen.getByRole("button", { name: /zoom in/i }));
    act(() => { moveStart(false); moveEnd(); vi.advanceTimersByTime(300); });
    expect(onBoundsChange).toHaveBeenCalledOnce();
    expect(onAreaSearch).toHaveBeenCalledOnce();
  });

  it("should reload on every move as before when the feed map is off, without restarting a feed", async () => {
    const { onBoundsChange, onAreaSearch } = await renderFeedMap({ feedMap: false });
    act(() => { moveStart(true); moveEnd(); vi.advanceTimersByTime(300); });
    expect(onBoundsChange).toHaveBeenCalledOnce();
    expect(onAreaSearch).not.toHaveBeenCalled();
  });
});

describe("MapView: an empty area searched wider", () => {
  it("should only announce that it is looking further out, with no toast over the map", async () => {
    const { rerender } = await renderFeedMap({ feedMap: false });
    rerender({ feedMap: false, searchingWider: true });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("No homes here. Looking further out…");
    expect(status.children).toHaveLength(1);
    expect(status.firstElementChild).toHaveClass("sr-only");
  });

  it("should zoom out once to the nearest homes, say how far they are, and not reload for that move", async () => {
    const { rerender, onBoundsChange } = await renderFeedMap({ feedMap: false });
    // The nearest homes are off screen.
    Object.assign(captured.screenPoint, { x: 900, y: 400 });
    const widenedSearch = { bounds: { west: 18.1, south: -34.2, east: 18.8, north: -33.6 }, distanceKm: 7, nonce: 1 };
    rerender({ feedMap: false, widenedSearch });
    expect(captured.mapApi.fitBounds).toHaveBeenCalledOnce();
    expect(captured.mapApi.fitBounds.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ maxZoom: 13 }));
    expect(screen.getByRole("status")).toHaveTextContent("No homes in that area. Nearest is 7 km away");
    act(() => { moveStart(false); moveEnd(); vi.advanceTimersByTime(300); });
    expect(onBoundsChange).not.toHaveBeenCalled();
    // A refresh with the same widened search leaves the camera where it is.
    rerender({ feedMap: false, widenedSearch, listings: [...listings] });
    expect(captured.mapApi.fitBounds).toHaveBeenCalledOnce();
  });

  it("should leave the camera alone when the nearest homes are already on screen", async () => {
    const { rerender } = await renderFeedMap({ feedMap: false });
    rerender({ feedMap: false, widenedSearch: { bounds: { west: 18.1, south: -34.2, east: 18.8, north: -33.6 }, distanceKm: 2, nonce: 1 } });
    expect(captured.mapApi.fitBounds).not.toHaveBeenCalled();
  });
});

describe("MapView beside the feed: the pins", () => {
  it("should say which pin is on screen, which come next, and which are saved", async () => {
    await renderFeedMap();
    expect(screen.getByRole("button", { name: "Home a - R 5k in Gardens, on screen in the feed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Home b - R 5k in Gardens, up next 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Home c - R 5k in Gardens, up next 2, saved" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Home d - R 5k in Gardens, up next 3" })).toBeInTheDocument();
    // Only three are numbered.
    expect(screen.getByRole("button", { name: "Home e - R 5k in Gardens" })).toBeInTheDocument();
  });

  it("should preview a pointed-at pin with its photo, title and price", async () => {
    await renderFeedMap({ previewedListingId: "c" });
    const preview = screen.getByTestId("maplibre-popup");
    expect(preview).toHaveTextContent("Home c");
    expect(preview).toHaveTextContent("R 5 000");
    expect(preview).toHaveTextContent("Click to show it in the feed");
  });

  it("should not preview the card already on screen", async () => {
    await renderFeedMap({ previewedListingId: "a" });
    expect(screen.queryByTestId("maplibre-popup")).not.toBeInTheDocument();
  });

  it("should keep the key closed once closed, and bring it back on request", async () => {
    const { view } = await renderFeedMap();
    fireEvent.click(screen.getByRole("button", { name: "Hide map key" }));
    expect(screen.queryByRole("region", { name: "Map key" })).not.toBeInTheDocument();
    expect(localStorage.getItem(FEED_MAP_KEY_HIDDEN)).toBe("true");
    view.unmount();
    await renderFeedMap();
    expect(screen.queryByRole("region", { name: "Map key" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Map key" }));
    expect(screen.getByRole("region", { name: "Map key" })).toBeInTheDocument();
  });

  it("should show no key or preview on a phone", async () => {
    installBrowserStubs(false);
    await renderFeedMap({ previewedListingId: "c" });
    expect(screen.queryByRole("region", { name: "Map key" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("maplibre-popup")).not.toBeInTheDocument();
  });
});
