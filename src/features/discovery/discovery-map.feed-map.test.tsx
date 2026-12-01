// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FEED_MAP_KEY_HIDDEN } from "@/features/swipe-feed/feed-map";
import { MAP_INTRO_PLAYED_KEY } from "@/features/map-discovery/lib/map-intro";

import { DiscoveryMap, type DiscoveryMapProps } from "./discovery-map";

const captured = vi.hoisted(() => {
  const screenPoint = { x: 200, y: 300 };
  const mapApi = {
    getBounds: vi.fn(() => ({ getWest: () => 18, getSouth: () => -34, getEast: () => 19, getNorth: () => -33 })),
    getCenter: vi.fn(() => ({ lng: 18.4, lat: -33.9 })),
    getZoom: vi.fn(() => 14),
    getContainer: vi.fn(() => ({ clientWidth: 400, clientHeight: 600 })),
    getMap: vi.fn(() => ({ getContainer: () => ({ clientWidth: 400, clientHeight: 600, closest: () => null }) })),
    project: vi.fn(() => ({ ...screenPoint })),
    easeTo: vi.fn(),
    fitBounds: vi.fn(),
    flyTo: vi.fn(),
    jumpTo: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    isMoving: vi.fn(() => false),
    cameraForBounds: vi.fn(() => ({ center: { lng: 18.4, lat: -33.9 }, zoom: 12 })),
  };
  return { screenPoint, mapApi, mapProps: null as null | Record<string, unknown> };
});

vi.mock("motion/react", () => ({ useReducedMotion: () => true }));
vi.mock("next/image", () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt?: string }) => <img alt={alt ?? ""} />,
}));
vi.mock("@/lib/maptiler", () => ({ getMapTilerStyleUrl: () => "fixture-style", forwardGeocode: vi.fn() }));
vi.mock("react-map-gl/maplibre", async () => {
  const React = await import("react");
  return {
    default: React.forwardRef(function Fixture(props: Record<string, unknown> & { children?: ReactNode }, ref) {
      React.useImperativeHandle(ref, () => captured.mapApi);
      captured.mapProps = props;
      return <div><button onClick={props.onLoad as () => void}>Load fixture map</button>{props.children}</div>;
    }),
    Marker: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    Popup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  };
});

const camera = { lng: 18.4, lat: -33.9, zoom: 14 };
const special = (id: string, offset: number) => ({
  id, title: "Special " + id, kind: "special" as const, identity: "Shop " + id, headline: "R45", detail: "Family meal",
  latitude: -33.9 + offset / 100, longitude: 18.4 + offset / 100,
  startsAt: "2026-10-30T08:00:00+02:00", endsAt: "2026-10-30T22:00:00+02:00",
});
const points = ["a", "b", "c", "d", "e", "f"].map((id, index) => special(id, index));

function view(props: Partial<DiscoveryMapProps> = {}) {
  const base: DiscoveryMapProps = { mapApiKey: "fixture", place: null, points, onSelect: vi.fn(), initialCamera: camera, categoryLabel: "Specials" };
  const result = render(<DiscoveryMap {...base} {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Load fixture map" }));
  return { ...result, rerender: (next: Partial<DiscoveryMapProps>) => result.rerender(<DiscoveryMap {...base} {...props} {...next} />) };
}
const pin = (id: string) => screen.getByRole("button", { name: new RegExp("^Show Special " + id + ",") });
/** A person dragging or scrolling the map: the SDK gives these moves an originalEvent. */
const drag = () => act(() => {
  (captured.mapProps!.onMoveStart as (event: object) => void)({ originalEvent: new MouseEvent("mousedown") });
  (captured.mapProps!.onMoveEnd as () => void)();
});
/** A move the code started, such as following the feed. */
const settle = () => act(() => {
  (captured.mapProps!.onMoveStart as (event: object) => void)({});
  (captured.mapProps!.onMoveEnd as () => void)();
});

beforeEach(() => {
  sessionStorage.setItem(MAP_INTRO_PLAYED_KEY, "1");
  captured.screenPoint.x = 200;
  captured.screenPoint.y = 300;
  captured.mapApi.getZoom.mockReturnValue(14);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.removeItem(FEED_MAP_KEY_HIDDEN);
  sessionStorage.clear();
});

describe("Specials pins beside the feed", () => {
  const feed = { feedMap: true, selectedId: "a", upcomingIds: ["b", "c", "d", "e"], savedIds: new Set(["c"]), passedIds: new Set(["f"]) };

  it("should say on each pin where it sits in the feed", () => {
    view(feed);
    expect(pin("a")).toHaveAccessibleName(expect.stringMatching(/, on screen in the feed$/));
    expect(pin("b")).toHaveAccessibleName(expect.stringMatching(/, up next 1$/));
    expect(pin("c")).toHaveAccessibleName(expect.stringMatching(/, up next 2, saved$/));
    expect(pin("d")).toHaveAccessibleName(expect.stringMatching(/, up next 3$/));
    expect(pin("e").getAttribute("aria-label")).not.toMatch(/up next|on screen|saved|passed/);
    expect(pin("f")).toHaveAccessibleName(expect.stringMatching(/, passed$/));
  });

  it("should badge the card on screen and number only the next three", () => {
    view(feed);
    expect(pin("a").querySelector("[data-slot='feed-pin-on-screen']")).toHaveTextContent("On screen");
    expect(["b", "c", "d"].map(id => pin(id).querySelector("[data-slot='feed-pin-next']")?.textContent)).toEqual(["1", "2", "3"]);
    expect(pin("e").querySelector("[data-slot='feed-pin-next']")).toBeNull();
    expect(pin("c").querySelector("[data-slot='feed-pin-saved']")).toBeInTheDocument();
  });

  it("should keep the next pins bright while the others step back", () => {
    view(feed);
    expect(pin("b")).not.toHaveClass("opacity-45");
    expect(pin("d")).not.toHaveClass("opacity-45");
    expect(pin("e")).toHaveClass("opacity-45");
  });

  it("should keep the card on screen and the next three readable when zoomed out", () => {
    captured.mapApi.getZoom.mockReturnValue(11);
    view(feed);
    expect(pin("a")).toHaveAttribute("data-pin-mode", "full");
    expect(pin("b")).toHaveAttribute("data-pin-mode", "full");
    expect(pin("c")).toHaveAttribute("data-pin-mode", "full");
    expect(pin("d").querySelector("[data-slot='feed-pin-next']")).toHaveTextContent("3");
  });

  it("should leave pins as they were when the map is not beside the feed", () => {
    view({ ...feed, feedMap: false });
    expect(pin("b").getAttribute("aria-label")).not.toMatch(/up next/);
    expect(document.querySelector("[data-slot='feed-pin-next']")).toBeNull();
    expect(screen.queryByRole("region", { name: "Map key" })).not.toBeInTheDocument();
  });

  it("should show a map key that can be closed and brought back", () => {
    view(feed);
    fireEvent.click(screen.getByRole("button", { name: "Hide map key" }));
    expect(screen.queryByRole("region", { name: "Map key" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Map key" }));
    expect(screen.getByRole("region", { name: "Map key" })).toBeInTheDocument();
  });
});

describe("Specials map following the feed", () => {
  it("should stay put when the next card's pin is already on screen", () => {
    const report = vi.fn();
    const { rerender } = view({ feedMap: true, selectedId: "a", onBoundsChange: report });
    captured.mapApi.easeTo.mockClear();
    rerender({ selectedId: "b", onBoundsChange: report });
    expect(captured.mapApi.easeTo).not.toHaveBeenCalled();
  });

  it("should pan to an off-screen pin without zooming or reloading results", () => {
    const report = vi.fn();
    const { rerender } = view({ feedMap: true, selectedId: "a", onBoundsChange: report });
    captured.mapApi.easeTo.mockClear();
    report.mockClear();
    captured.screenPoint.x = 900;
    rerender({ selectedId: "b", onBoundsChange: report });
    expect(captured.mapApi.easeTo).toHaveBeenCalledExactlyOnceWith({ center: [points[1]!.longitude, points[1]!.latitude], duration: 0 });
    settle();
    expect(report).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Search this area" })).not.toBeInTheDocument();
  });

  it("should still centre a pin the visitor clicked", () => {
    const onSelect = vi.fn();
    const { rerender } = view({ feedMap: true, selectedId: "a", onSelect });
    captured.mapApi.easeTo.mockClear();
    fireEvent.click(pin("b"));
    expect(onSelect).toHaveBeenCalledWith("b");
    rerender({ selectedId: "b", onSelect });
    expect(captured.mapApi.easeTo).toHaveBeenCalledOnce();
  });
});

describe("Moving the Specials map", () => {
  it("should reload a dragged area on its own beside the feed and start the feed again, with no button to press", () => {
    const report = vi.fn(), onAreaSearch = vi.fn();
    view({ feedMap: true, selectedId: "a", onBoundsChange: report, onAreaSearch });
    report.mockClear();
    drag();
    expect(report).toHaveBeenCalledExactlyOnceWith({ west: 18, south: -34, east: 19, north: -33 });
    expect(onAreaSearch).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Search this area" })).not.toBeInTheDocument();
  });

  it("should treat the zoom buttons as the visitor moving the map", () => {
    const report = vi.fn(), onAreaSearch = vi.fn();
    view({ feedMap: true, onBoundsChange: report, onAreaSearch });
    report.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    act(() => (captured.mapProps!.onMoveEnd as () => void)());
    expect(report).toHaveBeenCalledOnce();
    expect(onAreaSearch).toHaveBeenCalledOnce();
  });

  it("should not reload after showing all results beside the feed", () => {
    const report = vi.fn();
    view({ feedMap: true, onBoundsChange: report });
    report.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Show all results on map" }));
    act(() => (captured.mapProps!.onMoveEnd as () => void)());
    expect(report).not.toHaveBeenCalled();
  });

  it("should reload straight away after a drag when the map is not beside the feed, without restarting a feed", () => {
    const report = vi.fn(), onAreaSearch = vi.fn();
    view({ onBoundsChange: report, onAreaSearch });
    report.mockClear();
    drag();
    expect(report).toHaveBeenCalledOnce();
    expect(onAreaSearch).not.toHaveBeenCalled();
  });
});

describe("An empty Specials area searched wider", () => {
  const widenedSearch = { bounds: { west: 17.5, south: -34.5, east: 19.5, north: -32.5 }, distanceKm: 12, nonce: "wide" };

  it("should say it is looking further out while the wider search runs", () => {
    view({ searchingWider: true });
    expect(screen.getByRole("status")).toHaveTextContent("No specials here. Looking further out…");
  });

  it("should zoom out once to the nearest specials, say how far they are, and not reload for that move", () => {
    const report = vi.fn();
    const { rerender } = view({ onBoundsChange: report });
    report.mockClear();
    captured.screenPoint.x = 900;
    rerender({ onBoundsChange: report, widenedSearch });
    expect(captured.mapApi.fitBounds).toHaveBeenCalledOnce();
    expect(captured.mapApi.fitBounds.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ maxZoom: 14 }));
    expect(screen.getByRole("status")).toHaveTextContent("No specials in that area. Nearest is 12 km away");
    settle();
    expect(report).not.toHaveBeenCalled();
    rerender({ onBoundsChange: report, widenedSearch, points: [...points] });
    expect(captured.mapApi.fitBounds).toHaveBeenCalledOnce();
  });

  it("should leave the camera alone when the nearest specials are already on screen", () => {
    const { rerender } = view();
    rerender({ widenedSearch });
    expect(captured.mapApi.fitBounds).not.toHaveBeenCalled();
  });
});

describe("Specials pin preview beside the feed", () => {
  const desktop = (matches: boolean) => Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ matches: matches && query.includes("min-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} }),
  });
  afterEach(() => { Reflect.deleteProperty(window, "matchMedia"); });

  it("should preview the pin being pointed at on desktop, but not the card on screen", () => {
    desktop(true);
    const { rerender } = view({ feedMap: true, selectedId: "a", previewedId: "b" });
    expect(screen.getByText("Click to show it in the feed")).toBeInTheDocument();
    expect(document.querySelector("[data-slot='feed-pin-preview']")).toHaveTextContent("Special b");
    rerender({ previewedId: "a" });
    expect(document.querySelector("[data-slot='feed-pin-preview']")).toBeNull();
  });

  it("should not preview on phones or away from the feed", () => {
    desktop(false);
    const { rerender } = view({ feedMap: true, selectedId: "a", previewedId: "b" });
    expect(document.querySelector("[data-slot='feed-pin-preview']")).toBeNull();
    desktop(true);
    rerender({ feedMap: false, previewedId: "c" });
    expect(document.querySelector("[data-slot='feed-pin-preview']")).toBeNull();
  });
});
