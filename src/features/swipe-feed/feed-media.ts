/** Tap the left third for the previous photo, the right third for the next; the middle does nothing. */
export function stepPhoto({ index, count, xRatio }: { index: number; count: number; xRatio: number }) {
  if (count <= 0) return 0;
  if (xRatio < 1 / 3) return Math.max(0, index - 1);
  if (xRatio > 2 / 3) return Math.min(count - 1, index + 1);
  return index;
}

const DARK_STYLE = "base-v4-dark";
const TILE_SIZE = 256;

export type MapPreviewTile = { url: string; key: string; left: number; top: number };

/**
 * Map tiles around the listing's spot, so the details show where it is without
 * starting a second WebGL map. We draw tiles rather than call MapTiler's Static
 * Maps API: that API is not on every plan, and when it refuses a request it still
 * answers with a grey placeholder PNG, so the image never reports an error.
 * Tile offsets are CSS pixels from the listing's point, which sits at the centre
 * of the slot; tiles are requested at double density. Maps stay dark in both themes.
 */
export function mapPreviewTiles({ lat, lng, apiKey, zoom = 15, cols = 5, rows = 3 }: {
  lat: number; lng: number; apiKey: string | undefined; zoom?: number; cols?: number; rows?: number;
}): MapPreviewTile[] | null {
  const key = apiKey?.trim();
  if (!key || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0) || Math.abs(lat) > 85) return null;
  const n = 2 ** zoom;
  const latRad = (lat * Math.PI) / 180;
  const x = ((lng + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const centreX = Math.floor(x);
  const centreY = Math.floor(y);
  const query = new URLSearchParams({ key }).toString();
  const tiles: MapPreviewTile[] = [];
  for (let dy = -Math.floor(rows / 2); dy <= Math.floor(rows / 2); dy += 1) {
    const ty = centreY + dy;
    if (ty < 0 || ty >= n) continue;
    for (let dx = -Math.floor(cols / 2); dx <= Math.floor(cols / 2); dx += 1) {
      const tx = (((centreX + dx) % n) + n) % n;
      tiles.push({
        url: `https://api.maptiler.com/maps/${DARK_STYLE}/256/${zoom}/${tx}/${ty}@2x.png?${query}`,
        key: `${zoom}/${tx}/${ty}`,
        left: Math.round((centreX + dx - x) * TILE_SIZE),
        top: Math.round((ty - y) * TILE_SIZE),
      });
    }
  }
  return tiles;
}

export const MAP_PREVIEW_TILE_SIZE = TILE_SIZE;
