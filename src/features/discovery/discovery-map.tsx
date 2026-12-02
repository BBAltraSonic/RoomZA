"use client";
import { DiscoveryClock, specialTiming, useDiscoveryCoarseNow } from "./discovery-clock";
import { formatDealPrice } from "./deal-format";
import styles from "./special-card.module.css";
import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import Map, {
  Marker,
  Popup,
  type MapRef,
  type ViewStateChangeEvent,
} from "react-map-gl/maplibre";
import mapLibrePackage from "maplibre-gl/package.json";
const mapLibreVersion = mapLibrePackage.version;
import { CalendarDays, MapPin } from "lucide-react";
import Image from "next/image";
import { useMapTilerStyle } from "@/lib/map-dark-style";
import { useDesktopDiscovery } from "./discovery-shell";
import { cn } from "@/lib/utils";
import { useDarkTheme } from "@/lib/use-dark-theme";
import {
  boundsFromPoints,
  toMapBounds,
} from "@/features/map-discovery/lib/map-geometry";
import type { DiscoveryPlace } from "@/features/places/place";
import { useReducedMotion } from "motion/react";
import { MapControls } from "@/features/map-discovery/map-controls";
import { buildExternalDirectionsUrl } from "@/features/map-discovery/lib/external-directions";
import type { GeoPoint, ViewportBounds } from "@/features/map-discovery/lib/types";
import { boundsSchema, formatViewportBbox } from "./viewport-contract";
import { shouldRequestInitialUserLocation } from "@/features/map-discovery/lib/search-recenter";
import { useArrivalFlight, useMapIntro } from "@/features/map-discovery/hooks/use-map-intro";
import { locateFlight, whooshToBounds } from "@/features/map-discovery/lib/map-intro";
import { useMapPins, type MapPinCluster, type PinSignals } from "@/features/map-discovery/hooks/use-map-pins";
import { haversineKm } from "@/features/map-discovery/lib/distance";
import { zoomBucket } from "@/features/map-discovery/lib/marker-window";
import { animatedPinIds, eventWhenLabel, formatPinDistance, pinPulseDelay } from "@/features/map-discovery/lib/pin-content";
import { markerDisplayMode } from "@/features/map-discovery/lib/viewport-context";
import type { MapCamera } from "@/features/map-discovery/map-view";
import { FEED_FOLLOW_INSET, FEED_MAP_UPCOMING, feedPinLabel, feedPinState, isInsideView, type MoveIntent } from "@/features/swipe-feed/feed-map";
import { FeedMapKey, FeedPinBadges } from "@/features/swipe-feed/feed-map-ui";
import { AreaSearchStatus } from "@/features/map-discovery/area-search-status";
import type { WidenedSearch } from "@/features/map-discovery/lib/widen-search";

export type DiscoveryMapPoint = {
  id: string;
  title: string;
  latitude: number;
  longitude: number;
  identity?: string; priceLabel?: string; startsAt?: string; endsAt?: string;
  kind?: "special" | "place" | "event";
  /** What the pin leads with: the price or the deal. */
  headline?: string;
  detail?: string;
  tag?: string;
  /** In cents, so a cluster can say what its cheapest member costs. */
  amount?: number;
  onNow?: boolean;
  isNew?: boolean;
  /** The first photo, for the preview beside the feed. */
  imageUrl?: string;
};
export type DiscoveryMapProps = {
  mapApiKey?: string;
  place: DiscoveryPlace | null;
  points: DiscoveryMapPoint[];
  selectedId?: string;
  /** The result a visitor is pointing at in the list; its pin lifts to meet it. */
  previewedId?: string;
  /** Passed in the swipe feed this session; their pins step back. */
  passedIds?: ReadonlySet<string>;
  onSelect: (id: string) => void;
  /** Reports the pin a visitor is pointing at, so its card can highlight. */
  onPreviewChange?: (id: string | undefined) => void;
  categoryLabel: string;
  targetBounds?: ViewportBounds | null;
  onBoundsChange?: (bounds: ViewportBounds) => void;
  onUserLocation?: (location: GeoPoint) => void;
  userLocation?: GeoPoint | null;
  /** The stage map renders outside the screen's clock, so it keeps its own from this. */
  serverNow?: string;
  selectedCard?: ReactNode;
  onCloseSelection?: () => void;
  searchQuery?: string;
  /** Set when the map is already live, so the camera continues from where it was. */
  initialCamera?: MapCamera | null;
  onCameraChange?: (camera: MapCamera) => void;
  /** Changes each time the visitor arrives from another environment, which replays the opening flight. */
  arrival?: number;
  /**
   * The map beside the feed (SWIPE_FEED_MAP): `selectedId` is the card on screen.
   * Following the feed pans only when its pin is off screen and never reloads
   * results; moving the map reloads them and starts the feed again.
   */
  feedMap?: boolean;
  /** The feed's next cards, numbered on their pins. */
  upcomingIds?: readonly string[];
  /** Saved on the account or this device, shown with a heart. */
  savedIds?: ReadonlySet<string>;
  /** Beside the feed, the map moved to a new area; the new bounds were already reported. */
  onAreaSearch?: () => void;
  /** The area on screen was empty and a wider one is being searched. */
  searchingWider?: boolean;
  /** The area on screen was empty; results come from this wider area, and the map zooms out to them once. */
  widenedSearch?: WidenedSearch | null;
  /** Phones, map view: how much of the map's bottom the card row covers. A pin under it counts as off screen. */
  coveredBottom?: number;
};

const WORLD_BOUNDS: ViewportBounds = { west: -180, south: -85, east: 180, north: 85 };

function pointIcon({ kind }: DiscoveryMapPoint) {
  return kind === "event" ? <CalendarDays size={15} /> : kind === "place" ? <MapPin size={15} /> : null;
}

function pointTiming(point: DiscoveryMapPoint, now: number | null) {
  return point.startsAt && point.endsAt && now !== null ? specialTiming(point.startsAt, point.endsAt, now) : null;
}

function pointAttention(point: DiscoveryMapPoint, now: number | null) {
  const timing = pointTiming(point, now);
  if (!timing) return point.isNew ? 1 : 0;
  if (timing.ended) return 0;
  if (point.kind === "event") return timing.upcoming ? (timing.tone === "later" ? 0 : 2) : 3;
  return !timing.upcoming && timing.tone === "urgent" ? 3 : 0;
}

const pointSignals = (point: DiscoveryMapPoint): PinSignals => ({ live: Boolean(point.onNow), price: point.amount });

type PinMode = "dot" | "full";
type PointMarkerProps = { point: DiscoveryMapPoint; selected: boolean; previewed: boolean; dimmed: boolean; now: number | null; mode: PinMode; animated: boolean; distance?: string; feedRole?: "current" | "next"; feedNext?: number; saved?: boolean; passed?: boolean; onSelect: (id: string) => void; onPreviewChange?: (id: string | undefined) => void };

/**
 * Memoised so one selection re-renders one pin; timing updates on the coarse clock.
 * Mirrors the property pin: a dot when zoomed out and the full pin closer in;
 * it lifts with its card, and the rest step back while one is selected.
 */
const PointMarker = memo(function PointMarker({ point, selected, previewed, dimmed, now, mode, animated, distance, feedRole, feedNext, saved = false, passed = false, onSelect, onPreviewChange }: PointMarkerProps) {
  const timing = pointTiming(point, now);
  const ringColor = timing?.tone === "urgent" ? "oklch(60% .2 35)" : timing?.tone === "soon" ? "oklch(68% .16 75)" : "var(--brand-amber)";
  const endingSoon = timing && !timing.ended && !timing.upcoming && timing.tone === "urgent" && point.kind !== "event" ? Math.ceil(timing.remaining / 60_000) + "m left" : undefined;
  const when = point.kind === "event" && point.startsAt && point.endsAt && now !== null ? eventWhenLabel(point.startsAt, point.endsAt, now) : undefined;
  const tag = endingSoon ?? when ?? point.tag ?? (point.isNew ? "New" : undefined);
  const headline = point.headline ?? point.priceLabel ?? point.title;
  const detail = [point.detail, distance].filter(Boolean).join(" · ");
  const designed = Boolean(point.identity || point.kind);
  const feedFacts = feedRole || saved || passed ? feedPinLabel({ role: feedRole ?? (passed ? "passed" : "plain"), next: feedNext, saved }) : "";
  const label = ["Show " + point.title, point.headline ?? point.priceLabel, point.detail, tag, !endingSoon && !when ? timing?.label : undefined, distance ? distance + " from you" : undefined].filter(Boolean).join(", ") + feedFacts;
  // Anything happening now stays readable while its neighbours are dots, as live homes do,
  // and so do the card on screen and the next ones beside the feed.
  const shown: PinMode = mode === "dot" && (selected || previewed || Boolean(feedRole) || pointAttention(point, now) >= 2) ? "full" : mode;
  const motion = cn(
    "discovery-marker-enter origin-bottom transition-[scale,opacity] duration-[var(--motion-normal)] ease-[var(--ease-out-expo)]",
    selected ? "scale-110" : previewed ? "marker-preview-pulse scale-110" : "hover:scale-105",
    dimmed && !previewed && "opacity-45",
  );
  const preview = onPreviewChange ? {
    onPointerEnter: (event: PointerEvent<HTMLButtonElement>) => { if (event.pointerType !== "touch") onPreviewChange(point.id); },
    onPointerLeave: (event: PointerEvent<HTMLButtonElement>) => { if (event.pointerType !== "touch") onPreviewChange(undefined); },
    onFocus: () => onPreviewChange(point.id),
    onBlur: () => onPreviewChange(undefined),
  } : {};
  const style = designed ? { "--special-marker-ring": ringColor, "--pin-pulse-color": ringColor, "--pin-pulse-delay": pinPulseDelay(point.id) } as CSSProperties : undefined;
  return (
    <Marker
      latitude={point.latitude}
      longitude={point.longitude}
      anchor={designed && shown === "dot" ? "center" : "bottom"}
      style={{ zIndex: selected ? 3 : previewed ? 2 : 1 }}
    >
      {designed && shown === "dot" ? (
        <button type="button" aria-label={label} aria-pressed={selected} onClick={() => onSelect(point.id)} disabled={timing?.ended} {...preview} style={style} data-pin-mode="dot"
          className={cn("flex size-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-55", motion)}>
          <span aria-hidden="true" className="relative size-4 rounded-full border-2 border-panel bg-pin-selected shadow-[var(--elevation-1)] ring-2 ring-[var(--special-marker-ring)]">
            {animated ? <span className="map-pin-pulse" /> : null}
          </span>
        </button>
      ) : (
        <button
          type="button"
          aria-label={label}
          aria-pressed={selected}
          onClick={() => onSelect(point.id)}
          disabled={timing?.ended}
          {...preview}
          style={style}
          data-pin-mode={designed ? shown : undefined}
          className={designed ? cn(styles.marker, motion) : "relative flex min-h-11 max-w-48 items-center gap-1 rounded-full border-2 border-panel bg-pin-selected px-3 text-sm font-semibold text-pin-selected-foreground shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"}
        >
          {feedRole || saved ? <FeedPinBadges role={feedRole ?? "plain"} next={feedNext} saved={saved} /> : null}
          {animated ? <span aria-hidden="true" className="map-pin-pulse" /> : null}
          {designed ? <span aria-hidden="true" className={styles.markerInitial}>{pointIcon(point) ?? point.identity?.slice(0, 1).toUpperCase()}</span> : <MapPin size={16} aria-hidden="true" />}
          {designed ? <span className={styles.markerText}>
            <span className={styles.markerHeadline}><span className={styles.markerLabel}>{headline}</span>{tag ? <span className="map-pin-tag">{tag}</span> : null}</span>
            {/* Unlike a home's rent, "R45" means nothing without what it buys, so the detail stays beside it. */}
            {detail ? <span className={styles.markerDetail}>{detail}</span> : null}
          </span> : <span className="truncate">{headline}</span>}
        </button>
      )}
    </Marker>
  );
});

/** Desktop, beside the feed: what a pin is before clicking it opens it in the feed. */
function PointPreview({ point }: { point: DiscoveryMapPoint }) {
  return (
    <div data-slot="feed-pin-preview" className="flex w-72 gap-3 p-2.5 text-left">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
        {point.imageUrl ? <Image src={point.imageUrl} alt="" fill sizes="80px" className="object-cover" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold leading-tight text-ink">{point.title}</p>
        {point.priceLabel ?? point.headline ? <p className="mt-0.5 text-sm font-extrabold text-ink">{point.priceLabel ?? point.headline}</p> : null}
        <p className="mt-1 text-xs text-muted-foreground">Click to show it in the feed</p>
      </div>
    </div>
  );
}

const PIN_MODES = { density: "dot", prices: "full", details: "full" } as const satisfies Record<ReturnType<typeof markerDisplayMode>, PinMode>;

/** Lives inside the map's clock so pins and their motion budget follow time remaining. */
function PointMarkers({ points, selectedId, previewedId, passedIds, feedMap, upcomingIds, savedIds, mode, userLocation, onSelect, onPreviewChange }: { points: DiscoveryMapPoint[]; selectedId?: string; previewedId?: string; passedIds?: ReadonlySet<string>; feedMap?: boolean; upcomingIds?: readonly string[]; savedIds?: ReadonlySet<string>; mode: PinMode; userLocation?: GeoPoint | null; onSelect: (id: string) => void; onPreviewChange?: (id: string | undefined) => void }) {
  const now = useDiscoveryCoarseNow();
  const animated = useMemo(() => animatedPinIds(points.map(point => ({ id: point.id, attention: pointAttention(point, now) }))), [now, points]);
  return points.map(point => {
    const feedPin = feedMap ? feedPinState(point.id, { current: selectedId, upcoming: upcomingIds, passed: passedIds, saved: savedIds }) : null;
    const feedRole = feedPin?.role === "current" || feedPin?.role === "next" ? feedPin.role : undefined;
    return <PointMarker
      key={point.id} point={point} selected={selectedId === point.id} previewed={previewedId === point.id}
      // The next cards stay bright beside the feed, so their numbers read.
      dimmed={(Boolean(selectedId && selectedId !== point.id) && feedRole !== "next") || Boolean(passedIds?.has(point.id) && selectedId !== point.id)}
      feedRole={feedRole} feedNext={feedPin?.next} saved={feedPin?.saved} passed={feedPin?.role === "passed"}
      now={now} mode={mode} animated={animated.has(point.id)} onSelect={onSelect} onPreviewChange={onPreviewChange}
      distance={userLocation ? formatPinDistance(haversineKm(userLocation, { lat: point.latitude, lng: point.longitude })) : undefined}
    />;
  });
}

const ClusterMarker = memo(function ClusterMarker({ clusterId, count, lng, lat, liveCount, fromPrice, onActivate }: MapPinCluster & { onActivate: (clusterId: number) => void }) {
  const from = fromPrice === null ? null : fromPrice === 0 ? "Free" : "from " + formatDealPrice(fromPrice);
  return (
    <Marker longitude={lng} latitude={lat} anchor="center">
      <button type="button" className="pinpoint-map-cluster relative" aria-label={`Zoom to ${count} results` + (from ? ", " + from : "") + (liveCount ? `, ${liveCount} on now` : "")} onClick={event => { event.stopPropagation(); onActivate(clusterId); }}>
        {count}
        {liveCount ? <span aria-hidden="true" className="map-cluster-badge">{liveCount} on now</span> : null}
        {from ? <span aria-hidden="true" className="map-cluster-from">{from}</span> : null}
      </button>
    </Marker>
  );
});

export function DiscoveryMap({
  mapApiKey,
  place,
  points,
  selectedId,
  previewedId,
  passedIds,
  onSelect,
  onPreviewChange,
  categoryLabel,
  targetBounds,
  onBoundsChange, onUserLocation, userLocation, serverNow,
  searchQuery, selectedCard, onCloseSelection,
  initialCamera, onCameraChange, arrival = 0,
  feedMap = false, upcomingIds, savedIds, onAreaSearch, coveredBottom = 0,
  searchingWider = false, widenedSearch,
}: DiscoveryMapProps) {
  const ref = useRef<MapRef>(null);
  const pane = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const darkTheme = useDarkTheme();
  const mapStyle = useMapTilerStyle(mapApiKey, darkTheme);
  const [visibleBounds, setVisibleBounds] = useState(WORLD_BOUNDS);
  const [zoom, setZoom] = useState(() => zoomBucket(initialCamera?.zoom ?? (place ? 14 : 11)));
  const reducedMotion = useReducedMotion();
  const reportedBounds = useRef<string | null>(null);
  // Why the camera is moving, set when the move starts (see MoveIntent).
  const moveIntent = useRef<MoveIntent>("report");
  // The pin a visitor just clicked: its selection centres as before, instead of only revealing it.
  const clickedPin = useRef<string | null>(null);
  const feedMapRef = useRef(feedMap);
  useEffect(() => { feedMapRef.current = feedMap; }, [feedMap]);
  const onAreaSearchRef = useRef(onAreaSearch);
  useEffect(() => { onAreaSearchRef.current = onAreaSearch; }, [onAreaSearch]);
  const coveredRef = useRef(coveredBottom);
  useEffect(() => { coveredRef.current = coveredBottom; }, [coveredBottom]);
  // A live map resumes its camera instead of snapping back to the linked target.
  const positionedTarget = useRef(initialCamera && targetBounds ? formatViewportBbox(targetBounds) : null);
  const located = useRef(false);
  const positionedSelection = useRef<string | null>(null);
  const explicitlyPositioned = useRef(false);
  const locationCallback = useRef(onUserLocation);
  useEffect(() => { locationCallback.current = onUserLocation; }, [onUserLocation]);
  // Resuming is decided once: the stage stops offering a camera while the area changes under a live map.
  const [resumed] = useState(() => Boolean(initialCamera));
  const startup = useRef({ targetBounds, place, selectedId, searchQuery, reducedMotion, resumed });
  // A fresh, unlinked visit opens with a flight down onto the city.
  const intro = useMapIntro(!initialCamera && !targetBounds && shouldRequestInitialUserLocation({ initialCenter: place?.center, searchQuery, selectedListingId: selectedId }));
  const landingZoom = place ? 14 : 11;
  // The results list still needs a viewport when the map cannot report one.
  // Use the shared link/catalogue bounds, with the existing national viewport
  // as the final fallback; this does not create or infer a discovery place.
  useEffect(() => {
    if (mapApiKey && !failed) return;
    const fallback = boundsSchema.safeParse(targetBounds ?? place?.bounds ?? { west: 16, south: -35, east: 33, north: -22 });
    if (fallback.success) onBoundsChange?.(fallback.data);
  }, [mapApiKey, failed, targetBounds, place, onBoundsChange]);
  /** Reports where the camera is or, while the opening flight is in the air, where it will settle. */
  const updateCamera = useCallback((intent: MoveIntent = "report") => {
    const map = ref.current, landing = intro.landing(), live = map?.getBounds();
    const bounds = landing?.bounds ?? (live ? { west: live.getWest(), south: live.getSouth(), east: live.getEast(), north: live.getNorth() } : null);
    if (!map || !bounds) return;
    const parsed = boundsSchema.safeParse({ west: Math.max(-180, bounds.west), south: Math.max(-85, bounds.south), east: Math.min(180, bounds.east), north: Math.min(85, bounds.north) });
    if (!parsed.success) return;
    const visible = parsed.data;
    const center = landing?.camera ?? map.getCenter();
    const zoomLevel = landing?.camera.zoom ?? map.getZoom();
    reportedBounds.current = formatViewportBbox(visible);
    setVisibleBounds(visible);
    setZoom(zoomBucket(zoomLevel));
    onCameraChange?.({ lng: center.lng, lat: center.lat, zoom: zoomLevel });
    // Every drag, scroll or zoom reloads results for the area on screen. Following
    // the feed, or zooming out to a widened search's results, never does.
    if (intent === "widen" || (feedMapRef.current && intent === "quiet")) return;
    onBoundsChange?.(visible);
    // Beside the feed, a new area starts the feed again at its first card.
    if (feedMapRef.current && intent === "gesture") onAreaSearchRef.current?.();
  }, [intro, onBoundsChange, onCameraChange]);
  const selectPin = useCallback((id: string) => {
    clickedPin.current = id;
    onSelect(id);
  }, [onSelect]);
  // Runs after `loaded` commits because a reused map fires `load` before `ref`
  // attaches, and a new `onBoundsChange` means another environment took the map.
  const reportsOnReady = !targetBounds || resumed;
  useEffect(() => {
    if (loaded && reportsOnReady) updateCamera();
  }, [loaded, reportsOnReady, updateCamera]);
  const pins = useMemo(() => points.map(point => ({ ...point, coordinates: { lat: point.latitude, lng: point.longitude } })), [points]);
  // Beside the feed, the card on screen and the next ones stay out of clusters, so their badges always show.
  const feedKeptIds = useMemo(() => (feedMap ? [selectedId, ...(upcomingIds ?? []).slice(0, FEED_MAP_UPCOMING)].filter((id): id is string => Boolean(id)) : []), [feedMap, selectedId, upcomingIds]);
  const { clusters, singles, clusterMembers } = useMapPins(pins, visibleBounds, zoom, selectedId, pointSignals, feedKeptIds);
  const zoomToCluster = useCallback((clusterId: number) => {
    const bounds = boundsFromPoints(clusterMembers(clusterId));
    if (bounds) ref.current?.fitBounds(toMapBounds(bounds), { padding: 64, maxZoom: 15, duration: reducedMotion ? 0 : 400 });
  }, [clusterMembers, reducedMotion]);
  const fitResults = useCallback(() => {
    if (!ref.current) return;
    const container = ref.current.getMap().getContainer();
    const pane = container.closest<HTMLElement>("[data-discovery-map-body]");
    const sheetHeight = pane ? parseFloat(pane.style.getPropertyValue("--discovery-sheet-height")) : NaN;
    const bounds =
      boundsFromPoints(
        points.map((point) => ({ lat: point.latitude, lng: point.longitude })),
      ) ?? place?.bounds ?? { west: 16, south: -35, east: 33, north: -22 };
    if (bounds)
      ref.current.fitBounds(toMapBounds(bounds), {
        padding: {
          top: 64,
          right: 64,
          bottom:
            window.innerWidth < 1024
              ? Math.min(
                  Number.isFinite(sheetHeight) ? sheetHeight + 16 : 300,
                  Math.max(0, container.clientHeight - 128),
                )
              : 64,
          left: 64,
        },
        maxZoom: 15,
        duration: 0,
      });
  }, [points, place]);
  // An empty area was searched wider: zoom out once so the nearest results are on screen,
  // as ride apps do. Results already on screen (a background refresh) leave the camera alone.
  const handledWiden = useRef(initialCamera ? widenedSearch?.nonce ?? null : null);
  useEffect(() => {
    const map = ref.current;
    if (!loaded || !map || !widenedSearch || handledWiden.current === widenedSearch.nonce || points.length === 0) return;
    handledWiden.current = widenedSearch.nonce;
    const container = map.getMap().getContainer();
    const size = { width: container.clientWidth, height: container.clientHeight };
    const inset = { ...FEED_FOLLOW_INSET, bottom: FEED_FOLLOW_INSET.bottom + coveredRef.current };
    if (points.some(point => isInsideView(map.project([point.longitude, point.latitude]), size, inset))) return;
    const bounds = boundsFromPoints(points.map(point => ({ lat: point.latitude, lng: point.longitude })));
    if (!bounds) return;
    // Keep the spot the visitor was looking at in view too, so the jump makes sense.
    const center = map.getCenter();
    const withCenter = { west: Math.min(bounds.west, center.lng), east: Math.max(bounds.east, center.lng), south: Math.min(bounds.south, center.lat), north: Math.max(bounds.north, center.lat) };
    moveIntent.current = "widen";
    map.fitBounds(toMapBounds(withCenter), { padding: { top: 72, right: 64, bottom: 64 + coveredRef.current, left: 64 }, maxZoom: map.getZoom(), duration: reducedMotion ? 0 : 600 });
  }, [loaded, points, reducedMotion, widenedSearch]);
  useEffect(() => {
    if (!loaded || !ref.current || !targetBounds) return;
    const key = formatViewportBbox(targetBounds);
    if (key === positionedTarget.current) return;
    positionedTarget.current = key;
    if (key === reportedBounds.current) return;
    explicitlyPositioned.current = true;
    // A linked map opens on its area; a map already showing somewhere whooshes to a newly chosen one.
    if (reportedBounds.current === null) ref.current.fitBounds(toMapBounds(targetBounds), { padding: 0, duration: 0 });
    else whooshToBounds(ref.current, targetBounds, 0, Boolean(reducedMotion));
  }, [loaded, reducedMotion, targetBounds]);
  useEffect(() => {
    if (!loaded || located.current) return;
    located.current = true;
    if (!("geolocation" in navigator)) return;
    const initial = startup.current;
    const recenter = !initial.resumed && !initial.targetBounds && shouldRequestInitialUserLocation({ initialCenter: initial.place?.center, searchQuery: initial.searchQuery, selectedListingId: initial.selectedId });
    let disposed = false;
    const locate = () => navigator.geolocation.getCurrentPosition(position => {
      if (!disposed) locationCallback.current?.({ lat: position.coords.latitude, lng: position.coords.longitude });
      const map = ref.current;
      if (disposed || !recenter || explicitlyPositioned.current || !map) return;
      const city = { lng: position.coords.longitude, lat: position.coords.latitude, zoom: 11 };
      if (!intro.redirect(map, city)) map.easeTo({ center: [city.lng, city.lat], zoom: city.zoom, duration: initial.reducedMotion ? 0 : 500 });
    }, () => undefined, { enableHighAccuracy: false, maximumAge: 600000, timeout: 6000 });
    // A linked or resumed map never prompts; it only reads a location already shared with us.
    if (recenter) locate();
    else void navigator.permissions?.query({ name: "geolocation" }).then(status => { if (status.state === "granted" && !disposed) locate(); }, () => undefined);
    return () => { disposed = true; };
  }, [intro, loaded]);
  useEffect(() => {
    if (!selectedId) { positionedSelection.current = null; return; }
    const selected = points.find((point) => point.id === selectedId);
    if (loaded && selected && positionedSelection.current !== selectedId) {
      positionedSelection.current = selectedId;
      explicitlyPositioned.current = true;
      const map = ref.current;
      if (feedMapRef.current && map) {
        // Following the feed: a pin already on screen stays put. A clicked pin still centres.
        const clicked = clickedPin.current === selectedId;
        clickedPin.current = null;
        const container = map.getMap().getContainer();
        const covered = coveredRef.current;
        if (!clicked && isInsideView(map.project([selected.longitude, selected.latitude]), { width: container.clientWidth, height: container.clientHeight }, { ...FEED_FOLLOW_INSET, bottom: FEED_FOLLOW_INSET.bottom + covered })) return;
        moveIntent.current = "quiet";
      }
      const covered = feedMapRef.current ? coveredRef.current : 0;
      ref.current?.easeTo({
        center: [selected.longitude, selected.latitude],
        ...(covered > 0 ? { offset: [0, -covered / 2] as [number, number] } : {}),
        duration: reducedMotion ? 0 : 250,
      });
    }
  }, [loaded, points, selectedId, reducedMotion]);
  // Last, so a camera command from the same render, such as a newly chosen location, goes first.
  useArrivalFlight(intro, ref, loaded, arrival, Boolean(reducedMotion));
  const selectedPoint = points.find(point => point.id === selectedId);
  // Beside the feed on desktop, pointing at another pin previews it; the card on screen needs none.
  const desktop = useDesktopDiscovery();
  const hoveredPoint = feedMap && desktop && previewedId && previewedId !== selectedId ? points.find(point => point.id === previewedId) : undefined;
  const directions = selectedPoint ? () => {
    const url = buildExternalDirectionsUrl({ destination: { lat: selectedPoint.latitude, lng: selectedPoint.longitude }, label: selectedPoint.title, userAgent: navigator.userAgent, platform: navigator.platform });
    if (url.startsWith("geo:")) window.location.href = url;
    else window.open(url, "_blank", "noopener,noreferrer");
  } : undefined;
  if (!mapApiKey || failed)
    return (
      <div
        role="alert"
        className="flex h-full items-center justify-center bg-muted p-6"
      >
        <div className="max-w-sm rounded-xl border border-status-warning-border bg-status-warning-surface p-5 text-sm text-status-warning-text">
          <p className="font-semibold">
            {failed
              ? "The map didn’t load."
              : "The map isn’t available right now."}
          </p>
          <p className="mt-2 text-muted-foreground">
            You can still browse {categoryLabel.toLowerCase()} in the list.
          </p>
        </div>
      </div>
    );
  if (!mapStyle) return <div className="h-full min-h-0 bg-muted" data-slot="category-map" />;
  const timedLayer = <>
    <PointMarkers points={singles} selectedId={selectedId} previewedId={previewedId} passedIds={passedIds} feedMap={feedMap} upcomingIds={upcomingIds} savedIds={savedIds} mode={PIN_MODES[markerDisplayMode(zoom)]} userLocation={userLocation} onSelect={selectPin} onPreviewChange={onPreviewChange} />
    {hoveredPoint ? <Popup latitude={hoveredPoint.latitude} longitude={hoveredPoint.longitude} anchor="bottom" offset={52} closeButton={false} closeOnClick={false} className="pinpoint-map-popup pointer-events-none" maxWidth="19rem"><PointPreview point={hoveredPoint} /></Popup> : null}
    {selectedPoint && selectedCard ? <Popup latitude={selectedPoint.latitude} longitude={selectedPoint.longitude} maxWidth="none" offset={38} closeButton={false} closeOnClick={false} onClose={onCloseSelection} className={styles.popup}><div className={styles.popupCard}>{selectedCard}</div></Popup> : null}
  </>;
  return (
    <div ref={pane} className="relative h-full min-h-0" data-slot="category-map">
      <Map
        ref={ref}
        initialViewState={initialCamera ? {
          latitude: initialCamera.lat,
          longitude: initialCamera.lng,
          zoom: initialCamera.zoom,
        } : {
          latitude: place?.center.lat ?? -26.2041,
          longitude: place?.center.lng ?? 28.0473,
          zoom: intro.startZoom(landingZoom),
        }}
        mapStyle={mapStyle}
        workerUrl={"/maplibre/" + mapLibreVersion + "/maplibre-gl-worker.mjs"}
        style={{ width: "100%", height: "100%" }}
        attributionControl={{ compact: true }}
        dragRotate={false}
        pitchWithRotate={false}
        reuseMaps
        onLoad={() => {
          // Started here, before any effect can move the camera, so a location
          // that arrives early steers the flight instead of being overridden.
          // Only a fresh map plays it, and a fresh map's ref is attached by now.
          const camera = { lng: place?.center.lng ?? 28.0473, lat: place?.center.lat ?? -26.2041, zoom: landingZoom };
          if (ref.current) intro.start(ref.current, camera);
          setLoaded(true);
        }}
        // A map handed over while its tiles are still loading never gets `load`:
        // react-map-gl waits for a `style.load` that already happened.
        onIdle={() => { if (!loaded) setLoaded(true); }}
        onMove={(event: ViewStateChangeEvent) => {
          const next = zoomBucket(event.viewState.zoom);
          if (next !== zoom) startTransition(() => setZoom(next));
        }}
        onMoveEnd={() => {
          const settled = ref.current ? intro.settle(ref.current) : "report";
          if (settled === "handover") return;
          pane.current?.toggleAttribute("data-map-moving", false);
          const intent = moveIntent.current;
          moveIntent.current = "report";
          if (settled === "report") updateCamera(intent);
        }}
        onMoveStart={event => {
          pane.current?.toggleAttribute("data-map-moving", true);
          if (!event.originalEvent) return;
          explicitlyPositioned.current = true;
          moveIntent.current = "gesture";
        }}
        onError={() => {
          if (!loaded) setFailed(true);
        }}
      >
        {userLocation ? <Marker latitude={userLocation.lat} longitude={userLocation.lng} anchor="center"><span role="img" aria-label="Your location" className="map-user-location" /></Marker> : null}
        {clusters.map(cluster => <ClusterMarker key={`cluster-${cluster.clusterId}`} {...cluster} onActivate={zoomToCluster} />)}
        {serverNow ? <DiscoveryClock serverNow={serverNow}>{timedLayer}</DiscoveryClock> : timedLayer}
      </Map>
      {categoryLabel === "Specials" ? <div aria-label="Special marker ring legend" className="absolute bottom-[calc(var(--discovery-sheet-height,0px)+1rem)] left-4 z-10 flex flex-wrap items-center gap-3 rounded-full border border-border bg-panel px-4 py-2 text-xs shadow-sm lg:bottom-4"><strong>Ring = time left</strong><span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-status-error-text" />&lt; 1h</span><span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-gold" />&lt; 3h</span><span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-forest" />later</span></div> : null}
      <AreaSearchStatus searching={searchingWider} widened={widenedSearch} noun={categoryLabel.toLowerCase()} />
      {feedMap ? <div className={cn("absolute left-4 z-10 hidden lg:block", categoryLabel === "Specials" ? "bottom-16" : "bottom-4")}><FeedMapKey /></div> : null}
      <MapControls className="absolute top-4 z-[var(--z-controls)]"
        onZoomIn={() => { moveIntent.current = "gesture"; ref.current?.zoomIn({ duration: reducedMotion ? 0 : 220 }); }}
        onZoomOut={() => { moveIntent.current = "gesture"; ref.current?.zoomOut({ duration: reducedMotion ? 0 : 220 }); }}
        onLocate={coordinates => { locationCallback.current?.(coordinates); moveIntent.current = "gesture"; ref.current?.flyTo(locateFlight(coordinates, Boolean(reducedMotion))); }}
        onFitResults={() => { moveIntent.current = "quiet"; fitResults(); }}
        onDirections={directions} directionsLabel="Directions to selected special"
      />
    </div>
  );
}
