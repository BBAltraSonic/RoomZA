import type { ViewportBounds } from "./types";

/**
 * When the map shows an area with nothing in it, the search grows outwards from
 * the same centre, as ride apps do, instead of leaving an empty list. Each step
 * multiplies the width and height of the visible area; three steps reach about
 * 27 times the screen, roughly a city and its surrounds at street zoom.
 */
export const WIDEN_SEARCH_FACTORS = [3, 9, 27] as const;

/** A search that came back empty and was widened until something was found. */
export type WidenedSearch = {
  /** The area the results were actually loaded for. */
  bounds: ViewportBounds;
  /** How far the nearest result is from the centre of the area searched first, in whole kilometres. */
  distanceKm: number;
  /** New for every widened result, so the map fits each one once. */
  nonce: number | string;
};

const round = (value: number) => Number(value.toFixed(6));

/** The same centre, `factor` times as wide and tall, kept on the map. */
export function widenBounds(bounds: ViewportBounds, factor: number): ViewportBounds {
  const midLng = (bounds.west + bounds.east) / 2;
  const midLat = (bounds.south + bounds.north) / 2;
  const halfLng = ((bounds.east - bounds.west) / 2) * factor;
  const halfLat = ((bounds.north - bounds.south) / 2) * factor;
  return {
    west: round(Math.max(-180, midLng - halfLng)),
    south: round(Math.max(-85, midLat - halfLat)),
    east: round(Math.min(180, midLng + halfLng)),
    north: round(Math.min(85, midLat + halfLat)),
  };
}

/** Straight-line kilometres between two points. */
function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const radians = Math.PI / 180;
  const dLat = (b.lat - a.lat) * radians;
  const dLng = (b.lng - a.lng) * radians;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** How far the nearest result lies from the centre of the area searched first, rounded up to a whole kilometre. */
export function nearestResultKm(bounds: ViewportBounds, points: readonly { lat: number; lng: number }[]) {
  if (points.length === 0) return 0;
  const center = { lat: (bounds.south + bounds.north) / 2, lng: (bounds.west + bounds.east) / 2 };
  return Math.max(1, Math.ceil(Math.min(...points.map((point) => kmBetween(center, point)))));
}

/**
 * Loads `bounds`, and while it comes back empty, loads ever wider areas around
 * the same centre. Returns the first non-empty answer, or the last empty one.
 * `widened` is the area actually used when it is not the one asked for.
 */
export async function searchWidening<T>(
  bounds: ViewportBounds,
  load: (bounds: ViewportBounds) => Promise<readonly T[]>,
  { onWidening, signal }: { onWidening?: () => void; signal?: AbortSignal } = {},
): Promise<{ items: readonly T[]; widened: ViewportBounds | null }> {
  let items = await load(bounds);
  if (items.length > 0) return { items, widened: null };
  for (const factor of WIDEN_SEARCH_FACTORS) {
    if (signal?.aborted) break;
    onWidening?.();
    const wider = widenBounds(bounds, factor);
    items = await load(wider);
    if (items.length > 0) return { items, widened: wider };
  }
  return { items, widened: null };
}
