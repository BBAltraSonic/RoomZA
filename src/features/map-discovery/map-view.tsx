"use client";
import { useRouter } from "next/navigation";
import { authPathForRedirect } from "@/lib/redirects";

import { ContactActions } from "@/features/guest-contact/contact-actions";
import type { PublicContact } from "@/features/guest-contact/schema";


import Image from "next/image";
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import MapLibreMap, {
  Layer,
  Marker,
  Popup,
  Source,
  type MapRef,
  type ViewStateChangeEvent,
} from "react-map-gl/maplibre";
import mapLibrePackage from "maplibre-gl/package.json";
const mapLibreVersion = mapLibrePackage.version;
import {
  ArrowRight,
  Armchair,
  Bath,
  BedDouble,
  CarFront,
  Heart,
  MessageSquare,
  Share2,
  X,
} from "lucide-react";

import { isNewListing } from "@/features/listings/listing-freshness";
import { FEED_FOLLOW_INSET, FEED_MAP_UPCOMING, feedPinState, isInsideView, type MoveIntent } from "@/features/swipe-feed/feed-map";
import { FeedMapKey } from "@/features/swipe-feed/feed-map-ui";
import { AreaSearchStatus } from "./area-search-status";
import type { PresenceBadge } from "@/features/presence/presence-status";
import {
  selectLandlordTrustSignals,
  type LandlordTrustSummary,
} from "@/features/trust/landlord-signals";
import { useMapTilerStyle } from "@/lib/map-dark-style";
import { areaLookupKey, cachedAreaFeature, lookupAreaFeature } from "./lib/area-lookup";
import { useDarkTheme } from "@/lib/use-dark-theme";
import { cn, formatPrice } from "@/lib/utils";

import { MapLoadingSkeleton } from "./discovery-loading";
import { useFavorites } from "./hooks/use-favorites";
import { useReducedMotion } from "motion/react";
import { useArrivalFlight, useMapIntro } from "./hooks/use-map-intro";
import { locateFlight, whooshFlight, whooshToBounds } from "./lib/map-intro";
import { useMapPins, type MapPinCluster, type PinSignals } from "./hooks/use-map-pins";
import type { ListingLiveActivity } from "./live-activity";
import { haversineKm } from "./lib/distance";
import { buildExternalDirectionsUrl } from "./lib/external-directions";
import { buildListingShareUrl, shareListing } from "./lib/listing-share";
import {
  boundsFromPoints,
  createRadiusFeature,
  toMapBounds,
} from "./lib/map-geometry";
import { zoomBucket } from "./lib/marker-window";
import { animatedPinIds, belowNearbyPercents, formatPinDistance, viewingNowLabel } from "./lib/pin-content";
import { buildQuickFilterCameraPlan, discoveryCameraPadding } from "./lib/quick-filter-camera";
import { shouldRequestInitialUserLocation } from "./lib/search-recenter";
import type { GeoPoint, MapSearchTarget, ViewportBounds } from "./lib/types";
import type { WidenedSearch } from "./lib/widen-search";
import {
  markerDisplayMode,
  resolveLocationViewportContext,
  type ViewportContext,
} from "./lib/viewport-context";
import { MapControls } from "./map-controls";
import { ListingMarker } from "./mobile/listing-marker";

type ListingPin = {
  publicContact?: PublicContact | null;
  id: string;
  title: string;
  area: string;
  price: string;
  fullPrice?: string;
  coordinates: GeoPoint;
  imageUrl?: string | null;
  imageUrls?: string[] | null;
  bedrooms?: number | string | null;
  bathrooms?: number | string | null;
  createdAt?: string | null;
  availabilityDate?: string | null;
  listingType?: "rent" | "sale";
  parkingCount?: number | null;
  propertyType?: string | null;
  furnished?: boolean;
  landlordTrust?: LandlordTrustSummary | null;
  landlordPresence?: PresenceBadge;
  liveTourId?: string | null;
  hasInstantViewing?: boolean;
  priceValue?: number;
  liveActivity?: ListingLiveActivity;
};

/** Pins carry no live or instant state: viewings are booked from the landlord's calendar. */
const listingSignals = (listing: ListingPin): PinSignals => ({
  live: false,
  price: listing.priceValue,
});

const PIN_DISPLAY_MODE = { density: "dot", prices: "price", details: "details" } as const;

export type ClusterPreviewPayload = {
  listingIds: string[];
  count: number;
  bounds: ViewportBounds;
};

type RecenterTarget = GeoPoint & {
  nonce: number;
};

export type MapViewProps = {
  mapApiKey?: string;
  listings: ListingPin[];
  selectedListingId?: string;
  previewedListingId?: string;
  onSelectListing?: (listingId: string) => void;
  onPreviewListingChange?: (listingId?: string) => void;
  onViewListing?: (listingId: string) => void;
  onBoundsChange?: (bounds: ViewportBounds) => void;
  initialCenter?: GeoPoint;
  searchQuery?: string;
  searchTarget?: MapSearchTarget | null;
  mobileBottomPadding?: number;
  onViewportContextChange?: (context: ViewportContext) => void;
  onClusterPreview?: (preview: ClusterPreviewPayload) => void;
  children?: React.ReactNode;
  recenterTarget?: RecenterTarget | null;
  fitListingsRequest?: { nonce: number } | null;
  clusterFitRequest?: { bounds: ViewportBounds; nonce: number } | null;
  detailOpen?: boolean;
  detailPanelExpanded?: boolean;
  /** Set when the map is already live, so the camera continues from where it was. */
  initialCamera?: MapCamera | null;
  onCameraChange?: (camera: MapCamera) => void;
  /** Changes each time the visitor arrives from another environment, which replays the opening flight. */
  arrival?: number;
  /** The visitor's real position: distances on pins are only ever measured from here. */
  userLocation?: GeoPoint | null;
  onUserLocation?: (location: GeoPoint) => void;
  /** Passed in the swipe feed this session: these pins stay, dimmed (swipe-feed requirement 3.5). */
  passedListingIds?: ReadonlySet<string>;
  /**
   * The map beside the feed (SWIPE_FEED_MAP): `selectedListingId` is the card on
   * screen. Following the feed pans only when its pin is off screen and never
   * reloads results; moving the map reloads them and starts the feed again.
   */
  feedMap?: boolean;
  /** The feed's next cards, numbered on their pins. */
  upcomingListingIds?: readonly string[];
  /** Favourites and saves on this device, shown with a heart. */
  savedListingIds?: ReadonlySet<string>;
  /** Beside the feed, the map moved to a new area; the new bounds were already reported. */
  onAreaSearch?: () => void;
  /** The area on screen was empty and a wider one is being searched. */
  searchingWider?: boolean;
  /** The area on screen was empty; results come from this wider area, and the map zooms out to them once. */
  widenedSearch?: WidenedSearch | null;
};

export type MapCamera = { lng: number; lat: number; zoom: number };

const DEFAULT_CENTER = { lat: -26.2041, lng: 28.0473 };
const USER_CITY_ZOOM = 11;
const RECENTER_ZOOM = 14;
const WORLD_BOUNDS: ViewportBounds = { west: -180, south: -85, east: 180, north: 85 };

function isDesktopSubscribe(onChange: () => void) {
  const media = window.matchMedia("(min-width: 1024px)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function mapBounds(map: MapRef): ViewportBounds {
  const bounds = map.getBounds();
  if (!bounds) return WORLD_BOUNDS;
  return {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  };
}

function PropertyMapPreview({
  listing,
  onClose,
  onView,
}: {
  listing: ListingPin;
  onClose: () => void;
  onView: () => void;
}) {
  const [shareStatus, setShareStatus] = useState("");
  const { isFavorite, toggleFavorite, authenticated } = useFavorites();
  const router = useRouter();
  const saved = isFavorite(listing.id);
  const trustSignals = selectLandlordTrustSignals(listing.landlordTrust);
  const verifiedSignal = trustSignals.find((signal) => signal.kind !== "response_time");
  const responseSignal = trustSignals.find((signal) => signal.kind === "response_time");
  const availabilityLabel = (() => {
    if (!listing.availabilityDate) return null;
    const date = new Date(listing.availabilityDate);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short" }).format(date);
  })();

  const handleShare = async () => {
    const outcome = await shareListing({
      title: listing.title,
      text: listing.area,
      url: buildListingShareUrl(window.location.origin, listing.id),
    });
    setShareStatus(
      outcome === "shared"
        ? "Property shared"
        : outcome === "copied"
          ? "Property link copied"
          : outcome === "manual-copy-required"
            ? "Copy this property from its details page"
            : "",
    );
  };

  const handleMessage = () => {
    const path = `/listing/${encodeURIComponent(listing.id)}?intent=message`;
    router.push(authenticated ? path : authPathForRedirect(path));
  };

  return (
    <article className="w-[min(22rem,calc(100vw-3rem))] bg-panel text-ink">
      <div className="relative aspect-[16/7.2] w-full overflow-hidden bg-muted">
        {listing.imageUrl ? (
          <Image
            src={listing.imageUrl}
            alt={`${listing.title} in ${listing.area}`}
            fill
            sizes="320px"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-muted text-sm font-medium text-muted-foreground">
            Photo coming soon
          </div>
        )}
        {isNewListing(listing.createdAt) ? (
          <span className="absolute left-3 top-3 rounded-full bg-forest px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-primary-foreground shadow-[var(--elevation-1)]">
            New
          </span>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close property preview"
          className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-full border border-border/60 bg-panel/95 text-ink shadow-[var(--elevation-1)] hover:bg-panel hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-4 pb-2.5 pt-3">
        <div className="min-w-0">
          <p className="flex items-baseline gap-1 text-xl font-extrabold tracking-tight text-forest">
            {listing.fullPrice ?? listing.price}
            {listing.listingType !== "sale" ? (
              <span className="text-[0.6875rem] font-medium tracking-normal text-muted-foreground">/ month</span>
            ) : null}
          </p>
          <h2 className="mt-0.5 truncate text-base font-bold">{listing.title}</h2>
          <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{listing.area}</p>
        </div>

        {verifiedSignal || responseSignal || availabilityLabel ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {verifiedSignal ? (
              <span className="rounded-full bg-forest/10 px-1.5 py-0.5 text-[0.625rem] font-semibold text-forest">
                {verifiedSignal.label}
              </span>
            ) : null}
            {responseSignal ? (
              <span className="rounded-full bg-forest/10 px-1.5 py-0.5 text-[0.625rem] font-semibold text-forest">
                {responseSignal.label}
              </span>
            ) : null}
            {availabilityLabel ? (
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.625rem] font-semibold text-muted-foreground">
                From {availabilityLabel}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-border/60 py-2 text-[13px] text-muted-foreground">
          {listing.bedrooms != null ? (
            <span className="inline-flex items-center gap-1.5">
              <BedDouble className="size-3.5" aria-hidden="true" />
              {listing.bedrooms} bed
            </span>
          ) : null}
          {listing.bathrooms != null ? (
            <span className="inline-flex items-center gap-1.5">
              <Bath className="size-3.5" aria-hidden="true" />
              {listing.bathrooms} bath
            </span>
          ) : null}
          {listing.parkingCount ? (
            <span className="inline-flex items-center gap-1.5">
              <CarFront className="size-3.5" aria-hidden="true" />
              {listing.parkingCount} parking
            </span>
          ) : null}
          {listing.furnished ? (
            <span className="inline-flex items-center gap-1.5">
              <Armchair className="size-3.5" aria-hidden="true" />
              Furnished
            </span>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onView}
          className="mt-2.5 flex min-h-10 w-full items-center justify-center rounded-full bg-forest px-4 text-sm font-semibold text-primary-foreground shadow-[var(--elevation-1)] hover:bg-forest/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          View details
        </button>

        <ContactActions contact={listing.publicContact} title={listing.title} />
        <div className="mt-1.5 grid grid-cols-4 gap-1" aria-label="Property actions">
          <button
            type="button"
            onClick={() => {
              void toggleFavorite(listing.id, { listingType: listing.listingType ?? "rent" });
            }}
            aria-pressed={saved}
            className="flex min-h-10 flex-col items-center justify-center gap-1 rounded-lg text-[0.625rem] font-semibold text-muted-foreground hover:bg-warm-surface hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Heart className={cn("size-4", saved && "fill-selection text-brand-ink")} aria-hidden="true" />
            {saved ? "Saved" : "Save"}
          </button>
          <button
            type="button"
            onClick={handleMessage}
            className="flex min-h-10 flex-col items-center justify-center gap-1 rounded-lg text-[0.625rem] font-semibold text-muted-foreground hover:bg-warm-surface hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MessageSquare className="size-4" aria-hidden="true" />
            {authenticated ? "Message" : "Sign in to chat"}
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="flex min-h-10 flex-col items-center justify-center gap-1 rounded-lg text-[0.625rem] font-semibold text-muted-foreground hover:bg-warm-surface hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Share2 className="size-4" aria-hidden="true" />
            Share
          </button>
          <button
            type="button"
            onClick={onView}
            className="flex min-h-10 flex-col items-center justify-center gap-1 rounded-lg text-[0.625rem] font-semibold text-muted-foreground hover:bg-warm-surface hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            Details
          </button>
        </div>
        <p className="sr-only" role="status" aria-live="polite">{shareStatus}</p>
      </div>
    </article>
  );
}

/** A glance at a pin beside the feed: photo, title and price, and what a click does. */
function FeedPinPreview({ listing }: { listing: ListingPin }) {
  const image = listing.imageUrl ?? listing.imageUrls?.[0] ?? null;
  return (
    <div data-slot="feed-pin-preview" className="flex w-72 gap-3 p-2.5 text-left">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
        {image ? <Image src={image} alt="" fill sizes="80px" className="object-cover" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold leading-tight text-ink">{listing.title}</p>
        <p className="mt-0.5 text-sm font-extrabold text-ink">{listing.fullPrice ?? listing.price}</p>
        <p className="mt-1 text-xs text-muted-foreground">Click to show it in the feed</p>
      </div>
    </div>
  );
}

type ListingPinMarkerProps = {
  listing: ListingPin;
  selected: boolean;
  previewed: boolean;
  dimmed: boolean;
  passed: boolean;
  displayMode: "dot" | "price" | "details";
  animated: boolean;
  distance?: string;
  belowNearbyPercent?: number;
  feedRole?: "current" | "next";
  feedNext?: number;
  saved?: boolean;
  onSelect?: (listingId: string) => void;
  onPreview?: (listingId?: string) => void;
};

/** Memoised so selecting or hovering one pin re-renders that pin, not all of them. */
const ListingPinMarker = memo(function ListingPinMarker({ listing, selected, previewed, dimmed, passed, displayMode, animated, distance, belowNearbyPercent, feedRole, feedNext, saved, onSelect, onPreview }: ListingPinMarkerProps) {
  return (
    <Marker longitude={listing.coordinates.lng} latitude={listing.coordinates.lat} anchor="bottom">
      <ListingMarker
        title={listing.title}
        area={listing.area}
        price={listing.price}
        selected={selected}
        previewed={previewed}
        dimmed={dimmed}
        passed={passed}
        displayMode={displayMode}
        animated={animated}
        pulseKey={listing.id}
        beds={typeof listing.bedrooms === "number" ? listing.bedrooms : undefined}
        distance={distance}
        belowNearbyPercent={belowNearbyPercent}
        viewingLabel={viewingNowLabel(listing.liveActivity?.viewingNow)}
        isNew={isNewListing(listing.createdAt)}
        feedRole={feedRole}
        feedNext={feedNext}
        saved={saved}
        onActivate={() => onSelect?.(listing.id)}
        onPreviewChange={(next) => onPreview?.(next ? listing.id : undefined)}
      />
    </Marker>
  );
});

const ClusterPinMarker = memo(function ClusterPinMarker({ clusterId, count, lng, lat, liveCount, fromPrice, onActivate }: MapPinCluster & {
  onActivate: (clusterId: number, count: number) => void;
}) {
  const from = fromPrice === null ? null : `from ${formatPrice(fromPrice)}`;
  return (
    <Marker longitude={lng} latitude={lat} anchor="center">
      <button
        type="button"
        className="pinpoint-map-cluster relative"
        aria-label={`Preview ${count} homes${from ? `, ${from}` : ""}${liveCount ? `, ${liveCount} live now` : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          onActivate(clusterId, count);
        }}
      >
        {count}
        {liveCount ? <span aria-hidden="true" className="map-cluster-badge">{liveCount} live</span> : null}
        {from ? <span aria-hidden="true" className="map-cluster-from">{from}</span> : null}
      </button>
    </Marker>
  );
});

export function MapView({
  mapApiKey,
  listings,
  selectedListingId,
  previewedListingId,
  onSelectListing,
  onPreviewListingChange,
  onViewListing,
  onBoundsChange,
  initialCenter,
  searchQuery,
  searchTarget,
  mobileBottomPadding = 0,
  onViewportContextChange,
  onClusterPreview,
  recenterTarget,
  fitListingsRequest,
  clusterFitRequest,
  detailOpen,
  detailPanelExpanded,
  initialCamera,
  onCameraChange,
  arrival = 0,
  userLocation,
  onUserLocation,
  passedListingIds,
  feedMap = false,
  upcomingListingIds,
  savedListingIds,
  onAreaSearch,
  searchingWider = false,
  widenedSearch,
  children,
}: MapViewProps) {
  const mapRef = useRef<MapRef | null>(null);
  const paneRef = useRef<HTMLDivElement | null>(null);
  const cameraDebounceRef = useRef<number | null>(null);
  const reverseControllerRef = useRef<AbortController | null>(null);
  const areaKeyRef = useRef<string | null>(null);
  const hasEvaluatedInitialUserCenterRef = useRef(Boolean(initialCamera));
  // A fresh, unlinked visit opens with a flight down onto the city.
  const reducedMotion = useReducedMotion();
  const intro = useMapIntro(!initialCamera && !searchTarget && shouldRequestInitialUserLocation({ initialCenter, searchQuery, selectedListingId }));
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [zoom, setZoom] = useState(() => zoomBucket(initialCamera?.zoom ?? (initialCenter ? 14 : 11)));
  const [viewportBounds, setViewportBounds] = useState<ViewportBounds>(WORLD_BOUNDS);
  const isDesktop = useSyncExternalStore(isDesktopSubscribe, () => window.matchMedia("(min-width: 1024px)").matches, () => true);
  const darkTheme = useDarkTheme();
  const mapStyle = useMapTilerStyle(mapApiKey, darkTheme);
  // Why the camera is moving, set when the move starts (see MoveIntent).
  const moveIntentRef = useRef<MoveIntent>("report");
  // The pin a visitor just clicked: its selection flies in, as before, instead of only revealing it.
  const clickedPinRef = useRef<string | null>(null);
  const feedMapRef = useRef(feedMap);
  useLayoutEffect(() => { feedMapRef.current = feedMap; }, [feedMap]);
  const onAreaSearchRef = useRef(onAreaSearch);
  useLayoutEffect(() => { onAreaSearchRef.current = onAreaSearch; }, [onAreaSearch]);

  const listingById = useMemo(
    () => new globalThis.Map(listings.map((listing) => [listing.id, listing])),
    [listings],
  );
  const selectedListing = selectedListingId ? listingById.get(selectedListingId) : undefined;
  const selectedCoordinates = selectedListing?.coordinates;
  // Beside the feed, pointing at another pin previews it; the card on screen needs no preview.
  const hoveredListing = previewedListingId && previewedListingId !== selectedListingId ? listingById.get(previewedListingId) : undefined;

  // Beside the feed, the card on screen and the next ones stay out of clusters, so their badges always show.
  const feedKeptIds = useMemo(() => (feedMap ? [selectedListingId, ...(upcomingListingIds ?? []).slice(0, FEED_MAP_UPCOMING)].filter((id): id is string => Boolean(id)) : []), [feedMap, selectedListingId, upcomingListingIds]);
  const { clusters, singles, clusterMembers } = useMapPins(listings, viewportBounds, zoom, selectedListingId, listingSignals, feedKeptIds);
  const pinDisplayMode = PIN_DISPLAY_MODE[markerDisplayMode(zoom)];
  const belowNearby = useMemo(() => belowNearbyPercents(listings, {
    group: (listing) => `${listing.listingType}:${listing.bedrooms}`,
    price: (listing) => listing.priceValue,
  }), [listings]);
  const animatedPins = useMemo(() => animatedPinIds(singles.map((listing) => ({
    id: listing.id,
    attention: 0,
  }))), [singles]);
  const selectedRadius = useMemo(
    () => selectedCoordinates ? createRadiusFeature(selectedCoordinates, 800) : null,
    [selectedCoordinates],
  );

  // Camera commands read these when they run. As effect dependencies, a sheet
  // settling would replay the last search or selection and pull the map back.
  const layoutRef = useRef({ isDesktop, mobileBottomPadding });
  useLayoutEffect(() => {
    layoutRef.current = { isDesktop, mobileBottomPadding };
  }, [isDesktop, mobileBottomPadding]);
  const cameraPadding = useCallback(() => discoveryCameraPadding(
    layoutRef.current.isDesktop,
    layoutRef.current.mobileBottomPadding,
    mapRef.current?.getMap().getContainer().clientHeight,
  ), []);

  /** Reports where the camera is or, while the opening flight is in the air, where it will settle. */
  const emitCameraState = useCallback((intent: MoveIntent = "report") => {
    const map = mapRef.current;
    if (!map) return;
    const landing = intro.landing();
    const nextBounds = landing?.bounds ?? mapBounds(map);
    const nextCenter = landing?.camera ?? map.getCenter();
    const nextZoom = landing?.camera.zoom ?? map.getZoom();
    setViewportBounds(nextBounds);
    setZoom(zoomBucket(nextZoom));
    onCameraChange?.({ lng: nextCenter.lng, lat: nextCenter.lat, zoom: nextZoom });
    // Every drag, scroll or zoom reloads results for the area on screen. Following
    // the feed, or zooming out to a widened search's results, never does.
    const holding = intent === "widen" || (feedMapRef.current && intent === "quiet");
    // Beside the feed, a new area starts the feed again at its first card.
    const restartsFeed = feedMapRef.current && intent === "gesture";

    if (cameraDebounceRef.current) window.clearTimeout(cameraDebounceRef.current);
    cameraDebounceRef.current = window.setTimeout(() => {
      if (!holding) onBoundsChange?.(nextBounds);
      if (restartsFeed) onAreaSearchRef.current?.();
      if (!onViewportContextChange || !mapApiKey) {
        onViewportContextChange?.(resolveLocationViewportContext(Math.round(nextZoom)));
        return;
      }

      // Same grid cell and label detail as the last answer: nothing to look up.
      const center = { lat: nextCenter.lat, lng: nextCenter.lng };
      const areaKey = areaLookupKey(center, nextZoom);
      if (areaKey === areaKeyRef.current) return;
      reverseControllerRef.current?.abort();
      const cached = cachedAreaFeature(areaKey);
      if (cached !== undefined) {
        areaKeyRef.current = areaKey;
        onViewportContextChange(resolveLocationViewportContext(Math.round(nextZoom), cached ?? undefined));
        return;
      }
      const controller = new AbortController();
      reverseControllerRef.current = controller;
      lookupAreaFeature({ apiKey: mapApiKey, center, zoom: nextZoom, signal: controller.signal }).then((feature) => {
        areaKeyRef.current = areaKey;
        onViewportContextChange(resolveLocationViewportContext(Math.round(nextZoom), feature ?? undefined));
      }).catch(() => {
        // Keep showing the last area rather than a vague fallback; the next
        // camera move retries because the key was not recorded.
      });
    }, 250);
  }, [intro, mapApiKey, onBoundsChange, onCameraChange, onViewportContextChange]);

  // A new listener (another page took the shared map) needs the current area once.
  useEffect(() => { areaKeyRef.current = null; }, [onViewportContextChange]);

  useEffect(() => () => {
    if (cameraDebounceRef.current) window.clearTimeout(cameraDebounceRef.current);
    reverseControllerRef.current?.abort();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    const frame = window.requestAnimationFrame(() => {
      map.resize();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [detailPanelExpanded, mapLoaded]);

  useEffect(() => {
    if (!mapLoaded || hasEvaluatedInitialUserCenterRef.current) return;
    hasEvaluatedInitialUserCenterRef.current = true;
    if (
      !shouldRequestInitialUserLocation({ initialCenter, searchQuery, selectedListingId }) ||
      !("geolocation" in navigator)
    ) return;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const map = mapRef.current;
        if (!map) return;
        const city = { lng: position.coords.longitude, lat: position.coords.latitude, zoom: USER_CITY_ZOOM };
        if (intro.redirect(map, city)) return;
        map.easeTo({
          center: [city.lng, city.lat],
          zoom: city.zoom,
          duration: 500,
        });
      },
      () => undefined,
      { enableHighAccuracy: false, maximumAge: 10 * 60 * 1000, timeout: 6000 },
    );
  }, [initialCenter, intro, mapLoaded, searchQuery, selectedListingId]);

  // A remounted map resumes its camera, so earlier commands must not replay.
  const handledSearch = useRef(initialCamera ? searchTarget : null);
  const handledSelection = useRef(initialCamera ? selectedListingId : undefined);
  const handledFit = useRef(initialCamera ? fitListingsRequest : null);
  const handledClusterFit = useRef(initialCamera ? clusterFitRequest : null);
  const handledRecenter = useRef(initialCamera ? recenterTarget : null);

  useEffect(() => {
    if (!mapLoaded || !searchTarget || handledSearch.current === searchTarget) return;
    handledSearch.current = searchTarget;
    const map = mapRef.current;
    if (!map) return;
    // A chosen location or search result arrives with the same whoosh as the opening flight.
    if (searchTarget.bounds) {
      whooshToBounds(map, searchTarget.bounds, cameraPadding(), Boolean(reducedMotion));
      return;
    }
    map.flyTo(whooshFlight<[number, number]>([searchTarget.center.lng, searchTarget.center.lat], RECENTER_ZOOM, Boolean(reducedMotion)));
  }, [cameraPadding, mapLoaded, reducedMotion, searchTarget]);

  useEffect(() => {
    if (!selectedListingId) handledSelection.current = undefined;
    if (!mapLoaded || !selectedCoordinates || handledSelection.current === selectedListingId) return;
    handledSelection.current = selectedListingId;
    const map = mapRef.current;
    if (!map) return;
    if (feedMapRef.current) {
      // Following the feed: a pin already on screen stays put, and one off screen
      // pans in without zooming. A clicked pin still flies in as before.
      const clicked = clickedPinRef.current === selectedListingId;
      clickedPinRef.current = null;
      moveIntentRef.current = "quiet";
      if (!clicked) {
        const container = map.getMap().getContainer();
        const point = map.project([selectedCoordinates.lng, selectedCoordinates.lat]);
        // On phones the card row covers the bottom of the map: a pin under it is off screen.
        const covered = layoutRef.current.isDesktop ? 0 : layoutRef.current.mobileBottomPadding;
        if (isInsideView(point, { width: container.clientWidth, height: container.clientHeight }, { ...FEED_FOLLOW_INSET, bottom: FEED_FOLLOW_INSET.bottom + covered })) {
          moveIntentRef.current = "report";
          return;
        }
        map.easeTo({ center: [selectedCoordinates.lng, selectedCoordinates.lat], ...(covered > 0 ? { offset: [0, -covered / 2] as [number, number] } : {}), duration: reducedMotion ? 0 : 450 });
        return;
      }
    }
    const { isDesktop: desktop, mobileBottomPadding: bottomPadding } = layoutRef.current;
    map.easeTo({
      center: [selectedCoordinates.lng, selectedCoordinates.lat],
      zoom: Math.max(12, map.getZoom()),
      offset: desktop
        ? [0, 150]
        : bottomPadding > 0
          ? [0, -Math.min(180, bottomPadding * 0.35)]
          : [0, 0],
      duration: 450,
    });
  }, [mapLoaded, reducedMotion, selectedCoordinates, selectedListingId]);

  const selectPin = useCallback((listingId: string) => {
    clickedPinRef.current = listingId;
    onSelectListing?.(listingId);
  }, [onSelectListing]);

  // An empty area was searched wider: zoom out once so the nearest results are on screen,
  // as ride apps do. Results already on screen (a background refresh) leave the camera alone.
  const handledWiden = useRef(initialCamera ? widenedSearch?.nonce ?? null : null);
  useEffect(() => {
    if (!mapLoaded || !widenedSearch || handledWiden.current === widenedSearch.nonce) return;
    const map = mapRef.current;
    if (!map || listings.length === 0) return;
    handledWiden.current = widenedSearch.nonce;
    const container = map.getMap().getContainer();
    const size = { width: container.clientWidth, height: container.clientHeight };
    const covered = layoutRef.current.isDesktop ? 0 : layoutRef.current.mobileBottomPadding;
    const inset = { ...FEED_FOLLOW_INSET, bottom: FEED_FOLLOW_INSET.bottom + covered };
    if (listings.some((listing) => isInsideView(map.project([listing.coordinates.lng, listing.coordinates.lat]), size, inset))) return;
    const bounds = boundsFromPoints(listings.map((listing) => listing.coordinates));
    if (!bounds) return;
    // Keep the spot the visitor was looking at in view too, so the jump makes sense.
    const center = map.getCenter();
    const withCenter = {
      west: Math.min(bounds.west, center.lng), east: Math.max(bounds.east, center.lng),
      south: Math.min(bounds.south, center.lat), north: Math.max(bounds.north, center.lat),
    };
    moveIntentRef.current = "widen";
    map.fitBounds(toMapBounds(withCenter), { padding: cameraPadding(), maxZoom: map.getZoom(), duration: reducedMotion ? 0 : 600 });
  }, [cameraPadding, listings, mapLoaded, reducedMotion, widenedSearch]);

  useEffect(() => {
    if (!mapLoaded || !recenterTarget || handledRecenter.current === recenterTarget) return;
    handledRecenter.current = recenterTarget;
    mapRef.current?.easeTo({
      center: [recenterTarget.lng, recenterTarget.lat],
      zoom: RECENTER_ZOOM,
      duration: 500,
    });
  }, [mapLoaded, recenterTarget]);

  // Each request fits once: refreshed listings must not move the map again.
  useEffect(() => {
    if (!mapLoaded || !fitListingsRequest || handledFit.current === fitListingsRequest) return;
    handledFit.current = fitListingsRequest;
    const plan = buildQuickFilterCameraPlan(listings, layoutRef.current.isDesktop, layoutRef.current.mobileBottomPadding, mapRef.current?.getMap().getContainer().clientHeight);
    if (plan.kind === "none") return;
    if (plan.kind === "single") {
      mapRef.current?.easeTo({ center: [plan.target.lng, plan.target.lat], zoom: plan.zoom, duration: 500 });
      return;
    }
    const bounds = boundsFromPoints(plan.targets);
    if (bounds) mapRef.current?.fitBounds(toMapBounds(bounds), { padding: plan.padding, duration: 500 });
  }, [fitListingsRequest, listings, mapLoaded]);

  useEffect(() => {
    if (!mapLoaded || !clusterFitRequest || handledClusterFit.current === clusterFitRequest) return;
    handledClusterFit.current = clusterFitRequest;
    mapRef.current?.fitBounds(toMapBounds(clusterFitRequest.bounds), { padding: cameraPadding(), duration: 500 });
  }, [cameraPadding, clusterFitRequest, mapLoaded]);

  // Last, so a camera command from the same render, such as a search, goes first.
  useArrivalFlight(intro, mapRef, mapLoaded, arrival, Boolean(reducedMotion));

  const handleClusterActivate = useCallback((clusterId: number, count: number) => {
    const members = clusterMembers(clusterId);
    const listingIds = members.map((member) => member.id);
    const bounds = boundsFromPoints(members);
    if (!bounds) return;
    onSelectListing?.("");
    if (onClusterPreview) {
      onClusterPreview({ listingIds, count, bounds });
      return;
    }
    mapRef.current?.fitBounds(toMapBounds(bounds), { padding: cameraPadding(), duration: 500 });
  }, [cameraPadding, clusterMembers, onClusterPreview, onSelectListing]);

  const handleDirections = selectedListing
    ? () => {
      const url = buildExternalDirectionsUrl({
        destination: selectedListing.coordinates,
        label: selectedListing.title,
        userAgent: navigator.userAgent,
        platform: navigator.platform,
      });
      if (url.startsWith("geo:")) {
        window.location.href = url;
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    }
    : undefined;

  if (!mapApiKey) {
    return (
      <div role="alert" className="flex h-full min-h-0 items-center justify-center bg-muted p-6">
        <div className="max-w-sm rounded-lg border border-status-warning-border bg-status-warning-surface p-4 text-sm text-status-warning-text shadow-[var(--elevation-1)]">
          <p className="font-semibold">The map isn’t available right now.</p>
          <p className="mt-1">You can still browse homes in the list.</p>
        </div>
      </div>
    );
  }

  if (!mapStyle) return <div className="relative h-full min-h-0"><MapLoadingSkeleton /></div>;

  if (mapError) {
    return (
      <div role="alert" className="flex h-full min-h-0 items-center justify-center bg-muted p-6">
        <div className="max-w-sm rounded-lg border border-status-error-border bg-status-error-surface p-4 text-sm text-status-error-text shadow-[var(--elevation-1)]">
          <p className="font-semibold">The map didn’t load.</p>
          <p className="mt-1">Check your connection and refresh. If it keeps happening, your browser may not support map graphics.</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={paneRef} className="relative h-full min-h-0">
      {!mapLoaded && !initialCamera ? <div className="absolute inset-0 z-10"><MapLoadingSkeleton /></div> : null}
      <MapLibreMap
        ref={mapRef}
        initialViewState={initialCamera ? {
          longitude: initialCamera.lng,
          latitude: initialCamera.lat,
          zoom: initialCamera.zoom,
        } : {
          longitude: (initialCenter ?? DEFAULT_CENTER).lng,
          latitude: (initialCenter ?? DEFAULT_CENTER).lat,
          zoom: intro.startZoom(initialCenter ? 14 : USER_CITY_ZOOM),
        }}
        mapStyle={mapStyle}
        workerUrl={`/maplibre/${mapLibreVersion}/maplibre-gl-worker.mjs`}
        attributionControl={{ compact: true }}
        dragRotate={false}
        pitchWithRotate={false}
        reuseMaps
        onLoad={() => {
          // Started here, before any effect can move the camera, so a location
          // that arrives early steers the flight instead of being overridden.
          // Only a fresh map plays it, and a fresh map's ref is attached by now.
          const landing = { ...(initialCenter ?? DEFAULT_CENTER), zoom: initialCenter ? 14 : USER_CITY_ZOOM };
          if (mapRef.current) intro.start(mapRef.current, landing);
          setMapLoaded(true);
          setMapError(false);
          window.requestAnimationFrame(() => emitCameraState());
        }}
        // A map handed over while its tiles are still loading never gets `load`:
        // react-map-gl waits for a `style.load` that already happened.
        onIdle={() => {
          if (mapLoaded) return;
          setMapLoaded(true);
          setMapError(false);
          emitCameraState();
        }}
        onError={() => {
          if (!mapLoaded) setMapError(true);
        }}
        onMove={(event: ViewStateChangeEvent) => {
          // Fires every frame. Only a new zoom level changes what is drawn, and
          // that work must never make the camera itself drop a frame.
          const next = zoomBucket(event.viewState.zoom);
          if (next !== zoom) startTransition(() => setZoom(next));
        }}
        onMoveStart={(event: ViewStateChangeEvent) => {
          paneRef.current?.toggleAttribute("data-map-moving", true);
          // A drag, wheel or pinch carries the browser event that started it.
          if (event.originalEvent) moveIntentRef.current = "gesture";
        }}
        onMoveEnd={() => {
          const settled = mapRef.current ? intro.settle(mapRef.current) : "report";
          if (settled === "handover") return;
          paneRef.current?.toggleAttribute("data-map-moving", false);
          const intent = moveIntentRef.current;
          moveIntentRef.current = "report";
          if (settled === "report") emitCameraState(intent);
        }}
        style={{ width: "100%", height: "100%" }}
      >
        {selectedRadius ? (
          <Source id="selected-listing-radius" type="geojson" data={selectedRadius}>
            <Layer
              id="selected-listing-radius-fill"
              type="fill"
              paint={{ "fill-color": "#D89B23", "fill-opacity": 0.1 }}
            />
            <Layer
              id="selected-listing-radius-line"
              type="line"
              paint={{ "line-color": "#D89B23", "line-opacity": 0.75, "line-width": 2 }}
            />
          </Source>
        ) : null}

        {userLocation ? (
          <Marker longitude={userLocation.lng} latitude={userLocation.lat} anchor="center">
            <span role="img" aria-label="Your location" className="map-user-location" />
          </Marker>
        ) : null}
        {clusters.map((cluster) => (
          <ClusterPinMarker key={`cluster-${cluster.clusterId}`} {...cluster} onActivate={handleClusterActivate} />
        ))}
        {singles.map((listing) => {
          const feedPin = feedMap ? feedPinState(listing.id, { current: selectedListingId, upcoming: upcomingListingIds, saved: savedListingIds }) : null;
          const feedRole = feedPin?.role === "current" || feedPin?.role === "next" ? feedPin.role : undefined;
          return (
            <ListingPinMarker
              key={listing.id}
              listing={listing}
              selected={listing.id === selectedListingId}
              previewed={listing.id === previewedListingId}
              // The next cards stay bright beside the feed, so their numbers read.
              dimmed={Boolean(selectedListingId && listing.id !== selectedListingId) && feedRole !== "next"}
              passed={Boolean(passedListingIds?.has(listing.id))}
              displayMode={pinDisplayMode}
              animated={animatedPins.has(listing.id)}
              distance={userLocation ? formatPinDistance(haversineKm(userLocation, listing.coordinates)) : undefined}
              belowNearbyPercent={belowNearby.get(listing.id)}
              feedRole={feedRole}
              feedNext={feedPin?.next}
              saved={feedPin?.saved}
              onSelect={selectPin}
              onPreview={onPreviewListingChange}
            />
          );
        })}

        {feedMap && isDesktop && hoveredListing ? (
          <Popup
            longitude={hoveredListing.coordinates.lng}
            latitude={hoveredListing.coordinates.lat}
            anchor="bottom"
            offset={54}
            closeButton={false}
            closeOnClick={false}
            className="pinpoint-map-popup pointer-events-none"
            maxWidth="19rem"
          >
            <FeedPinPreview listing={hoveredListing} />
          </Popup>
        ) : null}

        {isDesktop && selectedListing && !detailOpen ? (
          <Popup
            longitude={selectedListing.coordinates.lng}
            latitude={selectedListing.coordinates.lat}
            anchor="bottom"
            offset={38}
            closeButton={false}
            closeOnClick={false}
            onClose={() => onSelectListing?.("")}
            className="pinpoint-map-popup pinpoint-property-map-popup"
            maxWidth="calc(22rem + 2px)"
          >
            <PropertyMapPreview
              listing={selectedListing}
              onClose={() => onSelectListing?.("")}
              onView={() => onViewListing?.(selectedListing.id)}
            />
          </Popup>
        ) : null}
      </MapLibreMap>

      <MapControls
        className="absolute top-4 z-[var(--z-controls)]"
        onZoomIn={() => { moveIntentRef.current = "gesture"; mapRef.current?.zoomIn({ duration: 220 }); }}
        onZoomOut={() => { moveIntentRef.current = "gesture"; mapRef.current?.zoomOut({ duration: 220 }); }}
        onLocate={(coordinates) => {
          onUserLocation?.(coordinates);
          moveIntentRef.current = "gesture";
          mapRef.current?.flyTo(locateFlight(coordinates, Boolean(reducedMotion)));
        }}
        onDirections={handleDirections}
      />

      <AreaSearchStatus searching={searchingWider} widened={widenedSearch} />
      {feedMap && isDesktop ? <FeedMapKey className="absolute bottom-8 left-4" /> : null}

      {children}
    </div>
  );
}
