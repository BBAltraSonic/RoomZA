import type { NormalizedLocation } from "@/lib/maptiler";

export type DiscoveryPlace = {
  id: string;
  providerId: string;
  label: string;
  secondaryLabel: string;
  fullAddress: string;
  center: { lat: number; lng: number };
  bounds: { west: number; south: number; east: number; north: number };
  extentKind?: "source" | "viewport";
};

export type DiscoveryPlaceRow = {
  id: string;
  provider_id: string;
  name: string;
  region: string;
  full_address: string;
  center_lat: number;
  center_lng: number;
  west: number;
  south: number;
  east: number;
  north: number;
  extent_kind?: "source" | "viewport" | null;
};

const LEVELS = new Set(["neighbourhood", "locality", "place", "municipality"]);

export function placeInputFromGeocoder(location: NormalizedLocation) {
  const bounds = location.bounds;
  const country = location.hierarchy.country?.trim().toLowerCase();
  if (country !== "south africa" || !location.placeType || !LEVELS.has(location.placeType) || !bounds) return null;
  if (!location.id || !location.label || !location.fullAddress) return null;
  const { lat, lng } = location.center;
  const { west, south, east, north } = bounds;
  if (![lat, lng, west, south, east, north].every(Number.isFinite) ||
      west >= east || south >= north || lng < west || lng > east || lat < south || lat > north) return null;
  return {
    provider_id: location.id,
    level: location.placeType,
    name: location.label,
    region: location.secondaryLabel || "South Africa",
    full_address: location.fullAddress,
    center_lat: lat,
    center_lng: lng,
    west, south, east, north,
  };
}

export function toDiscoveryPlace(row: DiscoveryPlaceRow): DiscoveryPlace {
  return {
    id: row.id,
    providerId: row.provider_id,
    label: row.name,
    secondaryLabel: row.region,
    fullAddress: row.full_address,
    center: { lat: row.center_lat, lng: row.center_lng },
    bounds: { west: row.west, south: row.south, east: row.east, north: row.north },
    ...(row.extent_kind ? { extentKind: row.extent_kind } : {}),
  };
}

/** How far "areas around" a chosen place reaches, in kilometres. */
export const NEARBY_RADIUS_KM = 15;
/** The address keeps the choice, so a shared or reloaded link shows the same wider area. */
export const NEARBY_PARAM = "nearby";

/**
 * A place's own extent, widened by about NEARBY_RADIUS_KM on every side, so a search
 * for one town also shows the suburbs and towns just beyond its border.
 */
export function boundsWithAreasAround(bounds: DiscoveryPlace["bounds"], km = NEARBY_RADIUS_KM): DiscoveryPlace["bounds"] {
  const latDelta = km / 111.32;
  const midLat = (bounds.north + bounds.south) / 2;
  const lngDelta = km / (111.32 * Math.max(0.2, Math.cos(midLat * Math.PI / 180)));
  const round = (value: number) => Number(value.toFixed(6));
  return {
    west: round(Math.max(-180, bounds.west - lngDelta)),
    south: round(Math.max(-85, bounds.south - latDelta)),
    east: round(Math.min(180, bounds.east + lngDelta)),
    north: round(Math.min(85, bounds.north + latDelta)),
  };
}
