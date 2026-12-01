import { describe, expect, it } from "vitest";

import { mapPreviewTiles, stepPhoto } from "./feed-media";

describe("stepPhoto", () => {
  it("should_go_to_the_next_photo_when_the_right_third_is_tapped", () => {
    expect(stepPhoto({ index: 0, count: 3, xRatio: 0.9 })).toBe(1);
  });

  it("should_go_back_when_the_left_third_is_tapped", () => {
    expect(stepPhoto({ index: 2, count: 3, xRatio: 0.1 })).toBe(1);
  });

  it("should_stay_put_on_a_middle_tap", () => {
    expect(stepPhoto({ index: 1, count: 3, xRatio: 0.5 })).toBe(1);
  });

  it("should_stop_at_the_first_and_last_photo", () => {
    expect(stepPhoto({ index: 0, count: 3, xRatio: 0.1 })).toBe(0);
    expect(stepPhoto({ index: 2, count: 3, xRatio: 0.9 })).toBe(2);
  });

  it("should_stay_at_zero_without_photos", () => {
    expect(stepPhoto({ index: 0, count: 0, xRatio: 0.9 })).toBe(0);
  });
});

describe("mapPreviewTiles", () => {
  it("should_cover_the_slot_with_dark_hidpi_tiles_around_the_listing", () => {
    const tiles = mapPreviewTiles({ lat: -26.15, lng: 28.03, apiKey: "k&ey" })!;
    expect(tiles).toHaveLength(15);
    const url = new URL(tiles[0]!.url);
    expect(url.pathname).toMatch(/^\/maps\/base-v4-dark\/256\/15\/\d+\/\d+@2x\.png$/);
    expect(url.pathname).not.toContain("/static/");
    expect(url.searchParams.get("key")).toBe("k&ey");
    // The listing's point is the origin: one tile contains it.
    expect(tiles.some((t) => t.left <= 0 && t.left > -256 && t.top <= 0 && t.top > -256)).toBe(true);
    // Covers at least 512px wide and 180px tall around the point.
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(-256);
    expect(Math.max(...tiles.map((t) => t.left + 256))).toBeGreaterThanOrEqual(256);
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(-90);
    expect(Math.max(...tiles.map((t) => t.top + 256))).toBeGreaterThanOrEqual(90);
  });

  it("should_return_null_without_a_key_or_valid_coordinates", () => {
    expect(mapPreviewTiles({ lat: -26, lng: 28, apiKey: "" })).toBeNull();
    expect(mapPreviewTiles({ lat: Number.NaN, lng: 28, apiKey: "k" })).toBeNull();
    expect(mapPreviewTiles({ lat: 0, lng: 0, apiKey: "k" })).toBeNull();
  });
});
