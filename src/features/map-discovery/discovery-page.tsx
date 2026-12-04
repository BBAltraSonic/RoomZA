"use client";
import { DiscoveryShell, discoveryRailClassName, useDesktopDiscovery } from "@/features/discovery/discovery-shell";
import { DiscoverySheetOnly, DiscoverySheetPanel, DiscoveryToolbarDock } from "@/components/navigation/discovery-search-dock";
import { focusDockAssistant, useRegisterDockAssistant } from "@/features/piko/dock-assistant";
import { countNewSince } from "@/features/assistant/welcome-back";
import { pikoTip } from "@/features/piko/tips";
import { PikoTipProvider } from "@/features/piko/tips-context";
import { belowNearbyAmounts } from "./lib/pin-content";
import { readFeedCache, reuseStable, writeFeedCache } from "@/features/discovery/feed-cache";
import { nearestResultKm, searchWidening, type WidenedSearch } from "./lib/widen-search";
import type { PublicContact } from "@/features/guest-contact/schema";


import { Search, ArrowRight, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { LayoutGroup } from "motion/react";

import { useOnClickOutside } from "@/lib/hooks/use-on-click-outside";
import { useScrollAdaptation } from "@/lib/hooks/use-scroll-adaptation";
import { AnimatedNumber } from "@/lib/motion/primitives";
import type { Role } from "@/lib/roles";
import { cn, formatPrice } from "@/lib/utils";
import { rememberNamedLocation, searchNamedLocations } from "@/features/places/catalogue-client";
import { boundsWithAreasAround, NEARBY_PARAM, type DiscoveryPlace } from "@/features/places/place";
import { discoveryCategoryHref, DiscoverySortSelect, PinpointHeader } from "@/components/navigation/pinpoint-header";
import type { FeedEmptyContext } from "@/features/swipe-feed/feed-empty-state";
import { authPathForRedirect } from "@/lib/redirects";
import { propertyFilterLabels } from "./lib/filter-labels";
import {
  LISTING_SEARCH_QUERY_MAX_LENGTH,
  limitListingSearchDraft,
  normalizeListingSearchQuery,
} from "@/features/listings/search-query";
import { isNewListing } from "@/features/listings/listing-freshness";

import type { ListingDetail } from "./listing-detail-panel";
import { ListingCarouselSkeleton } from "./discovery-loading";
import { DISCOVERY_SORT_OPTIONS, type DiscoverySortOption } from "./ranking";

// The detail panel is only rendered once a listing is selected (or deep-linked),
// and it pulls in the application modal, chat actions, image lightbox, and the
// Supabase client. Load it lazily so none of that ships in the `/` initial
// bundle (keeps the route within the 300 KB initial-JS budget, Req 9.5).
const ListingDetailPanel = dynamic(
  () => import("./listing-detail-panel").then((m) => m.ListingDetailPanel),
  { ssr: false },
);
// The swipe feed replaces the detail panel behind SWIPE_FEED, in its own chunk for the same reason.
const FeedView = dynamic(
  () => import("@/features/swipe-feed/feed-view").then((m) => m.FeedView),
  { ssr: false, loading: () => <FeedCardSkeleton label="Loading listing feed" /> },
);
import { useDiscoveryControls } from "@/features/discovery/url-controls";
import { DiscoveryMapSlot } from "@/features/discovery/discovery-stage";
import { MapViewLoader } from "./map-view-loader";
import { pushDiscoveryUrl, replaceDiscoveryUrl } from "./discovery-url";
import type { ClusterPreviewPayload, MapViewProps } from "./map-view";
import type { ViewportContext } from "./lib/viewport-context";
import { useFavorites } from "./hooks/use-favorites";
import { homesShownAnnouncement, PropertyQuickFilters, propertyQuickFilterLabel } from "./desktop-filter-row";
import { ChipsWithLeading, FiltersChip } from "@/features/discovery/filters-chip";
import type { FilterState } from "./filter-bar";
import { PropertyEmptyState } from "./property-empty-state";
import { LocationSelector } from "./location-selector";
import {
  buildLocationSuggestions,
  moveSuggestionIndex,
  SearchSuggestions,
  type LocationSuggestion,
  type PlaceSuggestion,
} from "./search-suggestions";
import { capListings } from "./lib/cap";
import { haversineKm, resolveDistanceOrigin } from "./lib/distance";
import { shouldRequestInitialUserLocation } from "./lib/search-recenter";
import { readVisitorLocation } from "./lib/visitor-location";
import { formatBboxParam } from "./lib/format";
import { discoveryRequestErrorMessage, emptyResultsErrorMessage } from "./lib/request-status";
import { deriveMarkerListings } from "./lib/marker-sync";
import { applyQuickFilters, loadRecentlyViewed, parseQuickFilters, recordRecentlyViewed, type RecentlyViewedEntry } from "./lib/quick-filters";
import { FILTER_PARAM_KEYS, filtersFromSearchParams } from "./lib/filter-params";
import { parseStoredSnap, type SheetSnap } from "./lib/sheet";
import { latestSort, mostNearestSort } from "./lib/sort";
import type { GeoPoint, ListingCardModel, MapSearchTarget, QuickFilterKey } from "./lib/types";
import type { LandlordTrustSummary } from "@/features/trust/landlord-signals";
import type { PresenceBadge } from "@/features/presence/presence-status";
import type { ListingLiveActivity } from "./live-activity";
import { FeedCardSkeleton } from "@/features/swipe-feed/feed-card-skeleton";
import { feedEntry, isPhoneView, phoneFeedView } from "@/features/swipe-feed/feed-entry";
import { useGuestSaveIds, usePassedListingIds } from "@/features/swipe-feed/feed-marks";
import { isFeedMapEnabled, isSwipeFeedEnabled, type SwipeFeedMode } from "@/features/swipe-feed/feature-flag";
import { EMPTY_FEED_QUEUE, FEED_MAP_UPCOMING, useAreaSearchRestart, type FeedQueue } from "@/features/swipe-feed/feed-map";
import { FeedViewSwitch, type FeedViewMode } from "@/features/swipe-feed/feed-view-switch";

const ListingCarousel = dynamic(
  () => import("./mobile/listing-carousel").then((module) => module.ListingCarousel),
  {
    loading: () => <ListingCarouselSkeleton />,
  },
);

// The list's empty states (the list shows only when the swipe feed is off) load when shown.
const EmptyStateCapture = dynamic(() => import("./empty-state-capture").then((module) => module.EmptyStateCapture), { ssr: false });
const QuickFilterEmptyState = dynamic(() => import("./quick-filter-empty-state").then((module) => module.QuickFilterEmptyState), { ssr: false });

// The full filters show only once Filters is opened, so they load then.
const FilterBar = dynamic(() => import("./filter-bar").then((module) => module.FilterBar), {
  ssr: false,
  loading: () => <div aria-hidden="true" className="h-40 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />,
});

// Phones, map view: the feed's cards as a row over the map. Loads only when the map view opens.
const HomesMapRow = dynamic(() => import("@/features/swipe-feed/homes-map-row").then((module) => module.HomesMapRow), { ssr: false });

// The assistant panel loads only when someone opens it, keeping it out of the first-load bundle.
const AssistantPanel = dynamic(() => import("@/features/assistant/assistant-panel").then((module) => module.AssistantPanel), { ssr: false });


/** sessionStorage key for persisting the mobile Bottom_Sheet snap position. */
const SHEET_SNAP_STORAGE_KEY = "roomza:mobile-sheet-snap";
const RECENT_SEARCHES_STORAGE_KEY = "roomza:discovery-recent-searches";
const PLACE_LOOKUP_ERROR = "This place could not be loaded. Choose a location again.";

function loadRecentSearches() {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string").slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

function createDiscoveryParams(searchParams: Pick<URLSearchParams, "toString">) {
  const params = new URLSearchParams(searchParams.toString());
  params.delete("placeId");
  // Only the phone views (`view=map`, `view=feed`) are kept; older values (the old map/list switch) are dropped.
  if (!isPhoneView(params.get("view"))) params.delete("view");
  return params;
}

type Listing = {
  id: string;
  title: string;
  area: string;
  price: string;
  fullPrice: string;
  /** Numeric price source (Listing.price is formatted) used by the card model pipeline. */
  priceValue: number;
  salePrice: number | null;
  displayPrice: number;
  listingType: "rent" | "sale";
  beds: number;
  baths: number;
  parkingCount: number;
  propertyType: string | null;
  coordinates: { lat: number; lng: number };
  publicContact?: PublicContact | null;
  imageUrls: string[];
  availabilityDate: string | null;
  createdAt: string | null;
  nsfasApproved: boolean;
  listingReviewedAt: string | null;
  furnished: boolean;
  landlordTrust: LandlordTrustSummary | null;
  landlordPresence: PresenceBadge;
  liveTourId: string | null;
  hasInstantViewing: boolean;
  liveActivity: ListingLiveActivity;
  agent: {
    id: string;
    name: string;
    avatarUrl?: string;
    isVerified?: boolean;
  } | null;
};

type DiscoveryPageProps = {
  mapApiKey?: string;
  initialListing?: ListingDetail | null;
  initialIntent?: "apply" | "message";
  hideSidebar?: boolean;
  currentRole?: Role | null;
  /** SWIPE_FEED, read on the server. */
  swipeFeedMode?: SwipeFeedMode;
  /** SWIPE_FEED_MAP, read on the server: the map follows the feed. */
  feedMapMode?: SwipeFeedMode;
  /** The id in `/listing/[id]`, set even when that listing is gone so the feed can say so. */
  routeListingId?: string;
};

type ViewportBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

type ViewportListingResponse = {
  ok: true;
  data: {
    listings: ViewportListing[];
  };
  requestId?: string;
};

type ApiFailureResponse = {
  ok: false;
  error?: { code?: string; message?: string };
};

type ListingDetailResponse = {
  ok: true;
  data: ListingDetail;
  requestId?: string;
};

type ViewportListing = {
    id: string;
    title: string;
    area: string;
    price: number;
    salePrice?: number | null;
    displayPrice?: number | null;
    listingType?: "rent" | "sale";
    latitude: number;
    longitude: number;
    bedrooms: number;
    bathrooms: number;
    parkingCount?: number | null;
    propertyType?: string | null;
    publicContact?: PublicContact | null;
  imageUrls: string[];
    availabilityDate: string | null;
    created_at: string | null;
    nsfasApproved?: boolean;
    listingReviewedAt?: string | null;
    furnished?: boolean;
    landlordTrust?: LandlordTrustSummary | null;
    landlordPresence?: PresenceBadge;
    liveTourId?: string | null;
    hasInstantViewing?: boolean;
    liveActivity?: ListingLiveActivity;
    agent?: Listing["agent"];
};

const VIEWPORT_QUERY_TIMEOUT_MS = 8000;
// A cold discovery load can take longer while the API/database connection is
// warming up. Do not turn that normal first response into a failed empty state.
const INITIAL_VIEWPORT_QUERY_TIMEOUT_MS = 12_000;
const LISTING_DETAIL_TIMEOUT_MS = 12_000;

function formatFullPrice(price: number) {
  return `R ${new Intl.NumberFormat("en-ZA").format(price)}`;
}



function toListing(pin: ViewportListing): Listing {
  const listingType = pin.listingType ?? "rent";
  const displayPrice = Number(pin.displayPrice ?? (listingType === "sale" ? pin.salePrice ?? pin.price : pin.price));
  return {
    id: pin.id,
    publicContact: pin.publicContact,
    title: pin.title,
    area: pin.area,
    price: formatPrice(displayPrice),
    fullPrice: formatFullPrice(displayPrice),
    priceValue: displayPrice,
    salePrice: pin.salePrice ?? null,
    displayPrice,
    listingType,
    beds: Number(pin.bedrooms),
    baths: Number(pin.bathrooms),
    parkingCount: Number(pin.parkingCount ?? 0),
    propertyType: pin.propertyType ?? null,
    coordinates: { lat: pin.latitude, lng: pin.longitude },
    imageUrls: pin.imageUrls || [],
    availabilityDate: pin.availabilityDate,
    createdAt: pin.created_at,
    nsfasApproved: Boolean(pin.nsfasApproved),
    listingReviewedAt: pin.listingReviewedAt ?? null,
    furnished: Boolean(pin.furnished),
    landlordTrust: pin.landlordTrust ?? null,
    landlordPresence: pin.landlordPresence ?? "offline",
    liveTourId: pin.liveTourId ?? null,
    hasInstantViewing: Boolean(pin.hasInstantViewing),
    liveActivity: pin.liveActivity ?? {
      viewedToday: 0,
      viewingNow: 0,
      lastScheduledAt: null,
      lastRentedAt: null,
    },
    agent: pin.agent ?? null,
  };
}

export function DiscoveryPage({ mapApiKey, initialListing, initialIntent, swipeFeedMode = "off", feedMapMode = "off", routeListingId }: DiscoveryPageProps) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [showRenterWelcome, setShowRenterWelcome] = useState(() => searchParams.get("welcome") === "renter");

  const urlQuery = normalizeListingSearchQuery(searchParams.get("q"));
  const selectedArea = searchParams.get("area");
  const selectedAreaId = searchParams.get("areaId");
  const selectedAreaKey = `${selectedAreaId ?? ""}:${selectedArea ?? ""}`;
  // "And areas around": the chosen place widened, so one town's search also reaches its neighbours.
  const nearbyIncluded = Boolean(selectedAreaId || selectedArea) && searchParams.get(NEARBY_PARAM) === "1";
  // The place behind areaId, kept so its surroundings can be added or dropped without another lookup.
  const selectedPlaceRef = useRef<DiscoveryPlace | null>(null);
  const [areaResolution, setAreaResolution] = useState<{ key: string; center: GeoPoint } | null>(null);
  const lastViewportAreaRef = useRef("");
  const listingMode = searchParams.get("mode") === "buy" ? "buy" : "rent";
  const listingModeLabel = listingMode === "buy" ? "Properties" : "Rentals";
  const quickParam = searchParams.get("quick");
  const activeQuickFilters = useMemo(() => parseQuickFilters(quickParam, listingMode), [listingMode, quickParam]);
  const activeQuickFilter: QuickFilterKey = activeQuickFilters[0] ?? "all";
  useEffect(() => {
    if (searchParams.get("welcome") !== "renter") return;
    const params = createDiscoveryParams(searchParams);
    params.delete("welcome");
    const query = params.toString();
    replaceDiscoveryUrl(`${pathname}${query ? `?${query}` : ""}`);
  }, [pathname, searchParams]);
  const viewportQueryString = useMemo(() => {
    const params = createDiscoveryParams(searchParams);
    params.delete("quick");
    params.delete("placeId");
    params.delete("area");
    params.delete("areaId");
    params.delete(NEARBY_PARAM);
    params.delete("listingId");
    if (urlQuery) params.set("q", urlQuery);
    else params.delete("q");
    return params.toString();
  }, [searchParams, urlQuery]);
  const listingRequestRef = useRef<AbortController | null>(null);
  const discoveryHeaderRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = discoveryHeaderRef.current;
    if (!node) return;
    const update = () => node.style.setProperty("--pinpoint-header-height", node.getBoundingClientRect().height + "px");
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(node);
    return () => observer?.disconnect();
  }, []);
  const hasLoadedViewportListingsRef = useRef(false);
  const detailRequestRef = useRef<AbortController | null>(null);
  const detailLinkAttemptRef = useRef<string | null>(null);
  const detailLinkKeyRef = useRef<string | null>(null);
  const detailOpener = useRef<HTMLElement | null>(null);
  const detailOpenerId = useRef<string | null>(null);
  const [visibleListings, setVisibleListings] = useState<Listing[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedEntry[]>([]);
  const [selectedListingId, setSelectedListingId] = useState<string | undefined>(initialListing?.id);
  const [previewedListingId, setPreviewedListingId] = useState<string | undefined>();
  const [clusterPreview, setClusterPreview] = useState<ClusterPreviewPayload | null>(null);
  const searchUrlKey = urlQuery;
  const [searchDraftState, setSearchDraftState] = useState(() => ({
    urlKey: searchUrlKey,
    value: urlQuery,
  }));
  const [activeSearchSurface, setActiveSearchSurface] = useState<"desktop" | "mobile" | null>(null);
  const [activeSearchSuggestionIndex, setActiveSearchSuggestionIndex] = useState(-1);
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searchTarget, setSearchTarget] = useState<MapSearchTarget | null>(null);
  const searchTargetNonceRef = useRef(0);
  const lastResolvedSearchQueryRef = useRef("");
  const lastResolvedAreaRef = useRef("");
  if (searchDraftState.urlKey !== searchUrlKey) {
    setSearchDraftState({ urlKey: searchUrlKey, value: urlQuery });
    setActiveSearchSurface(null);
    setActiveSearchSuggestionIndex(-1);
    setPlaceSuggestions([]);
  }
  const draftSearchQuery =
    searchDraftState.urlKey === searchUrlKey ? searchDraftState.value : urlQuery;
  const setDraftSearchQuery = useCallback((value: string) => {
    setSearchDraftState({ urlKey: searchUrlKey, value });
  }, [searchUrlKey]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setRecentlyViewed(loadRecentlyViewed());
      setRecentSearches(loadRecentSearches());
    });
    return () => { active = false; };
  }, []);
  const [viewportContext, setViewportContext] = useState<ViewportContext | null>(null);
  const resultLocationLabel = selectedArea?.split(",")[0] || viewportContext?.label || urlQuery || "this area";
  const [viewportBounds, setViewportBounds] = useState<ViewportBounds | null>(null);
  // Distances are measured from the view the results belong to, so moving the
  // map changes every card once, when the new results arrive, instead of twice.
  const [resultsBounds, setResultsBounds] = useState<ViewportBounds | null>(null);
  // An empty map area is searched again ever wider (see widen-search): whether that is
  // happening now, and what it found, so the map can say so and zoom out to the results.
  const [isWideningSearch, setIsWideningSearch] = useState(false);
  const [widenedSearch, setWidenedSearch] = useState<WidenedSearch | null>(null);
  const widenNonceRef = useRef(0);
  const widenedFromRef = useRef<string | null>(null);
  // The first viewport request cannot begin until the map reports its bounds.
  // Start in a loading state so the results rail has useful structure while
  // the MapLibre bundle and MapTiler style initialize.
  const [isLoadingListings, setIsLoadingListings] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [listingError, setListingError] = useState<string | null>(null);
  const [detailListing, setDetailListing] = useState<ListingDetail | null>(initialListing ?? null);
  const [isDetailPanelExpanded, setIsDetailPanelExpanded] = useState(false);
  const clearDetailPanel = useCallback(() => {
    // The URL keeps naming this listing until the router transition lands, so
    // count it as attempted or the deep-link effect would reopen it in the gap.
    detailLinkAttemptRef.current = detailLinkKeyRef.current;
    detailRequestRef.current?.abort();
    detailRequestRef.current = null;
    setIsLoadingDetail(false);
    setDetailListing(null);
    setSelectedListingId(undefined);
    setPreviewedListingId(undefined);
    setClusterPreview(null);
    setIsDetailPanelExpanded(false);
  }, [setSelectedListingId, setPreviewedListingId, setClusterPreview]);
  const closeDetailPanel = useCallback(() => {
    clearDetailPanel();
    if (pathname.startsWith("/listing/")) {
      router.push(listingMode === "buy" ? "/?mode=buy" : "/");
      return;
    }
    window.requestAnimationFrame(() => {
      const opener = detailOpener.current;
      const fallback = detailOpenerId.current
        ? document.querySelector<HTMLButtonElement>(`[data-card-category="property"][data-card-id="${CSS.escape(detailOpenerId.current)}"] h3 button`)
        : null;
      (opener?.isConnected && opener !== document.body ? opener : fallback)?.focus({ preventScroll: true });
    });
    const params = createDiscoveryParams(searchParams);
    if (!params.has("listingId")) return;
    params.delete("listingId");
    const query = params.toString();
    replaceDiscoveryUrl(`${pathname}${query ? `?${query}` : ""}`);
  }, [clearDetailPanel, listingMode, pathname, router, searchParams]);

  // Swipe feed (.kiro/specs/swipe-feed): the only explore view while it is enabled.
  // Opening a listing (a pin, a `listingId` or a /listing/[id] page) enters it at that listing.
  const feedEnabled = isSwipeFeedEnabled(swipeFeedMode, searchParams);
  const feedRoute = feedEntry({ enabled: feedEnabled, searchParams, pathname, routeListingId: routeListingId ?? initialListing?.id });
  const [feedTarget, setFeedTarget] = useState<string | null>(feedRoute.target);
  const feedOpen = feedRoute.open;
  // The map beside the feed (SWIPE_FEED_MAP): numbered next pins, hearts, the key and the area search status.
  const feedMapOn = feedOpen && isFeedMapEnabled(feedMapMode, searchParams);
  const [feedQueue, setFeedQueue] = useState<FeedQueue>(EMPTY_FEED_QUEUE);
  // Phones open on the map with a row of the feed's cards; `view=feed` (or a link to one listing) shows the feed.
  const desktopLayout = useDesktopDiscovery();
  const viewParam = searchParams.get("view");
  const phoneView = phoneFeedView({ view: viewParam, linked: Boolean(feedRoute.target) });
  const mapView = feedMapOn && !desktopLayout && phoneView === "map";
  const [mapRowHeight, setMapRowHeight] = useState(0);
  // An old link may still carry the old map/list switch (`view`). Unless it is a phone view, tidy the address.
  const keepsView = feedMapOn && isPhoneView(viewParam);
  useEffect(() => {
    if (!searchParams.has("view") || keepsView) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("view");
    const query = params.toString();
    replaceDiscoveryUrl(`${pathname}${query ? `?${query}` : ""}`);
  }, [keepsView, pathname, searchParams]);
  // Opening on the map by default: name it in the address, so choosing a home (which adds `listingId`) keeps the map.
  const implicitMap = mapView && viewParam === null;
  useEffect(() => {
    if (!implicitMap || window.matchMedia?.("(min-width: 1024px)").matches) return;
    const params = createDiscoveryParams(searchParams);
    params.set("view", "map");
    replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
  }, [implicitMap, pathname, searchParams]);

  const handleFeedCursorChange = useCallback((listingId: string | null) => {
    setSelectedListingId(listingId ?? undefined);
    setPreviewedListingId(undefined);
    if (pathname !== "/" || !listingId) return;
    const params = createDiscoveryParams(searchParams);
    if (params.get("listingId") === listingId) return;
    params.set("listingId", listingId);
    // Swiping moves through listings; it should not fill Back with every card.
    replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
  }, [pathname, searchParams, setPreviewedListingId, setSelectedListingId]);
  /** Map ↔ feed on phones. The map is home: opening the feed adds a history entry, so Back returns to the map. */
  const changeFeedView = useCallback((mode: FeedViewMode, listingId?: string) => {
    const params = createDiscoveryParams(searchParams);
    if (listingId && pathname === "/") params.set("listingId", listingId);
    params.set("view", mode);
    if (mode === "feed") pushDiscoveryUrl(`${pathname}?${params.toString()}`);
    else replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
  }, [pathname, searchParams]);
  // Swiping the row over the map chooses a card: its pin lights up and the feed opens on it.
  const handleMapRowChange = useCallback((listingId: string) => {
    setFeedTarget(listingId);
    handleFeedCursorChange(listingId);
  }, [handleFeedCursorChange]);
  const handleOpenInFeed = useCallback((listingId: string) => {
    setFeedTarget(listingId);
    setSelectedListingId(listingId);
    changeFeedView("feed", listingId);
  }, [changeFeedView, setSelectedListingId]);
  const [showFilters, setShowFilters] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  // Start in Browse, the sheet's lowest position; Full List is reserved for
  // deeper browsing.
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("browse");
  const [mobileSheetHeight, setMobileSheetHeight] = useState(0);
  const mobileSheetScrollTopRef = useRef(0);
  const fitRequestNonceRef = useRef(0);
  const [fitListingsRequest, setFitListingsRequest] = useState<{ nonce: number } | null>(null);
  const clusterFitNonceRef = useRef(0);
  const [clusterFitRequest, setClusterFitRequest] = useState<{ bounds: ViewportBounds; nonce: number } | null>(null);
  const [pendingQuickFit, setPendingQuickFit] = useState<{
    key: QuickFilterKey;
    waitForFetch: boolean;
    sawLoading: boolean;
  } | null>(null);
  // Discovery sort UI state
  const { sort, setSort } = useDiscoveryControls(DISCOVERY_SORT_OPTIONS);
  const sortBy = sort as DiscoverySortOption;
  const setSortBy = setSort;
  const desktopListingsScrollRef = useRef<HTMLDivElement>(null);
  const desktopSearchSurfaceRef = useRef<HTMLDivElement>(null);

  const closeSearchSuggestions = useCallback(() => {
    setActiveSearchSurface(null);
    setActiveSearchSuggestionIndex(-1);
  }, [setActiveSearchSurface, setActiveSearchSuggestionIndex]);

  useOnClickOutside(desktopSearchSurfaceRef, () => {
    if (activeSearchSurface === "desktop") closeSearchSuggestions();
  });

  // Distance origin for the card model pipeline (Req 6.3, Data Gap 2):
  // best-effort visitor geolocation; falls back to the current map center
  // (derived from viewportBounds), else null => distanceKm is null.
  const [geoOrigin, setGeoOrigin] = useState<GeoPoint | null>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);


  const {
    favorites,
    isLoading: isLoadingFavorites,
    error: favoritesError,
    authenticated: favoritesAuthenticated,
  } = useFavorites();
  // What the swipe feed marked on this device: passed pins and cards dim, and guest saves count as favourites.
  const feedPassedIds = usePassedListingIds();
  const feedGuestSaveIds = useGuestSaveIds();
  const savedListingIds = useMemo<ReadonlySet<string>>(
    () => (feedEnabled && feedGuestSaveIds.size > 0 ? new Set([...favorites, ...feedGuestSaveIds]) : favorites),
    [favorites, feedEnabled, feedGuestSaveIds],
  );

  const [filters, setFilters] = useState<FilterState>(() => filtersFromSearchParams(searchParams));
  // The address can change from outside the filter bar (the assistant, Back, a shared link).
  // Re-read the filters whenever their part of the address changes.
  const filterParamKey = FILTER_PARAM_KEYS.map((key) => `${key}=${searchParams.get(key) ?? ""}`).join("&");
  const [filtersReadFrom, setFiltersReadFrom] = useState(filterParamKey);
  if (filtersReadFrom !== filterParamKey) {
    setFiltersReadFrom(filterParamKey);
    setFilters(filtersFromSearchParams(searchParams));
  }

  const filteredListings = useMemo(
    () => capListings(applyQuickFilters(visibleListings, activeQuickFilters, { favoriteIds: savedListingIds, recentlyViewed })),
    [activeQuickFilters, recentlyViewed, savedListingIds, visibleListings],
  );
  const isLoadingResults = isLoadingListings || (activeQuickFilters.includes("favourites") && isLoadingFavorites);
  const recentlyAddedCount = useMemo(
    () => filteredListings.filter((listing) => isNewListing(listing.createdAt)).length,
    [filteredListings],
  );
  // Only say something when it is news: the place being shown, a refresh in
  // progress, or listings that are new this week. No filler about the map.
  const resultUpdateCopy = isLoadingResults && filteredListings.length > 0
    ? "Updating…"
    : recentlyAddedCount > 0
      ? `${recentlyAddedCount} new this week`
      : "";
  const resultNoun = filteredListings.length === 1
    ? (listingMode === "buy" ? "property" : "rental")
    : listingModeLabel.toLowerCase();
  const resultPlace = selectedArea ? `in ${resultLocationLabel}` : "in view";
  const resultContextCopy = [
    !selectedArea && resultLocationLabel !== "this area" ? resultLocationLabel : "",
    resultUpdateCopy,
  ].filter(Boolean).join(" · ");

  const activeFilterCount = useMemo(
    () =>
      Number(Boolean(filters.price?.min || filters.price?.max)) +
      Number(filters.beds !== undefined) +
      Number(filters.baths !== undefined) +
      Number(Boolean(filters.propertyTypes?.length)),
    [filters],
  );
  // Quick filters sit inside the Filters panel, so its button counts them too.
  const filterBadgeCount = activeFilterCount + Number(activeQuickFilter !== "all");

  const handleQuickFilterChange = useCallback((quickFilter: QuickFilterKey, clearSearch = false) => {
    const params = createDiscoveryParams(searchParams);
    const clearsAdvancedFilters = quickFilter === "all";
    if (clearSearch) {
      params.delete("q");
      setDraftSearchQuery("");
      setActiveSearchSurface(null);
      setActiveSearchSuggestionIndex(-1);
      setPlaceSuggestions([]);
      setSearchTarget(null);
      lastResolvedSearchQueryRef.current = "";
    }
    if (clearsAdvancedFilters) {
      params.delete("quick");
      params.delete("minPrice");
      params.delete("maxPrice");
      params.delete("beds");
      params.delete("baths");
      params.delete("type");
      setFilters({});
    } else {
      params.set("quick", quickFilter);
    }
    params.delete("listingId");
    setSelectedListingId(undefined);
    setPreviewedListingId(undefined);
    setClusterPreview(null);
    clearDetailPanel();
    setPendingQuickFit({
      key: quickFilter,
      waitForFetch: clearsAdvancedFilters && activeFilterCount > 0,
      sawLoading: false,
    });
    replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
  }, [activeFilterCount, clearDetailPanel, pathname, searchParams, setDraftSearchQuery, setActiveSearchSurface, setActiveSearchSuggestionIndex, setPlaceSuggestions, setSearchTarget, setSelectedListingId, setPreviewedListingId, setClusterPreview]);

  useEffect(() => {
    if (!pendingQuickFit || pendingQuickFit.key !== activeQuickFilter) return;
    if (pendingQuickFit.waitForFetch && !pendingQuickFit.sawLoading) {
      if (!isLoadingListings) return;
      const timeoutId = window.setTimeout(() => {
        setPendingQuickFit((current) => current ? { ...current, sawLoading: true } : current);
      }, 0);
      return () => window.clearTimeout(timeoutId);
    }
    if (isLoadingResults) return;
    const timeoutId = window.setTimeout(() => {
      fitRequestNonceRef.current += 1;
      setFitListingsRequest({ nonce: fitRequestNonceRef.current });
      if (filteredListings.length === 1) setSelectedListingId(filteredListings[0]?.id);
      setPendingQuickFit(null);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [activeQuickFilter, filteredListings, isLoadingListings, isLoadingResults, pendingQuickFit]);

  useEffect(() => {
    if (activeQuickFilter === "all" || isLoadingResults) return;
    const ids = new Set(filteredListings.map((listing) => listing.id));
    const timeoutId = window.setTimeout(() => {
      setSelectedListingId((current) => current && !ids.has(current) ? undefined : current);
      if (detailListing && !ids.has(detailListing.id)) closeDetailPanel();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [activeQuickFilter, closeDetailPanel, detailListing, filteredListings, isLoadingResults]);

  useEffect(() => {
    const query = draftSearchQuery.trim();
    if (query.length < 2) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      searchNamedLocations(query, controller.signal).then((locations) => {
        if (controller.signal.aborted) return;
        const next = locations.slice(0, 6).map((location) => ({
          providerId: location.providerId,
          label: location.label,
          secondaryLabel: location.secondaryLabel,
          place: location,
          target: {
            center: location.center,
            bounds: location.bounds,
          },
        }));
        setPlaceSuggestions(next);
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setPlaceSuggestions([]);
      });
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [draftSearchQuery]);

  useEffect(() => {
    if (selectedArea || !urlQuery || lastResolvedSearchQueryRef.current === urlQuery) return;
    const controller = new AbortController();
    const intent = searchTargetNonceRef.current;
    searchNamedLocations(urlQuery, controller.signal).then((locations) => {
      const location = locations[0];
      if (!location || controller.signal.aborted || searchTargetNonceRef.current !== intent) return;
      lastResolvedSearchQueryRef.current = urlQuery;
      searchTargetNonceRef.current += 1;
      setSearchTarget({
        center: location.center,
        bounds: location.bounds,
        nonce: searchTargetNonceRef.current,
      });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof DOMException && error.name === "AbortError") return;
    });
    return () => controller.abort();
  }, [selectedArea, urlQuery]);

  useEffect(() => {
    if (!selectedAreaId && !selectedArea) return;
    const areaKey = `${selectedAreaId ?? ""}:${selectedArea}`;
    if (lastResolvedAreaRef.current === areaKey) return;
    const controller = new AbortController();
    const stableId = selectedAreaId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selectedAreaId);
    const lookupParams = new URLSearchParams();
    if (selectedArea) lookupParams.set("q", selectedArea);
    if (selectedAreaId && !stableId) lookupParams.set("providerId", selectedAreaId);
    const url = stableId ? `/api/places/${selectedAreaId}` : `/api/places?${lookupParams.toString()}`;
    fetch(url, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Place lookup failed");
      return response.json() as Promise<{ data: { place?: DiscoveryPlace; places?: DiscoveryPlace[] } }>;
    }).then((payload) => {
      if (controller.signal.aborted) return;
      const normalizedArea = selectedArea?.trim().toLocaleLowerCase("en-ZA");
      const matchingPlaces = payload.data.places?.filter((item) =>
        item.fullAddress.toLocaleLowerCase("en-ZA") === normalizedArea ||
        item.label.toLocaleLowerCase("en-ZA") === normalizedArea,
      ) ?? [];
      const location = stableId ? payload.data.place : selectedAreaId
        ? payload.data.places?.find((item) => item.providerId === selectedAreaId)
        : matchingPlaces.length === 1 ? matchingPlaces[0] : undefined;
      if (!location) {
        setVisibleListings([]);
        setListingError(PLACE_LOOKUP_ERROR);
        setIsLoadingListings(false);
        return;
      }
      lastResolvedAreaRef.current = areaKey;
      selectedPlaceRef.current = location;
      setAreaResolution({ key: selectedAreaKey, center: location.center });
      searchTargetNonceRef.current += 1;
      const widen = searchParams.get(NEARBY_PARAM) === "1";
      setSearchTarget({ center: location.center, bounds: widen ? boundsWithAreasAround(location.bounds) : location.bounds, nonce: searchTargetNonceRef.current });
      if (!stableId || selectedArea !== location.fullAddress) {
        const params = createDiscoveryParams(searchParams);
        params.set("area", location.fullAddress);
        params.set("areaId", location.id);
        replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setVisibleListings([]);
        setListingError(PLACE_LOOKUP_ERROR);
        setIsLoadingListings(false);
      }
    });
    return () => controller.abort();
  }, [pathname, searchParams, selectedArea, selectedAreaId, selectedAreaKey]);

  const locationSuggestions = useMemo(
    () => buildLocationSuggestions({
      query: draftSearchQuery,
      offerNearby: true,
      recentSearches,
      placeSuggestions:
        draftSearchQuery.trim().length >= 2 ? placeSuggestions : [],
      inViewCandidates: [
        viewportContext?.label ?? "",
        ...visibleListings.flatMap((listing) => [listing.title, listing.area]),
      ],
    }),
    [
      draftSearchQuery,
      placeSuggestions,
      recentSearches,
      viewportContext?.label,
      visibleListings,
    ],
  );

  const resolvedActiveSearchSuggestionIndex =
    activeSearchSuggestionIndex < locationSuggestions.length
      ? activeSearchSuggestionIndex
      : -1;

  const handleFilterChange = useCallback((newFilters: FilterState) => {
    setFilters(newFilters);
    setPreviewedListingId(undefined);
    setClusterPreview(null);
    const params = createDiscoveryParams(searchParams);

    if (newFilters.price?.min) params.set("minPrice", newFilters.price.min.toString());
    else params.delete("minPrice");

    if (newFilters.price?.max) params.set("maxPrice", newFilters.price.max.toString());
    else params.delete("maxPrice");

    if (newFilters.beds) params.set("beds", newFilters.beds.toString());
    else params.delete("beds");

    if (newFilters.baths) params.set("baths", newFilters.baths.toString());
    else params.delete("baths");

    if (newFilters.propertyTypes && newFilters.propertyTypes.length > 0) params.set("type", newFilters.propertyTypes.join(","));
    else params.delete("type");


    replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
  }, [searchParams, pathname, setPreviewedListingId, setClusterPreview]);

  const initialCenter = useMemo(() => {
    if (!initialListing) return undefined;
    return { lat: initialListing.latitude, lng: initialListing.longitude };
  }, [initialListing]);

  const handleViewDetail = useCallback((listingId: string, syncHistory = true) => {
    detailOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    detailOpenerId.current = listingId;
    setSelectedListingId(listingId);
    setPreviewedListingId(undefined);
    setClusterPreview(null);
    setListingError(null);
    detailRequestRef.current?.abort();

    if (syncHistory && pathname === "/" && searchParams.get("listingId") !== listingId) {
      const params = createDiscoveryParams(searchParams);
      params.set("listingId", listingId);
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    }

    // The feed loads its own details for the card on screen and the next one.
    if (feedEnabled) {
      setFeedTarget(listingId);
      return;
    }

    const controller = new AbortController();
    detailRequestRef.current = controller;
    setIsLoadingDetail(true);

    let didTimeOut = false;
    const timeoutId = setTimeout(() => {
      if (detailRequestRef.current !== controller) return;
      didTimeOut = true;
      controller.abort();
    }, LISTING_DETAIL_TIMEOUT_MS);

    const detailUrl = listingMode === "buy" ? `/api/listings/${listingId}?mode=buy` : `/api/listings/${listingId}`;
    fetch(detailUrl, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Listing details could not be loaded.");
        const payload = (await res.json()) as ListingDetailResponse;
        if (detailRequestRef.current !== controller || controller.signal.aborted) return;
        if (payload.data.id !== listingId) throw new Error("Listing details did not match the selected home.");
        setDetailListing(payload.data);
        setRecentlyViewed((current) => recordRecentlyViewed(current, listingId));
      })
      .catch((error: unknown) => {
        if (detailRequestRef.current !== controller || (controller.signal.aborted && !didTimeOut)) return;
        if (error instanceof DOMException && error.name === "AbortError" && !didTimeOut) {
          return;
        }
        setListingError(didTimeOut ? "Listing details could not be loaded within 12 seconds." : "Listing details could not be loaded.");
      })
      .finally(() => {
        clearTimeout(timeoutId);
        if (detailRequestRef.current === controller) {
          detailRequestRef.current = null;
          setIsLoadingDetail(false);
        }
      });
  }, [feedEnabled, listingMode, pathname, router, searchParams, setSelectedListingId, setPreviewedListingId, setClusterPreview, setRecentlyViewed]);

  // A market switch invalidates every read started for the previous market.
  useEffect(() => () => {
    detailRequestRef.current?.abort();
    detailRequestRef.current = null;
  }, [listingMode]);

  const handleViewMobileDetail = useCallback((listingId: string) => {
    // Detail is a separate mental state. Closing it returns to Browse at the
    // exact list position captured by the sheet scroll callback.
    setSheetSnap("browse");
    try {
      window.sessionStorage.setItem(SHEET_SNAP_STORAGE_KEY, "browse");
    } catch {
      /* ignore persistence failures */
    }
    handleViewDetail(listingId);
  }, [handleViewDetail]);

  const handleSelectListing = useCallback((listingId: string) => {
    detailRequestRef.current?.abort();
    detailRequestRef.current = null;
    setIsLoadingDetail(false);
    setDetailListing(null);
    setSelectedListingId(listingId);
    setPreviewedListingId(undefined);
    setClusterPreview(null);
    if (listingId) {
      setSheetSnap("browse");
      try {
        window.sessionStorage.setItem(SHEET_SNAP_STORAGE_KEY, "browse");
      } catch {
        /* ignore persistence failures */
      }
    }
  }, [setSelectedListingId, setPreviewedListingId, setClusterPreview]);

  // While the feed is the view, a pin opens its listing in the feed; there is no map card to show.
  const handleFeedPinSelect = useCallback((listingId: string) => {
    if (listingId) handleViewDetail(listingId);
    else handleSelectListing(listingId);
  }, [handleSelectListing, handleViewDetail]);

  useEffect(() => {
    const listingIdParam = searchParams.get("listingId");
    detailLinkKeyRef.current = listingIdParam ? `${listingMode}:${listingIdParam}` : null;
    if (listingIdParam) {
      const attemptKey = `${listingMode}:${listingIdParam}`;
      if (detailListing?.id === listingIdParam || detailLinkAttemptRef.current === attemptKey || (selectedListingId === listingIdParam && isLoadingDetail)) return;
      const timeoutId = window.setTimeout(() => {
        detailLinkAttemptRef.current = attemptKey;
        handleViewDetail(listingIdParam, false);
      }, 0);
      return () => window.clearTimeout(timeoutId);
    }
    detailLinkAttemptRef.current = null;
    if (pathname === "/" && detailListing && !initialListing) {
      const timeoutId = window.setTimeout(clearDetailPanel, 0);
      return () => window.clearTimeout(timeoutId);
    }
  }, [clearDetailPanel, detailListing, handleViewDetail, initialListing, isLoadingDetail, listingMode, pathname, searchParams, selectedListingId]);

  const replaceSearchQuery = useCallback((nextQuery: string) => {
    setPreviewedListingId(undefined);
    setClusterPreview(null);
    const params = createDiscoveryParams(searchParams);
    const normalizedQuery = normalizeListingSearchQuery(nextQuery);
    if (normalizedQuery) {
      params.set("q", normalizedQuery);
    } else {
      params.delete("q");
    }
    params.delete("placeId");
    replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
  }, [searchParams, pathname, setPreviewedListingId, setClusterPreview]);

  const rememberSearch = useCallback((value: string) => {
    const normalized = normalizeListingSearchQuery(value);
    if (!normalized) return;
    setRecentSearches((current) => {
      const next = [
        normalized,
        ...current.filter((item) => item.toLocaleLowerCase("en-ZA") !== normalized.toLocaleLowerCase("en-ZA")),
      ].slice(0, 5);
      try {
        window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Search history is a progressive enhancement.
      }
      return next;
    });
  }, [setRecentSearches]);

  const submitSearch = useCallback(() => {
    closeSearchSuggestions();
    const normalizedQuery = normalizeListingSearchQuery(draftSearchQuery);
    setDraftSearchQuery(normalizedQuery);
    rememberSearch(normalizedQuery);
    replaceSearchQuery(normalizedQuery);
  }, [closeSearchSuggestions, draftSearchQuery, rememberSearch, replaceSearchQuery, setDraftSearchQuery]);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    submitSearch();
  };

  const handleClearSearch = () => {
    setDraftSearchQuery("");
    closeSearchSuggestions();
    setPlaceSuggestions([]);
    setSearchTarget(null);
    lastResolvedSearchQueryRef.current = "";
    replaceSearchQuery("");
  };

  const handleSearchChange = useCallback((value: string, surface: "desktop" | "mobile") => {
    const limitedValue = limitListingSearchDraft(value);
    setDraftSearchQuery(limitedValue);
    setActiveSearchSuggestionIndex(-1);
    if (limitedValue.trim().length < 2) {
      setPlaceSuggestions([]);
    }
    const shouldOpen =
      limitedValue.trim().length >= 2 ||
      (!limitedValue.trim() && recentSearches.length > 0);
    setActiveSearchSurface(shouldOpen ? surface : null);
  }, [recentSearches.length, setDraftSearchQuery, setActiveSearchSuggestionIndex, setPlaceSuggestions, setActiveSearchSurface]);

  const handleLocationSelect = useCallback((location: DiscoveryPlace, clearSearch = false, nearby = false) => {
    clearDetailPanel();
    const params = createDiscoveryParams(searchParams);
    params.delete("listingId");
    if (clearSearch) {
      params.delete("q");
      setDraftSearchQuery("");
      setPlaceSuggestions([]);
      lastResolvedSearchQueryRef.current = "";
    }
    params.set("area", location.fullAddress);
    params.set("areaId", location.id);
    if (nearby) params.set(NEARBY_PARAM, "1"); else params.delete(NEARBY_PARAM);
    lastResolvedAreaRef.current = `${location.id}:${location.fullAddress}`;
    selectedPlaceRef.current = location;
    setAreaResolution({ key: lastResolvedAreaRef.current, center: location.center });
    searchTargetNonceRef.current += 1;
    setSearchTarget({ center: location.center, bounds: nearby ? boundsWithAreasAround(location.bounds) : location.bounds, nonce: searchTargetNonceRef.current });
    rememberNamedLocation(location);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }, [clearDetailPanel, pathname, router, searchParams, setSearchTarget, setDraftSearchQuery, setPlaceSuggestions, setAreaResolution]);

  /** Widens the chosen place to the areas around it, or back to just the place. The map flies to fit. */
  const handleNearbyChange = useCallback((include: boolean) => {
    const place = selectedPlaceRef.current;
    const params = createDiscoveryParams(searchParams);
    if (include) params.set(NEARBY_PARAM, "1"); else params.delete(NEARBY_PARAM);
    if (place) {
      searchTargetNonceRef.current += 1;
      setSearchTarget({ center: place.center, bounds: include ? boundsWithAreasAround(place.bounds) : place.bounds, nonce: searchTargetNonceRef.current });
    }
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }, [pathname, router, searchParams, setSearchTarget]);

  const handleSuggestionSelect = useCallback((suggestion: LocationSuggestion) => {
    // "Durban and areas around" is remembered as the search for Durban.
    const normalizedLabel = normalizeListingSearchQuery(suggestion.nearby && suggestion.place ? suggestion.place.label : suggestion.label);
    setDraftSearchQuery(normalizedLabel);
    closeSearchSuggestions();
    rememberSearch(normalizedLabel);
    if (suggestion.place) {
      handleLocationSelect(suggestion.place, true, Boolean(suggestion.nearby));
      return;
    }
    if (suggestion.target) {
      searchTargetNonceRef.current += 1;
      lastResolvedSearchQueryRef.current = normalizedLabel;
      setSearchTarget({
        ...suggestion.target,
        nonce: searchTargetNonceRef.current,
      });
    }
    replaceSearchQuery(normalizedLabel);
  }, [closeSearchSuggestions, rememberSearch, replaceSearchQuery, setDraftSearchQuery, setSearchTarget, handleLocationSelect]);

  const handleSearchFocus = useCallback((surface: "desktop" | "mobile") => {
    const hasRecentSearches = !draftSearchQuery.trim() && recentSearches.length > 0;
    setActiveSearchSurface(
      draftSearchQuery.trim().length >= 2 || hasRecentSearches ? surface : null,
    );
  }, [draftSearchQuery, recentSearches.length, setActiveSearchSurface]);

  const handleSearchKeyDown = useCallback((
    event: React.KeyboardEvent<HTMLInputElement>,
    surface: "desktop" | "mobile",
  ) => {
    const suggestionsOpen = activeSearchSurface === surface;
    if (event.key === "Escape") {
      if (suggestionsOpen) event.preventDefault();
      closeSearchSuggestions();
      event.currentTarget.focus();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (locationSuggestions.length === 0) return;
      event.preventDefault();
      setActiveSearchSurface(surface);
      setActiveSearchSuggestionIndex((current) =>
        moveSuggestionIndex(current, locationSuggestions.length, event.key === "ArrowDown" ? 1 : -1),
      );
      return;
    }

    if (
      event.key === "Enter" &&
      suggestionsOpen &&
      resolvedActiveSearchSuggestionIndex >= 0
    ) {
      const suggestion = locationSuggestions[resolvedActiveSearchSuggestionIndex];
      if (!suggestion) return;
      event.preventDefault();
      handleSuggestionSelect(suggestion);
    }
  }, [activeSearchSurface, closeSearchSuggestions, handleSuggestionSelect, locationSuggestions, resolvedActiveSearchSuggestionIndex, setActiveSearchSurface, setActiveSearchSuggestionIndex]);

  const handleListingModeChange = useCallback((mode: "rent" | "buy") => {
    const params = createDiscoveryParams(searchParams);
    if (mode === "buy") params.set("mode", "buy");
    else params.delete("mode");
    if (mode === "buy" && activeQuickFilters.includes("nsfas-approved")) {
      const remaining = activeQuickFilters.filter((key) => key !== "nsfas-approved");
      if (remaining.length) params.set("quick", remaining.join(","));
      else params.delete("quick");
    }
    clearDetailPanel();
    setSelectedListingId(undefined);
    replaceDiscoveryUrl(`${pathname}?${params.toString()}`);
  }, [activeQuickFilters, clearDetailPanel, pathname, searchParams, setSelectedListingId]);

  // Assistant searches push history, so Back undoes them. A search that changes nothing adds no step.
  const handleAssistantSearch = useCallback((params: URLSearchParams, options?: { replace?: boolean }) => {
    const query = params.toString();
    const next = new URLSearchParams(query);
    const current = new URLSearchParams(searchParams.toString());
    next.sort();
    current.sort();
    if (next.toString() === current.toString()) return;
    clearDetailPanel();
    setSelectedListingId(undefined);
    setPreviewedListingId(undefined);
    setClusterPreview(null);
    const url = `${pathname}${query ? `?${query}` : ""}`;
    if (options?.replace) replaceDiscoveryUrl(url);
    else pushDiscoveryUrl(url);
  }, [clearDetailPanel, pathname, searchParams, setPreviewedListingId, setClusterPreview, setSelectedListingId]);

  const closeAssistant = useCallback(() => {
    setAssistantOpen(false);
    focusDockAssistant();
  }, []);
  const toggleAssistant = useCallback(() => {
    closeSearchSuggestions();
    setShowFilters(false);
    setAssistantOpen((value) => !value);
  }, [closeSearchSuggestions]);
  useRegisterDockAssistant(assistantOpen, toggleAssistant);

  // The assistant's relax suggestion: how many would match another search in this same map area.
  /**
   * The homes another search would show, quick filters applied. In the current map area, or in
   * the search's own chosen area when `ownArea` is set and it has one (welcome back).
   */
  const fetchAssistantMatches = useCallback(async (query: string, { ownArea = false } = {}) => {
    const next = new URLSearchParams(query);
    const areaId = ownArea ? next.get("areaId") : null;
    if (!areaId && !viewportBounds) return null;
    const quick = parseQuickFilters(next.get("quick"), next.get("mode") === "buy" ? "buy" : "rent");
    for (const key of ["quick", "placeId", "area", "areaId", "listingId"]) next.delete(key);
    const q = normalizeListingSearchQuery(next.get("q"));
    if (q) next.set("q", q);
    else next.delete("q");
    if (areaId) next.set("areaId", areaId);
    else if (viewportBounds) next.set("bbox", formatBboxParam(viewportBounds));
    const response = await fetch(`/api/listings?${next.toString()}`, { signal: AbortSignal.timeout(VIEWPORT_QUERY_TIMEOUT_MS) });
    const payload = (await response.json().catch(() => null)) as ViewportListingResponse | ApiFailureResponse | null;
    if (!response.ok || !payload?.ok) return null;
    return applyQuickFilters(payload.data.listings.map(toListing), quick, { favoriteIds: savedListingIds, recentlyViewed });
  }, [recentlyViewed, savedListingIds, viewportBounds]);
  const countAssistantMatches = useCallback(async (query: string): Promise<number | null> => (await fetchAssistantMatches(query))?.length ?? null, [fetchAssistantMatches]);
  const countNewAssistantMatches = useCallback(async (query: string, since: string): Promise<number | null> => {
    const matches = await fetchAssistantMatches(query, { ownArea: true });
    return matches ? countNewSince(matches, since) : null;
  }, [fetchAssistantMatches]);

  useEffect(() => {
    listingRequestRef.current?.abort();
    if (!viewportBounds) return;
    if ((selectedAreaId || selectedArea) && (
      areaResolution?.key !== selectedAreaKey ||
      (lastViewportAreaRef.current !== selectedAreaKey && viewportBounds && areaResolution &&
        (areaResolution.center.lng < viewportBounds.west || areaResolution.center.lng > viewportBounds.east ||
         areaResolution.center.lat < viewportBounds.south || areaResolution.center.lat > viewportBounds.north))
    )) {
      let active = true;
      queueMicrotask(() => { if (active) setVisibleListings([]); });
      return () => { active = false; };
    }
    lastViewportAreaRef.current = selectedAreaKey;
    const controller = new AbortController();
    listingRequestRef.current = controller;
    const bbox = viewportBounds ? formatBboxParam(viewportBounds) : null;

    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setIsLoadingListings(true);
      setIsWideningSearch(false);
      // A new area drops the last widened search; a refresh of the same one keeps it on screen.
      if (widenedFromRef.current !== bbox) setWidenedSearch(null);
      setListingError(null);
    });

    const queryParams = new URLSearchParams(viewportQueryString);
    if (bbox) queryParams.set("bbox", bbox);
    else if (selectedAreaId) queryParams.set("areaId", selectedAreaId);
    const cacheKey = "listings:" + queryParams;
    const cachedListings = readFeedCache<Listing[]>(cacheKey);
    // Only areas that had homes are cached: an empty one is widened again below.
    if (cachedListings?.length) {
      queueMicrotask(() => {
        if (controller.signal.aborted) return;
        setVisibleListings((current) => reuseStable(current, cachedListings, (listing) => listing.id));
        setResultsBounds(viewportBounds);
        setWidenedSearch(null);
      });
    }

    // Keep later viewport refreshes snappy, but allow the initial discovery
    // request enough time to warm up and populate the page automatically.
    // The original two-second cutoff routinely aborted a valid cold response,
    // leaving first-time visitors with an error banner and no listings.
    const queryTimeoutMs = hasLoadedViewportListingsRef.current
      ? VIEWPORT_QUERY_TIMEOUT_MS
      : INITIAL_VIEWPORT_QUERY_TIMEOUT_MS;
    let didTimeOut = false;
    const timeoutId = setTimeout(() => {
      didTimeOut = true;
      controller.abort();
    }, queryTimeoutMs);

    const loadArea = async (area: ViewportBounds) => {
      const params = new URLSearchParams(queryParams);
      params.set("bbox", formatBboxParam(area));
      const response = await fetch(`/api/listings?${params.toString()}`, { signal: controller.signal });
      const payload = (await response.json()) as ViewportListingResponse | ApiFailureResponse;
      if (!response.ok || !payload.ok) {
        throw new Error("error" in payload ? payload.error?.code ?? "server_error" : "server_error");
      }
      return payload.data.listings.map(toListing);
    };

    searchWidening(viewportBounds, loadArea, {
      signal: controller.signal,
      onWidening: () => { if (listingRequestRef.current === controller) setIsWideningSearch(true); },
    })
      .then(({ items, widened }) => {
        if (listingRequestRef.current !== controller || controller.signal.aborted) return;
        const nextListings = items as Listing[];
        hasLoadedViewportListingsRef.current = true;
        if (!widened) writeFeedCache(cacheKey, nextListings);
        setVisibleListings((current) => reuseStable(current, nextListings, (listing) => listing.id));
        setResultsBounds(widened ?? viewportBounds);
        widenedFromRef.current = widened ? bbox : null;
        if (widened) widenNonceRef.current += 1;
        setWidenedSearch(widened ? {
          bounds: widened,
          distanceKm: nearestResultKm(viewportBounds, nextListings.map((listing) => listing.coordinates)),
          nonce: widenNonceRef.current,
        } : null);
        setSelectedListingId((currentId) =>
          nextListings.some((listing) => listing.id === currentId) ? currentId : undefined,
        );
      })
      .catch((error: unknown) => {
        if (listingRequestRef.current !== controller || (controller.signal.aborted && !didTimeOut)) return;
        // A supersession abort (newer request) is silent; only a timeout-driven
        // abort surfaces an error. Either way `visibleListings` is left intact
        // so previously shown cards are retained (Req 5.8).
        if (error instanceof DOMException && error.name === "AbortError") {
          if (didTimeOut) {
            setListingError("Visible listings could not be loaded.");
          }
          return;
        }
        const errorCode = error instanceof Error ? error.message : "server_error";
        setListingError(discoveryRequestErrorMessage(
          errorCode,
          typeof navigator === "undefined" || navigator.onLine,
        ));
      })
      .finally(() => {
        clearTimeout(timeoutId);
        if (listingRequestRef.current === controller) {
          listingRequestRef.current = null;
          setIsLoadingListings(false);
          setIsWideningSearch(false);
        }
      });
    return () => controller.abort();
  }, [areaResolution, selectedArea, selectedAreaId, selectedAreaKey, viewportBounds, viewportQueryString]);

  useEffect(() => {
    return () => {
      listingRequestRef.current?.abort();
      detailRequestRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const refreshLiveSignals = () => {
      if (document.visibilityState !== "visible") return;
      setViewportBounds((current) => current ? { ...current } : current);
    };
    const intervalId = window.setInterval(refreshLiveSignals, 45_000);
    document.addEventListener("visibilitychange", refreshLiveSignals);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshLiveSignals);
    };
  }, []);

  useEffect(() => {
    router.prefetch("/saved");
  }, [router]);

  // Best-effort visitor geolocation for the distance origin (Req 6.3, Data Gap 2).
  // Only a cold start may prompt; a shared listing link or a search reads a
  // location the visitor already granted. Otherwise distance falls back to the
  // map center (see distanceOrigin). Decided once, from the page as it opened.
  const allowLocationPromptRef = useRef(
    shouldRequestInitialUserLocation({
      initialCenter,
      searchQuery: (selectedArea || urlQuery) ?? undefined,
      selectedListingId: initialListing?.id,
    }),
  );
  useEffect(() => {
    if (typeof navigator === "undefined") return;
    let cancelled = false;
    void readVisitorLocation({
      geolocation: navigator.geolocation,
      permissions: navigator.permissions,
      allowPrompt: allowLocationPromptRef.current,
      onLocation: setGeoOrigin,
      isCancelled: () => cancelled,
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Resolve the distance origin: visitor geolocation when available, else the
  // current map center, else null. The map center is computed as the midpoint
  // of the bounds the results were loaded for (west/east, south/north) since
  // the camera exposes its bounds rather than a center coordinate.
  const distanceOrigin = useMemo<GeoPoint | null>(
    () => resolveDistanceOrigin(geoOrigin, resultsBounds),
    [geoOrigin, resultsBounds],
  );

  // Card model pipeline (Req 3.2, 5.2, 6.3, 6.5):
  // cap -> map to ListingCardModel (numeric price, nullable rating/reviewCount,
  // haversine distance from the origin) -> "Most Nearest" sort.
  const cards = useMemo<ListingCardModel[]>(() => {
    const capped = capListings(filteredListings);
    const models = capped.map<ListingCardModel>((listing) => ({
      id: listing.id,
      title: listing.title,
      area: listing.area,
      imageUrls: listing.imageUrls,
        publicContact: listing.publicContact,
      price: listing.priceValue,
      salePrice: listing.salePrice,
      displayPrice: listing.displayPrice,
      listingType: listing.listingType,
      bedrooms: listing.beds,
      bathrooms: listing.baths,
      parkingCount: listing.parkingCount,
      propertyType: listing.propertyType,
      availabilityDate: listing.availabilityDate,
      createdAt: listing.createdAt,
      nsfasApproved: listing.nsfasApproved,
      listingReviewedAt: listing.listingReviewedAt,
      furnished: listing.furnished,
      landlordTrust: listing.landlordTrust,
      landlordPresence: listing.landlordPresence,
      liveTourId: listing.liveTourId,
      hasInstantViewing: listing.hasInstantViewing,
      liveActivity: listing.liveActivity,
      agent: listing.agent,
      // Data Gap 1: rating/reviewCount are not in the API today — nullable,
      // hidden by the card when absent.
      rating: null,
      reviewCount: null,
      distanceKm: distanceOrigin
        ? haversineKm(distanceOrigin, { lat: listing.coordinates.lat, lng: listing.coordinates.lng })
        : null,
    }));
    return activeQuickFilter === "recently-listed" || activeQuickFilter === "recently-viewed"
      ? models
      : mostNearestSort(models);
  }, [activeQuickFilter, filteredListings, distanceOrigin]);

  // Derive the map markers from the SAME sorted+capped order as the cards so
  // marker and card indices align (Req 3.4). Markers carry a single thumbnail
  // (imageUrl) for the rounded ListingMarker visual (Req 3.3), ordered to match
  // `cards`.
  const markerListings = useMemo(
    () => deriveMarkerListings(cards, filteredListings),
    [cards, filteredListings],
  );

  // Piko's one tip for the open listing, from the homes around it on the map (piko/tips.ts).
  const detailTip = useMemo(() => {
    if (!detailListing) return null;
    const listing = markerListings.find((candidate) => candidate.id === detailListing.id);
    if (!listing) return null;
    const below = belowNearbyAmounts(markerListings, {
      group: (candidate) => `${candidate.listingType}:${candidate.bedrooms}`,
      price: (candidate) => candidate.priceValue,
    }).get(listing.id);
    return pikoTip({
      now: new Date(),
      publishedAt: listing.createdAt,
      belowNearby: below ? { amount: below.amount, peers: listing.propertyType === "room" ? "rooms" : "homes" } : undefined,
    });
  }, [detailListing, markerListings]);

  // Desktop listing grid order driven by the "Sort by" control.
  const sortedVisibleListings = useMemo(() => {
    const list = [...filteredListings];
    if (activeQuickFilter === "recently-listed" || activeQuickFilter === "recently-viewed") return list;
    switch (sortBy) {
      case "Price: Low to High":
        return list.sort((a, b) => a.priceValue - b.priceValue);
      case "Price: High to Low":
        return list.sort((a, b) => b.priceValue - a.priceValue);
      case "Closest": {
        if (!distanceOrigin) return list;
        return list.sort(
          (a, b) =>
            haversineKm(distanceOrigin, { lat: a.coordinates.lat, lng: a.coordinates.lng }) -
            haversineKm(distanceOrigin, { lat: b.coordinates.lat, lng: b.coordinates.lng }),
        );
      }
      case "Latest":
      default:
        return latestSort(list);
    }
  }, [activeQuickFilter, filteredListings, sortBy, distanceOrigin]);

  const assistantTopPicks = useMemo(
    () => sortedVisibleListings.slice(0, 3).map((listing) => ({
      id: listing.id,
      title: listing.title,
      area: listing.area,
      priceValue: listing.priceValue,
      beds: listing.beds,
      furnished: listing.furnished,
      nsfasApproved: listing.nsfasApproved,
      propertyType: listing.propertyType,
    })),
    [sortedVisibleListings],
  );

  const handleAssistantOpenListing = useCallback((listingId: string) => {
    // On phones the detail needs the screen; on desktop the panel stays beside it.
    if (window.matchMedia?.("(max-width: 1023px)").matches) setAssistantOpen(false);
    handleViewDetail(listingId);
  }, [handleViewDetail]);

  const desktopCards = useMemo<ListingCardModel[]>(
    () =>
      capListings(sortedVisibleListings).map((listing) => ({
        id: listing.id,
        title: listing.title,
        area: listing.area,
        imageUrls: listing.imageUrls,
        publicContact: listing.publicContact,
        price: listing.priceValue,
        salePrice: listing.salePrice,
        displayPrice: listing.displayPrice,
        listingType: listing.listingType,
        bedrooms: listing.beds,
        bathrooms: listing.baths,
        parkingCount: listing.parkingCount,
        propertyType: listing.propertyType,
        availabilityDate: listing.availabilityDate,
        createdAt: listing.createdAt,
        nsfasApproved: listing.nsfasApproved,
        listingReviewedAt: listing.listingReviewedAt,
        furnished: listing.furnished,
        landlordTrust: listing.landlordTrust,
        landlordPresence: listing.landlordPresence,
        liveTourId: listing.liveTourId,
        hasInstantViewing: listing.hasInstantViewing,
        liveActivity: listing.liveActivity,
        agent: listing.agent,
        rating: null,
        reviewCount: null,
        distanceKm: distanceOrigin
          ? haversineKm(distanceOrigin, {
              lat: listing.coordinates.lat,
              lng: listing.coordinates.lng,
            })
          : null,
      })),
    [distanceOrigin, sortedVisibleListings],
  );

  const clusterPreviewCards = useMemo(() => {
    if (!clusterPreview) return [];
    const byId = new Map(cards.map((card) => [card.id, card]));
    return clusterPreview.listingIds
      .map((listingId) => byId.get(listingId))
      .filter((card): card is ListingCardModel => Boolean(card))
      .slice(0, 3);
  }, [cards, clusterPreview]);

  const handleMapBoundsChange = useCallback((bounds: ViewportBounds) => {
    setViewportBounds(bounds);
    setClusterPreview(null);
  }, [setClusterPreview]);

  const handleClusterPreview = useCallback((preview: ClusterPreviewPayload) => {
    setSelectedListingId(undefined);
    setPreviewedListingId(undefined);
    setClusterPreview(preview);
    setSheetSnap("browse");
    try {
      window.sessionStorage.setItem(SHEET_SNAP_STORAGE_KEY, "browse");
    } catch {
      /* sessionStorage is a progressive enhancement */
    }
  }, [setSelectedListingId, setPreviewedListingId, setClusterPreview]);

  const handleClusterZoom = useCallback(() => {
    if (!clusterPreview) return;
    clusterFitNonceRef.current += 1;
    setClusterFitRequest({
      bounds: clusterPreview.bounds,
      nonce: clusterFitNonceRef.current,
    });
  }, [clusterPreview]);

  const desktopPanelScroll = useScrollAdaptation({
    neverHidden: true,
    focusLocked: showFilters,
    openLocked: showFilters,
  });
  const mobileSheetScroll = useScrollAdaptation({
    neverHidden: true,
    focusLocked: showFilters,
  });
  const handleMobileSheetScrollPositionChange = useCallback((scrollTop: number) => {
    mobileSheetScrollTopRef.current = scrollTop;
  }, []);
  const getMobileSheetScrollTop = useCallback(() => mobileSheetScrollTopRef.current, []);
  const handleDesktopPanelAdaptation = desktopPanelScroll.onScroll;
  const measureDesktopPanel = desktopPanelScroll.measure;
  useEffect(() => {
    const element = desktopListingsScrollRef.current;
    if (!element) return;

    const frameId = window.requestAnimationFrame(() => measureDesktopPanel(element));
    if (typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(frameId);
    }

    const observer = new ResizeObserver(() => measureDesktopPanel(element));
    observer.observe(element);
    if (element.firstElementChild instanceof HTMLElement) {
      observer.observe(element.firstElementChild);
    }

    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [measureDesktopPanel]);
  const handlePanelScroll = useCallback((event: React.UIEvent<HTMLElement>) => {
    handleDesktopPanelAdaptation(event);
  }, [handleDesktopPanelAdaptation]);
  // App_Bar Back_Button: return to the previous page when there is history,
  // otherwise fall back to the home route (Req 1.4).

  // Carousel retry (Req 5.9): re-trigger the bbox fetch by re-setting
  // viewportBounds to a fresh object copy so the fetch effect re-runs. The
  // effect aborts any in-flight request, creates a new AbortController, and via
  // the queueMicrotask sets isLoadingListings true + clears the error, so the
  // loading indication shows. Previous cards remain in visibleListings until a
  // successful response replaces them (Req 5.8 retention).
  const handleRetry = useCallback(() => {
    setListingError(null);
    setViewportBounds((prev) => (prev ? { ...prev } : prev));
  }, [setListingError, setViewportBounds]);

  // State persistence (Req 9): restore the last sheet position on mount and
  // remember it across navigation via sessionStorage. This is a one-time
  // hydration from an external store; it must run after mount (not in a lazy
  // useState initializer) so the server and client first render agree — hence
  // the intentional post-mount setState.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.sessionStorage.getItem(SHEET_SNAP_STORAGE_KEY);
    } catch {
      /* sessionStorage may be unavailable (private mode); ignore */
    }
    const restoredSnap = parseStoredSnap(saved);
    if (restoredSnap) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time external-store hydration
      setSheetSnap(restoredSnap);
    }
  }, []);

  const handleSheetSnapChange = useCallback((next: SheetSnap) => {
    setSheetSnap(next);
    try {
      window.sessionStorage.setItem(SHEET_SNAP_STORAGE_KEY, next);
    } catch {
      /* ignore persistence failures */
    }
  }, []);

  // See_All: the BottomSheet already expands itself to its max snap and switches
  // the carousel to the in-place full list (Data Gap 3 default). No route change.

  // Stays put above the scrolling results, so the count and the controls that
  // change it are reachable from anywhere in the list.
  const desktopListingPanelHeader = (
    <div data-slot="desktop-rail-head" className="relative z-30 shrink-0 border-b border-border/70 bg-surface-results px-4 pb-3 pt-4">
      <h2 className="font-heading text-xl font-semibold tracking-tight text-ink">
        <AnimatedNumber value={filteredListings.length} /> {resultNoun} {resultPlace}
      </h2>
      {resultContextCopy ? <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{resultContextCopy}</p> : null}
      <DiscoveryToolbarDock className="mt-3" />
      {isLoadingDetail || listingError ? (
        <div
          className={cn(
            "mt-3 rounded-md border px-3 py-2 text-xs font-medium",
            listingError
              ? "border-status-warning-border bg-status-warning-surface text-status-warning-text"
              : "border-border bg-panel text-muted-foreground",
          )}
          role={listingError ? "alert" : "status"}
        >
          {listingError ?? "Loading listing details..."}
        </div>
      ) : null}
    </div>
  );

  const listingEmptyState = activeQuickFilter === "all" ? (
    <><PropertyEmptyState hasFilters={activeFilterCount > 0 || Boolean(urlQuery)} onClear={() => handleQuickFilterChange("all", true)} location={resultLocationLabel} selectedPlace={Boolean(selectedArea)} query={urlQuery} filterLabels={propertyFilterLabels(filters)} specialsHref={discoveryCategoryHref("specials", selectedAreaId, selectedArea)} />{viewportBounds ? <details className="mx-5 border-t border-border"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-forest">Get alerts for this area</summary><EmptyStateCapture bbox={viewportBounds} filters={filters} compact /></details> : null}</>
  ) : (
    <QuickFilterEmptyState
      filter={activeQuickFilter}
      authenticated={favoritesAuthenticated}
      favoritesError={favoritesError}
      onClear={() => handleQuickFilterChange("all")}
    />
  );

  const clusterPreviewPanel = clusterPreview && clusterPreviewCards.length > 0 ? (
    <section
      aria-label={`${clusterPreview.count} homes in this cluster`}
      className="mx-4 mb-3 rounded-xl border border-border/70 bg-surface-floating p-3 shadow-[var(--elevation-1)] lg:mx-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink">{clusterPreview.count} homes here</h3>
          <p className="text-xs text-muted-foreground">Preview a home or move closer.</p>
        </div>
        <button
          type="button"
          onClick={() => setClusterPreview(null)}
          aria-label="Dismiss cluster preview"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-warm-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-2 grid gap-1">
        {clusterPreviewCards.map((card) => {
          const cardPrice = card.displayPrice ?? (card.listingType === "sale" ? card.salePrice ?? card.price : card.price);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleViewDetail(card.id)}
              onMouseEnter={() => setPreviewedListingId(card.id)}
              onMouseLeave={() => setPreviewedListingId(undefined)}
              onFocus={() => setPreviewedListingId(card.id)}
              onBlur={() => setPreviewedListingId(undefined)}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-warm-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{card.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{card.area ?? "Location to confirm"}</span>
              </span>
              <span className="shrink-0 text-sm font-bold text-ink">{formatPrice(cardPrice)}</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={handleClusterZoom}
        className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-forest px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-forest/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Zoom to all {clusterPreview.count}
      </button>
    </section>
  ) : null;

  const renderDesktopListingPanelBody = () => (
    <div
      ref={desktopListingsScrollRef}
      data-slot="desktop-listings-scroll"
      data-orientation="vertical"
      data-at-start={desktopPanelScroll.atStart}
      onScroll={handlePanelScroll}
      className="scroll-edge-fade scroll-contained min-h-0 flex-1 overflow-y-auto pb-6 pt-3"
    >
      <div>
        {clusterPreviewPanel}

        <ListingCarousel
          cards={desktopCards}
          selectedListingId={selectedListingId}
          previewedListingId={previewedListingId}
          isLoading={isLoadingResults}
          error={listingError}
        errorMessage={listingError === PLACE_LOOKUP_ERROR ? PLACE_LOOKUP_ERROR : undefined}
          onRetry={handleRetry}
          onSelectCard={handleViewDetail}
          onPreviewCardChange={setPreviewedListingId}
          emptyState={desktopCards.length === 0 ? listingEmptyState : undefined}
          passedListingIds={feedEnabled ? feedPassedIds : undefined}
          cardPresentation="compact"
        />
      </div>
    </div>
  );

  const renderDesktopListingsPanel = () => (
    <aside aria-label="Listings near the map" data-slot="discovery-rail" className={cn(discoveryRailClassName, "z-[var(--z-controls)]")}>
      {desktopListingPanelHeader}
      {renderDesktopListingPanelBody()}
    </aside>
  );

  const mobileSheetHeader = (
    <div
      data-chrome={mobileSheetScroll.chrome}
      className={cn("adaptive-chrome flex items-start gap-3 px-4 pt-1", mobileSheetScroll.chrome === "minimal" && "pt-0")}
    >
      {/* Rent/Buy, Filters and Sort sit in the controls row above, shared with every category. */}
      <div className="min-w-0 flex-1">
        <h2 className={cn("font-heading text-lg font-semibold leading-tight tracking-tight text-ink", mobileSheetScroll.chrome !== "expanded" && "text-base")}>
          <AnimatedNumber value={filteredListings.length} /> {resultNoun} {resultPlace}
        </h2>
        {resultContextCopy ? <p className={cn("mt-0.5 text-[13px] leading-5 text-muted-foreground", mobileSheetScroll.chrome === "minimal" && "hidden")}>{resultContextCopy}</p> : null}
      </div>
    </div>
  );

  const mobileSheetContent = (
    <div className="mt-3 px-2">
      {/* Quick filters live in the Filters panel, opened from the top bar. */}
      {cards.length > 0 && showRenterWelcome && favorites.size === 0 ? (
        <div className="mb-3 rounded-xl border border-forest/20 bg-accent px-4 py-3 text-left">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-forest">Start a focused shortlist</p>
              <p className="mt-1 text-sm leading-5 text-muted-foreground">Search an area, open a home, then tap Save on the places worth comparing.</p>
            </div>
            <button type="button" onClick={() => setShowRenterWelcome(false)} aria-label="Dismiss getting started tip" className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-panel hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {clusterPreviewPanel}

      <ListingCarousel
        cards={cards}
        selectedListingId={selectedListingId}
        previewedListingId={previewedListingId}
        isLoading={isLoadingResults}
        error={listingError}
        errorMessage={listingError === PLACE_LOOKUP_ERROR ? PLACE_LOOKUP_ERROR : undefined}
        onRetry={handleRetry}
        onSelectCard={handleViewMobileDetail}
        onPreviewCardChange={setPreviewedListingId}
        emptyState={cards.length === 0 ? listingEmptyState : undefined}
        passedListingIds={feedEnabled ? feedPassedIds : undefined}
        cardPresentation="compact"
      />
    </div>
  );

  const { restartToken: feedRestartToken, onAreaSearch: handleFeedAreaSearch } = useAreaSearchRestart(isLoadingResults);
  // The row over the map holds the feed's cards in its order, without the ones passed this
  // visit (a passed home chosen from its pin comes back, as it does in the feed).
  const mapRowCards = useMemo(
    () => (mapView ? cards.filter((card) => !feedPassedIds.has(card.id) || card.id === selectedListingId) : []),
    [cards, feedPassedIds, mapView, selectedListingId],
  );
  // While the feed is hidden behind the map, the row is the queue: its card is on screen, the next ones are numbered.
  const mapPinQueue = useMemo<FeedQueue>(() => {
    if (!mapView) return feedQueue;
    const ids = mapRowCards.map((card) => card.id);
    const index = selectedListingId ? ids.indexOf(selectedListingId) : -1;
    return { current: selectedListingId ?? null, upcoming: index >= 0 ? ids.slice(index + 1, index + 1 + FEED_MAP_UPCOMING) : [] };
  }, [feedQueue, mapRowCards, mapView, selectedListingId]);
  // Moving the map in the map view starts the row at its first card too, once the new homes are in.
  const rowRestartRef = useRef(feedRestartToken);
  useEffect(() => {
    if (rowRestartRef.current === feedRestartToken) return;
    rowRestartRef.current = feedRestartToken;
    const first = mapRowCards[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- also rewrites the address, which cannot happen during render
    if (mapView && first) handleMapRowChange(first.id);
  }, [feedRestartToken, handleMapRowChange, mapRowCards, mapView]);

  const mapProps: MapViewProps = {
    mapApiKey,
    listings: markerListings,
    selectedListingId,
    previewedListingId,
    onSelectListing: feedOpen ? handleFeedPinSelect : handleSelectListing,
    onPreviewListingChange: setPreviewedListingId,
    onViewListing: handleViewDetail,
    onBoundsChange: handleMapBoundsChange,
    onViewportContextChange: setViewportContext,
    onClusterPreview: handleClusterPreview,
    initialCenter,
    searchQuery: selectedArea || urlQuery,
    searchTarget,
    mobileBottomPadding: mapView ? mapRowHeight : mobileSheetHeight,
    fitListingsRequest,
    clusterFitRequest,
    detailOpen: Boolean(detailListing) || feedOpen,
    detailPanelExpanded: isDetailPanelExpanded,
    userLocation: geoOrigin,
    onUserLocation: setGeoOrigin,
    passedListingIds: feedEnabled ? feedPassedIds : undefined,
    searchingWider: isWideningSearch,
    widenedSearch,
    ...(feedMapOn ? {
      feedMap: true,
      upcomingListingIds: mapPinQueue.upcoming,
      savedListingIds,
      onAreaSearch: handleFeedAreaSearch,
    } : {}),
  };

  // Rent/Buy and Sort. They dock in the results panel or sheet. While the feed is open they sit on its
  // top row on desktop and in the Filters panel on phones.
  const browseControls = (
    <>
      <div role="group" aria-label="Listing market" className="inline-flex shrink-0 items-center rounded-full border border-border bg-panel">
        {(["rent", "buy"] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={listingMode === mode} onClick={() => handleListingModeChange(mode)}
            className={cn(
              "min-h-11 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              listingMode === mode ? "bg-selection text-selection-foreground" : "text-muted-foreground hover:text-ink",
            )}>{mode === "rent" ? "Rent" : "Buy"}</button>
        ))}
      </div>
      <DiscoverySortSelect options={DISCOVERY_SORT_OPTIONS} value={sortBy} onChange={value => setSortBy(value as DiscoverySortOption)} />
    </>
  );

  // The feed's empty state says where it is looking and what narrows it, and offers ways on.
  const feedEmptyContext: FeedEmptyContext = {
    area: selectedArea ? `${selectedArea.split(",")[0]}${nearbyIncluded ? " and areas around" : ""}` : viewportContext?.label,
    onIncludeNearby: selectedArea && !nearbyIncluded ? () => handleNearbyChange(true) : undefined,
    onChooseArea: () => document.getElementById("desktop-location-trigger")?.click(),
    query: urlQuery,
    onClearQuery: handleClearSearch,
    filterLabels: propertyFilterLabels(filters, activeQuickFilter !== "all" ? propertyQuickFilterLabel(activeQuickFilter) : null),
    create: { prompt: "Own or manage a home here?", label: "List it on Pinpoint", href: favoritesAuthenticated ? "/post" : authPathForRedirect("/post") },
    extra: viewportBounds ? <details className="rounded-xl border border-border bg-panel px-4">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-ink">Get alerts when homes are listed here</summary>
      <EmptyStateCapture bbox={viewportBounds} filters={filters} compact />
    </details> : undefined,
  };

  function toggleFilters() {
    closeSearchSuggestions();
    const open = !showFilters;
    setShowFilters(open);
    // On mobile the filters open inside the sheet, so give them its full height.
    if (open && window.matchMedia?.("(max-width: 1023px)").matches) handleSheetSnapChange("full");
  }
  // Phones: Filters leads the quick filter chips on the feed and its map view.
  const mobileQuickFilters = (
    <ChipsWithLeading leading={<FiltersChip open={showFilters} activeCount={filterBadgeCount} controls="desktop-more-filters" onToggle={toggleFilters} />}>
      <PropertyQuickFilters listingMode={listingMode} activeQuickFilter={activeQuickFilter} onQuickFilterChange={handleQuickFilterChange} />
    </ChipsWithLeading>
  );

  // Shared navigation with discovery-specific browse controls.
  const discoveryHeader = (
      <div ref={discoveryHeaderRef} className="relative z-[var(--z-chrome)] shrink-0">
        <PinpointHeader category="property" areaId={selectedAreaId} area={selectedArea}
          propertyHref={`${pathname}?${searchParams.toString()}`}
          viewSwitch={feedMapOn ? <FeedViewSwitch value={mapView ? "map" : "feed"} onChange={changeFeedView} /> : undefined}
          count={!isLoadingResults && !listingError ? filteredListings.length : undefined}
          location={<LocationSelector idPrefix="desktop" selectedLocation={selectedArea?.split(",")[0]} viewingArea={!selectedArea ? resultLocationLabel : undefined} onSelect={(location, options) => handleLocationSelect(location, false, Boolean(options?.nearby))}
            nearby={{ included: nearbyIncluded, onChange: handleNearbyChange }} />}
          searchActive={Boolean(draftSearchQuery)}
          search={<div
          ref={desktopSearchSurfaceRef}
          data-slot="desktop-search-surface"
          className="relative min-w-0 flex-1 xl:max-w-[520px]"
        >
          <form role="search" className="flex min-h-11 min-w-0 items-center gap-3 rounded-full border border-border/70 bg-panel px-4 shadow-[var(--shadow-control)] transition-colors focus-within:border-forest focus-within:ring-1 focus-within:ring-forest" onSubmit={handleSearchSubmit}>
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              ref={desktopSearchInputRef}
              type="search"
              className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted-foreground"
              placeholder="Search homes, suburbs or cities"
              value={draftSearchQuery}
              onChange={(event) => handleSearchChange(event.target.value, "desktop")}
              onFocus={() => handleSearchFocus("desktop")}
              onKeyDown={(event) => handleSearchKeyDown(event, "desktop")}
              maxLength={LISTING_SEARCH_QUERY_MAX_LENGTH}
              aria-label="Search listings"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={activeSearchSurface === "desktop" && locationSuggestions.length > 0}
              aria-controls="desktop-location-suggestions"
              aria-activedescendant={
                activeSearchSurface === "desktop" && resolvedActiveSearchSuggestionIndex >= 0
                  ? `desktop-location-suggestions-option-${resolvedActiveSearchSuggestionIndex}`
                  : undefined
              }
            />
            {draftSearchQuery ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="submit"
              aria-label="Search"
              aria-busy={isLoadingListings}
              className="flex min-h-11 shrink-0 items-center justify-center rounded-full bg-forest px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-forest/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70"
            >
              <span className="sr-only">Search</span><ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </form>

          <SearchSuggestions
            id="desktop-location-suggestions"
            suggestions={locationSuggestions}
            open={activeSearchSurface === "desktop"}
            activeIndex={resolvedActiveSearchSuggestionIndex}
            onActiveIndexChange={setActiveSearchSuggestionIndex}
            onSelect={handleSuggestionSelect}
          />

        </div>}
          toolbar={feedOpen ? undefined : browseControls}
          filters={<><button type="button" aria-expanded={showFilters} aria-controls="desktop-more-filters" onClick={toggleFilters}
              className={cn(
                // Icon-only on the narrow mobile top line; labelled from desktop up.
                "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full border bg-panel px-3 text-sm font-semibold text-ink transition-colors hover:border-forest/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:px-3.5",
                showFilters ? "border-forest" : "border-border",
              )}>
              <SlidersHorizontal className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only lg:not-sr-only">Filters</span>
              {filterBadgeCount ? <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-selection px-1.5 text-[11px] font-bold tabular-nums text-selection-foreground"><span className="sr-only"> · </span>{filterBadgeCount}</span> : null}
            </button></>}
        />


      {assistantOpen ? (
        <AssistantPanel
          open
          onClose={closeAssistant}
          listingMode={listingMode}
          searchParams={searchParams}
          onSearchChange={handleAssistantSearch}
          resultCount={!isLoadingResults && !listingError ? filteredListings.length : undefined}
          isLoading={isLoadingResults}
          topPicks={assistantTopPicks}
          onOpenListing={handleAssistantOpenListing}
          openListing={detailListing}
          countMatches={countAssistantMatches}
          countNewMatches={countNewAssistantMatches}
          openTip={detailTip}
          alertBounds={viewportBounds}
          alertFilters={filters}
        />
      ) : null}

      {showFilters ? (
        <DiscoverySheetPanel>
        {/* Desktop drops this under the header; mobile renders it inside the bottom sheet. */}
        <section
          id="desktop-more-filters"
          aria-label="More listing filters"
          className="rounded-2xl border border-border/70 bg-panel p-4 lg:absolute lg:left-[var(--discovery-rail-offset)] lg:top-full lg:z-[var(--z-filter-dropdown,35)] lg:mt-2 lg:max-h-[min(65dvh,calc(100dvh-var(--pinpoint-header-height,12rem)-1rem))] lg:w-[min(44rem,calc(100vw-var(--discovery-rail-offset)-1rem))] lg:overflow-y-auto lg:shadow-[var(--elevation-3)]"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">More filters</h2>
              <p className="text-xs text-muted-foreground">
                Results update as filters change.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={() => handleFilterChange({})}
                  className="min-h-11 rounded-full px-3 text-xs font-semibold text-forest hover:bg-warm-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Clear all
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                aria-label="Close more filters"
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-warm-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {feedOpen ? <DiscoverySheetOnly><div data-slot="filters-browse-controls" className="mb-4 flex flex-wrap items-center gap-2">{browseControls}</div></DiscoverySheetOnly> : null}
          <div className="mb-4"><PropertyQuickFilters listingMode={listingMode} activeQuickFilter={activeQuickFilter} onQuickFilterChange={handleQuickFilterChange} /></div>
          <FilterBar
            filters={filters}
            onFilterChange={handleFilterChange}
            resultCount={filteredListings.length}
            isLoading={isLoadingResults}
            dropdownPlacement="bottom"
            showSearchButton={false}
          />
        </section>
        </DiscoverySheetPanel>
      ) : null}
      </div>
  );

  return (
    <PikoTipProvider tip={detailTip}>
    <LayoutGroup id="discovery">
      <DiscoveryShell
        sheetKey="property"
        resultsLabel="Listings near the map"
        announcements={<>
          <h1 className="sr-only" tabIndex={-1}>Homes in view</h1>
          <p className="sr-only" aria-live="polite">
            {homesShownAnnouncement(filteredListings.length, activeQuickFilter)}
          </p>
        </>}
        header={discoveryHeader}
        progress={isLoadingResults && filteredListings.length > 0 ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[calc(var(--z-chrome)+1)] h-0.5 overflow-hidden bg-forest/10" role="status" aria-label="Updating homes in this area">
            <div className="h-full w-1/3 animate-[discovery-loading-track_1.1s_var(--ease-out-quart)_infinite] bg-forest motion-reduce:animate-pulse" />
          </div>
        ) : null}
        rail={renderDesktopListingsPanel()}
        map={<DiscoveryMapSlot layer={{ kind: "property", environment: "property", areaId: selectedAreaId, props: mapProps }} fallback={<MapViewLoader {...mapProps} />} />}
        detail={feedOpen ? (surface) => (
          <FeedView
            listings={surface === "desktop" ? desktopCards : cards}
            openListingId={feedTarget}
            listingMode={listingMode}
            initialListing={initialListing}
            initialIntent={initialIntent}
            mapApiKey={mapApiKey}
            surface={surface}
            resultsLoading={isLoadingResults}
            filters={filterBadgeCount > 0 ? {
              label: activeFilterCount === 0 ? propertyQuickFilterLabel(activeQuickFilter) : filterBadgeCount === 1 ? "1 filter" : `${filterBadgeCount} filters`,
              onClear: () => { handleFilterChange({}); handleQuickFilterChange("all"); },
            } : undefined}
            toolbar={surface === "desktop" ? browseControls : undefined}
            chips={surface === "mobile" ? mobileQuickFilters : <PropertyQuickFilters listingMode={listingMode} activeQuickFilter={activeQuickFilter} onQuickFilterChange={handleQuickFilterChange} />}
            onCursorChange={handleFeedCursorChange}
            onQueueChange={feedMapOn ? setFeedQueue : undefined}
            restartToken={feedMapOn ? feedRestartToken : 0}
            onClearFilters={activeQuickFilter !== "all" || activeFilterCount > 0 ? () => { handleFilterChange({}); handleQuickFilterChange("all"); } : undefined}
            emptyContext={feedEmptyContext}
            resultsError={listingError ? { message: emptyResultsErrorMessage(listingError), onRetry: handleRetry } : null}
          />
        ) : detailListing ? (surface) => surface === "desktop" ? (
          <div key={detailListing.id} className="h-full min-h-0">
            <ListingDetailPanel listing={detailListing} initialIntent={initialIntent} onBack={closeDetailPanel} compact />
          </div>
        ) : (
          <ListingDetailPanel listing={detailListing} initialIntent={initialIntent} onBack={closeDetailPanel} />
        ) : undefined}
        mobileView={mapView ? "map" : "detail"}
        mobileMapChips={mapView ? mobileQuickFilters : undefined}
        mobileMapOverlay={mapView ? (
          <HomesMapRow cards={mapRowCards} currentId={selectedListingId ?? null} onCurrentChange={handleMapRowChange}
            status={{ loading: isLoadingResults, searchingWider: isWideningSearch, nearestKm: widenedSearch?.distanceKm,
              error: listingError ? { message: emptyResultsErrorMessage(listingError), onRetry: handleRetry } : null }}
            onOpenInFeed={handleOpenInFeed} onHeightChange={setMapRowHeight} />
        ) : undefined}
        detailLabel={feedOpen ? "Listing feed" : "Property details"}
        detailPlacement={feedOpen ? "rail" : "floating"}
        detailExpanded={isDetailPanelExpanded}
        onToggleDetailExpanded={() => setIsDetailPanelExpanded(value => !value)}
        onCloseDetail={feedOpen ? undefined : closeDetailPanel}
        onSearchFocus={() => handleSheetSnapChange("full")}
        sheet={{
          snap: sheetSnap,
          onSnapChange: handleSheetSnapChange,
          "aria-label": sheetSnap === "full" ? "Show map" : "Open full listings list",
          header: mobileSheetHeader,
          onContentScroll: mobileSheetScroll.onScroll,
          onContentScrollPositionChange: handleMobileSheetScrollPositionChange,
          getInitialScrollTop: getMobileSheetScrollTop,
          onVisibleHeightChange: setMobileSheetHeight,
          children: mobileSheetContent,
        }}
      />
    </LayoutGroup>
    </PikoTipProvider>
  );
}
