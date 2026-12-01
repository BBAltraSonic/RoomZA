import { describe, expect, it } from "vitest";
import type { NormalizedLocation } from "@/lib/maptiler";
import { boundsWithAreasAround, placeInputFromGeocoder } from "./place";

const place: NormalizedLocation = {
  id: "neighbourhood.rondebosch",
  label: "Rondebosch",
  secondaryLabel: "Cape Town, Western Cape, South Africa",
  fullAddress: "Rondebosch, Cape Town, Western Cape, South Africa",
  center: { lat: -33.96, lng: 18.47 },
  bounds: { west: 18.46, south: -33.97, east: 18.49, north: -33.95 },
  placeType: "neighbourhood",
  hierarchy: { country: "South Africa" },
  categories: [],
};

describe("place catalogue admission", () => {
  it("accepts bounded South African suburbs", () => {
    expect(placeInputFromGeocoder(place)).toMatchObject({ provider_id: place.id, level: "neighbourhood", name: "Rondebosch" });
  });

  it("rejects an outside-country suggestion even if its coordinates look nearby", () => {
    expect(placeInputFromGeocoder({ ...place, hierarchy: { country: "Lesotho" } })).toBeNull();
  });

  it("rejects unbounded and street-level suggestions", () => {
    expect(placeInputFromGeocoder({ ...place, bounds: undefined })).toBeNull();
    expect(placeInputFromGeocoder({ ...place, placeType: "address" })).toBeNull();
  });
});

describe("areas around a place", () => {
  it("widens a place by about 15 km on every side", () => {
    const durban = { west: 30.95, south: -29.9, east: 31.05, north: -29.8 };
    const wider = boundsWithAreasAround(durban);
    const kmPerLat = 111.32, kmPerLng = 111.32 * Math.cos(-29.85 * Math.PI / 180);
    expect((durban.south - wider.south) * kmPerLat).toBeCloseTo(15, 1);
    expect((wider.north - durban.north) * kmPerLat).toBeCloseTo(15, 1);
    expect((durban.west - wider.west) * kmPerLng).toBeCloseTo(15, 1);
    expect((wider.east - durban.east) * kmPerLng).toBeCloseTo(15, 1);
  });
  it("stays inside the map's limits", () => {
    expect(boundsWithAreasAround({ west: -179.99, south: -84.99, east: 179.99, north: 84.99 })).toEqual({ west: -180, south: -85, east: 180, north: 85 });
  });
});
