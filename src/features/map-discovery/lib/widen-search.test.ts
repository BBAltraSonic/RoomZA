import { describe, expect, it, vi } from "vitest";

import { nearestResultKm, searchWidening, widenBounds, WIDEN_SEARCH_FACTORS } from "./widen-search";

const view = { west: 18.4, south: -34, east: 18.5, north: -33.9 };

describe("widenBounds", () => {
  it("should keep the centre and grow the width and height by the factor", () => {
    const wider = widenBounds(view, 3);
    expect((wider.west + wider.east) / 2).toBeCloseTo(18.45);
    expect((wider.south + wider.north) / 2).toBeCloseTo(-33.95);
    expect(wider.east - wider.west).toBeCloseTo(0.3);
    expect(wider.north - wider.south).toBeCloseTo(0.3);
  });

  it("should stay on the map near its edges", () => {
    expect(widenBounds({ west: 170, south: 80, east: 179, north: 84 }, 27)).toEqual(expect.objectContaining({ east: 180, north: 85 }));
  });
});

describe("searchWidening", () => {
  it("should load only the area on screen when it has results", async () => {
    const load = vi.fn(async () => ["home"]);
    const onWidening = vi.fn();
    await expect(searchWidening(view, load, { onWidening })).resolves.toEqual({ items: ["home"], widened: null });
    expect(load).toHaveBeenCalledOnce();
    expect(onWidening).not.toHaveBeenCalled();
  });

  it("should widen around the same centre until something turns up", async () => {
    const load = vi.fn(async (bounds: typeof view) => (bounds.east - bounds.west > 0.5 ? ["far home"] : []));
    const onWidening = vi.fn();
    const result = await searchWidening(view, load, { onWidening });
    expect(result).toEqual({ items: ["far home"], widened: widenBounds(view, 9) });
    expect(load).toHaveBeenCalledTimes(3);
    expect(onWidening).toHaveBeenCalledTimes(2);
  });

  it("should give up empty after the widest step", async () => {
    const load = vi.fn(async () => []);
    await expect(searchWidening(view, load)).resolves.toEqual({ items: [], widened: null });
    expect(load).toHaveBeenCalledTimes(1 + WIDEN_SEARCH_FACTORS.length);
  });

  it("should stop widening once the search is cancelled", async () => {
    const controller = new AbortController();
    const load = vi.fn(async () => { controller.abort(); return []; });
    await searchWidening(view, load, { signal: controller.signal });
    expect(load).toHaveBeenCalledOnce();
  });
});

describe("nearestResultKm", () => {
  it("should measure from the centre of the area searched first, rounded up", () => {
    // The nearer one is about 11.1 km north of the centre.
    expect(nearestResultKm(view, [{ lat: -33.85, lng: 18.45 }, { lat: -33.5, lng: 18.45 }])).toBe(12);
  });

  it("should never say 0 km", () => {
    expect(nearestResultKm(view, [{ lat: -33.95, lng: 18.45 }])).toBe(1);
  });
});
