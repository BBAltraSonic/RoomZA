"use client";
import { SpecialDetailsProvider, SpecialDetailSurface, useSpecialDetails } from "@/features/discovery/special-details";
import { DiscoverySheetOnly } from "@/components/navigation/discovery-search-dock";
import { FeedCardSkeleton } from "@/features/swipe-feed/feed-card-skeleton";
import { DiscoveryClock } from "./discovery-clock";
import { SavedSpecialsProvider, specialKey, useSavedSpecials } from "./saved-specials-client";
import { formatDealPrice } from "./deal-format";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { RotateCw, Search, X } from "lucide-react";
import dynamic from "next/dynamic";
import { AnimatedNumber } from "@/lib/motion/primitives";
import { cn } from "@/lib/utils";
import { PinpointHeader, DiscoverySortPills } from "@/components/navigation/pinpoint-header";
import { useDiscoveryAccount } from "@/components/navigation/navigation-account-context";
import { feedEmptyCopy, type FeedEmptyContext } from "@/features/swipe-feed/feed-empty-state";
import { authPathForRedirect } from "@/lib/redirects";
import { focusDockAssistant, useRegisterDockAssistant } from "@/features/piko/dock-assistant";
import { LocationSelector } from "@/features/map-discovery/location-selector";
import { useLiveAreaLabel } from "@/features/map-discovery/lib/use-live-area-label";
import { boundsWithAreasAround, NEARBY_PARAM, type DiscoveryPlace } from "@/features/places/place";
import type { GeoPoint, ViewportBounds } from "@/features/map-discovery/lib/types";
import { OfferFeedCard } from "@/features/offers/offer-feed-card";
import { EntryFeedCard } from "@/features/entries/entry-feed-card";
import { DiscoveryShell, useDesktopDiscovery } from "./discovery-shell";
import { DiscoveryResultsSummary } from "./discovery-results-summary";
import { DiscoveryMapLoader } from "./discovery-map-loader";
import { useDiscoverySearchParams } from "./use-discovery-search-params";
import { useDiscoveryControls } from "./url-controls";
import { boundsSchema, formatViewportBbox, parseViewportBbox, viewportResponseSchema, type ViewportCategory, type ViewportQuery } from "./viewport-contract";
import { useViewportFeed } from "./use-viewport-feed";
import { nearestResultKm, type WidenedSearch } from "@/features/map-discovery/lib/widen-search";
import { DiscoveryMapSlot } from "./discovery-stage";
import type { DiscoveryMapProps } from "./discovery-map";
import { useWorkspaceNavigation } from "./workspace-navigation";
import { useProgressiveWindow } from "@/lib/hooks/use-progressive-window";
import { specialPinContent, specialPriceCents } from "@/features/map-discovery/lib/pin-content";
import { SectionQuickChips, useSectionQuick } from "./section-quick-chips";
import { sectionQuickLabel } from "./section-quick-filters";
import { SECTION_FILTERS_PANEL_ID, SectionFiltersButton, SectionFiltersPanel, sectionFiltersDropdownClassName } from "./section-filters";
import { ChipsWithLeading, FiltersChip } from "./filters-chip";
import { pikoItemFromFeed } from "@/features/assistant/item-facts";
import type { SectionSearch } from "@/features/assistant/section-intent";
import { countSectionMatches } from "./section-match-count";
import { pikoTip } from "@/features/piko/tips";
import { PikoTipProvider } from "@/features/piko/tips-context";
import { isFeedMapEnabled, isSwipeFeedEnabled, type SwipeFeedMode } from "@/features/swipe-feed/feature-flag";
import { feedFilterLabel } from "@/features/swipe-feed/feed-filter-label";
import { usePassedSpecialIds } from "@/features/swipe-feed/feed-marks";
import { EMPTY_FEED_QUEUE, FEED_MAP_UPCOMING, useAreaSearchRestart, type FeedQueue } from "@/features/swipe-feed/feed-map";
import { isPhoneView, phoneFeedView } from "@/features/swipe-feed/feed-entry";
import { FeedViewSwitch, type FeedViewMode } from "@/features/swipe-feed/feed-view-switch";
import { useGuestSpecialSaveKeys } from "@/features/swipe-feed/guest-special-saves";

// Loads only when someone opens it, keeping it out of the first-load bundle.
const SectionAssistantPanel = dynamic(() => import("@/features/assistant/section-assistant-panel").then((module) => module.SectionAssistantPanel), { ssr: false });
// The swipe feed replaces the detail surface behind SWIPE_FEED_SPECIALS, in its own chunk.
// Phones, map view: the feed's cards as a row over the map, loaded when the map view opens.
const SpecialsMapRow = dynamic(() => import("@/features/swipe-feed/specials-map-row").then((module) => module.SpecialsMapRow), { ssr: false });
const SpecialFeedView = dynamic(() => import("@/features/swipe-feed/special-feed-view").then((module) => module.SpecialFeedView), { ssr: false, loading: () => <FeedCardSkeleton /> });

const specialSorts = ["Ending soon", "Latest", "Nearest"] as const;
type FeedItem = NonNullable<ReturnType<typeof useViewportFeed>["feed"]>["items"][number];
const feedItemId = (item: FeedItem) => "offerId" in item ? item.offerId : item.entryId;
function toMapPoint(item: FeedItem): DiscoveryMapProps["points"][number] {
  const base = { id: feedItemId(item), title: item.content.title, latitude: item.content.latitude, longitude: item.content.longitude, imageUrl: item.media?.[0]?.url };
  if ("offerId" in item) {
    const { benefit, shopName: identity, priceCents, originalPriceCents, title } = item.content;
    return { ...base, ...specialPinContent({ title, benefit, identity, priceCents, originalPriceCents }), kind: "special", identity, priceLabel: priceCents === undefined ? undefined : formatDealPrice(priceCents), amount: specialPriceCents({ title, benefit, priceCents }), startsAt: item.startsAt, endsAt: item.endsAt };
  }
  const { venueName: identity, priceCents, originalPriceCents, title, startsAt, endsAt } = item.content;
  const kind = item.category === "event" ? "event" : "place";
  return { ...base, ...specialPinContent({ title, identity, priceCents, originalPriceCents }), kind, identity, priceLabel: priceCents === undefined ? undefined : formatDealPrice(priceCents), amount: specialPriceCents({ title, priceCents }), startsAt, endsAt, onNow: kind === "event" && item.state === "live" };
}
type FeedRowProps = { item: FeedItem; id: string; index: number; distance?: string; selected: boolean; previewed: boolean; dimmed: boolean; onShowOnMap: (id: string) => void; onPreviewChange: (id: string | undefined) => void };
/**
 * Memoised so moving the map or selecting a pin re-renders only the rows it changes.
 * Pointing at a row lifts its pin, as on the property list, and the rest step back while one is selected.
 */
const FeedRow = memo(function FeedRow({ item, id, index, distance, selected, previewed, dimmed, onShowOnMap, onPreviewChange }: FeedRowProps) {
  const cardProps = { distance, selected, onShowOnMap: () => onShowOnMap(id) };
  return <li id={"viewport-" + id} data-previewed={previewed ? "true" : "false"}
    onPointerEnter={event => { if (event.pointerType !== "touch") onPreviewChange(id); }}
    onPointerLeave={event => { if (event.pointerType !== "touch") onPreviewChange(undefined); }}
    onFocusCapture={() => onPreviewChange(id)}
    onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) onPreviewChange(undefined); }}
    style={{ "--stagger-index": Math.min(index, 10) } as CSSProperties}
    className={cn("discovery-card-reveal rounded-[16px] transition-[opacity,transform] duration-[220ms] ease-[var(--ease-out-expo)]", previewed && !selected && "ring-2 ring-forest/25", dimmed && !previewed && "opacity-55")}>
    {"offerId" in item ? <OfferFeedCard item={item} {...cardProps} /> : <EntryFeedCard item={item} {...cardProps} />}
  </li>;
});
type ViewportDiscoveryScreenProps = { category: ViewportCategory; mapApiKey?: string; specialsFeedMode?: SwipeFeedMode; feedMapMode?: SwipeFeedMode };
// Saves sit above the screen so the map can heart saved pins.
export function ViewportDiscoveryScreen(props: ViewportDiscoveryScreenProps) {
  return <SpecialDetailsProvider category={props.category}><SavedSpecialsProvider><ViewportDiscoveryContent {...props} /></SavedSpecialsProvider></SpecialDetailsProvider>;
}
function ViewportDiscoveryContent({ category, mapApiKey, specialsFeedMode = "off", feedMapMode = "off" }: ViewportDiscoveryScreenProps) {
  const details = useSpecialDetails();
  const params = useDiscoverySearchParams(), router = useRouter();
  const urlBounds = parseViewportBbox(params.get("bbox"));
  const area = z.string().uuid().safeParse(params.get("areaId"));
  const areaId = area.success ? area.data : null;
  const invalid = params.has("bbox") ? !urlBounds : params.has("areaId") && !area.success;
  const label = category === "shopping" ? "Specials" : category === "tourism" ? "Places Specials" : "Events Specials";
  const [singular, plural] = category === "shopping" ? ["special", "specials"] : category === "tourism" ? ["place", "places"] : ["event", "events"];
  const controls = useDiscoveryControls(specialSorts);
  const { isAuthenticated } = useDiscoveryAccount();
  const [place, setPlace] = useState<DiscoveryPlace | null>(null);
  const [failedArea, setFailedArea] = useState<string | null>(null);
  const [bounds, setBounds] = useState<ViewportBounds | null>(null);
  const [selected, setSelected] = useState<string>();
  const [previewed, setPreviewed] = useState<string>();
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const toggleAssistant = useCallback(() => setAssistantOpen(open => !open), [setAssistantOpen]);
  useRegisterDockAssistant(assistantOpen, toggleAssistant);
  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null);
  const [initialClock] = useState(() => new Date().toISOString());
  const [placeRetry, setPlaceRetry] = useState(0);
  const liveArea = useLiveAreaLabel(mapApiKey);
  useEffect(() => {
    if (!areaId) return;
    const controller = new AbortController();
    void fetch("/api/places/" + areaId, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]), cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error("Location unavailable");
      const next = (await response.json()).data.place as DiscoveryPlace;
      if (next.id !== areaId || !boundsSchema.safeParse(next.bounds).success || !Number.isFinite(next.center?.lat) || !Number.isFinite(next.center?.lng)) throw new Error("Wrong location");
      if (!controller.signal.aborted) { setPlace(next); setFailedArea(null); }
    }).catch(() => { if (!controller.signal.aborted) setFailedArea(areaId); });
    return () => controller.abort();
  }, [areaId, placeRetry]);
  const currentPlace = place?.id === areaId ? place : null;
  // "And areas around": the chosen place widened, so one town's search also reaches its neighbours.
  const nearbyIncluded = Boolean(areaId) && params.get(NEARBY_PARAM) === "1";
  const placeBounds = useMemo(() => currentPlace ? nearbyIncluded ? boundsWithAreasAround(currentPlace.bounds) : currentPlace.bounds : null, [currentPlace, nearbyIncluded]);
  const placeError = failedArea !== null && failedArea === areaId;
  const cameraReady = Boolean(urlBounds) || !areaId || Boolean(currentPlace) || placeError;
  const onBoundsChange = useCallback((next: ViewportBounds) => {
    const parsed = boundsSchema.safeParse(next);
    if (!parsed.success) return;
    const value = formatViewportBbox(parsed.data);
    setBounds(previous => previous && formatViewportBbox(previous) === value ? previous : parseViewportBbox(value));
    const url = new URL(window.location.href);
    if (url.searchParams.get("bbox") !== value) {
      url.searchParams.set("bbox", value);
      window.history.replaceState(window.history.state, "", url);
    }
  }, []);
  const query: ViewportQuery | null = bounds && cameraReady && !invalid ? {
    category, bounds, q: controls.query, sort: controls.sort as ViewportQuery["sort"],
  } : null;
  const { feed, loading, error, refresh, widening, widened } = useViewportFeed(query);
  const activeFeed = feed?.category === category ? feed : null;
  const allFeedItems = activeFeed?.items;
  const quick = useSectionQuick({ category, quickParam: params.get("quick"), items: allFeedItems, serverNow: activeFeed?.serverNow ?? initialClock });
  const feedItems = quick.filtered;
  const points = useMemo(() => (feedItems ?? []).map(toMapPoint), [feedItems]);
  const detailId = details?.id, openDetail = details?.open;
  // The swipe feed (phase 1d) is the only explore view while it is enabled; it follows the URL's detailId.
  const feedEnabled = isSwipeFeedEnabled(specialsFeedMode, params);
  const feedOpen = feedEnabled;
  // The map beside the feed (SWIPE_FEED_MAP): numbered next pins, hearts, the key and the area search status.
  const feedMapOn = feedOpen && isFeedMapEnabled(feedMapMode, params);
  // Phones open on the map with a row of the feed's cards; `view=feed` (or a link to one special) shows the feed.
  const desktopLayout = useDesktopDiscovery();
  const viewParam = params.get("view");
  const mapView = feedMapOn && !desktopLayout && phoneFeedView({ view: viewParam, linked: params.has("detailId") }) === "map";
  const keepsView = feedMapOn && isPhoneView(viewParam);
  const [mapRowHeight, setMapRowHeight] = useState(0);
  // While the feed is open, a pin opens its special in the feed.
  const select = useCallback((id: string) => { setSelected(id); if (detailId || feedOpen) openDetail?.(id); document.getElementById("viewport-" + id)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [detailId, feedOpen, openDetail]);
  const closeSelection = useCallback(() => setSelected(undefined), []);
  const selectedIndex = selected && feedItems ? feedItems.findIndex(item => feedItemId(item) === selected) : -1;
  const { count: listCount, hasMore: listHasMore, sentinelRef: listSentinel } = useProgressiveWindow({ total: feedItems?.length ?? 0, resetKey: `${feedItems?.length ?? 0}:${feedItems?.[0] ? feedItemId(feedItems[0]) : ""}:${feedItems?.at(-1) ? feedItemId(feedItems.at(-1)!) : ""}`, minCount: selectedIndex + 1 });
  const navigation = useWorkspaceNavigation();
  const choose = (next: DiscoveryPlace, options?: { nearby: true }) => {
    setPlace(next); setFailedArea(null); setBounds(null);
    const url = new URL(window.location.href); url.searchParams.delete("bbox");
    url.searchParams.set("areaId", next.id); url.searchParams.set("area", next.fullAddress);
    if (options?.nearby) url.searchParams.set(NEARBY_PARAM, "1"); else url.searchParams.delete(NEARBY_PARAM);
    router.push(url.pathname + url.search);
  };
  /** Widens the chosen place to the areas around it, or back to just the place. The map flies to fit. */
  const setNearby = useCallback((include: boolean) => {
    const url = new URL(window.location.href); url.searchParams.delete("bbox");
    if (include) url.searchParams.set(NEARBY_PARAM, "1"); else url.searchParams.delete(NEARBY_PARAM);
    window.history.pushState(window.history.state, "", url);
  }, []);
  const categoryHref = (kind: "shopping" | "tourism" | "event") => {
    const next = new URLSearchParams(params);
    next.delete("detailId"); if (!keepsView) next.delete("view"); next.delete("page"); next.delete("afterConfirmedAt"); next.delete("afterOfferId");
    if (kind === "shopping") next.delete("kind"); else next.set("kind", kind);
    return "/offers?" + next;
  };
  const selectedItem = feedItems?.find(item => feedItemId(item) === selected);
  const passedSpecialIds = usePassedSpecialIds();
  const [feedQueue, setFeedQueue] = useState<FeedQueue>(EMPTY_FEED_QUEUE);
  const { restartToken: feedRestartToken, onAreaSearch: handleFeedAreaSearch } = useAreaSearchRestart(loading);
  const accountSaves = useSavedSpecials()?.saved;
  const guestSaves = useGuestSpecialSaveKeys();
  const savedSpecialIds = useMemo<ReadonlySet<string>>(() => {
    if (!feedMapOn) return new Set();
    return new Set((feedItems ?? []).flatMap(item => {
      const key = specialKey("offerId" in item ? { category: "shopping", id: item.offerId } : { category: item.category, id: item.entryId });
      return accountSaves?.has(key) || guestSaves.has(key) ? [feedItemId(item)] : [];
    }));
  }, [accountSaves, feedItems, feedMapOn, guestSaves]);
  // An old link may still carry the old map/list switch (`view`). Unless it is a phone view, tidy the address.
  const legacyView = params.has("view") && !keepsView;
  useEffect(() => {
    if (!legacyView) return;
    const url = new URL(window.location.href); url.searchParams.delete("view");
    window.history.replaceState(window.history.state, "", url);
  }, [legacyView]);
  // Opening on the map by default: name it in the address, so choosing a special (which adds `detailId`) keeps the map.
  const implicitMap = mapView && viewParam === null;
  useEffect(() => {
    if (!implicitMap || window.matchMedia?.("(min-width: 1024px)").matches) return;
    const url = new URL(window.location.href); url.searchParams.set("view", "map");
    window.history.replaceState(window.history.state, "", url);
  }, [implicitMap]);
  const followFeed = useCallback((id: string | null) => {
    setSelected(id ?? undefined);
    if (!id) return;
    const url = new URL(window.location.href);
    // Only the phone views (`view=map`, `view=feed`) are kept; older values are dropped while the address is rewritten.
    const staleView = url.searchParams.has("view") && !isPhoneView(url.searchParams.get("view"));
    if (url.searchParams.get("detailId") === id && !staleView) return;
    url.searchParams.set("detailId", id); if (staleView) url.searchParams.delete("view");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  /** Map ↔ feed on phones. The map is home: opening the feed adds a history entry, so Back returns to the map. */
  const changeFeedView = useCallback((mode: FeedViewMode, id?: string) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("detailId", id);
    url.searchParams.set("view", mode);
    if (mode === "feed") window.history.pushState(window.history.state, "", url);
    else window.history.replaceState(window.history.state, "", url);
  }, []);
  const openInFeed = useCallback((id: string) => { setSelected(id); changeFeedView("feed", id); }, [changeFeedView]);
  // The row over the map holds the feed's specials in its order, without the ones passed this visit.
  const mapRowItems = useMemo(
    () => (mapView ? (feedItems ?? []).filter(item => !passedSpecialIds.has(feedItemId(item)) || feedItemId(item) === selected) : []),
    [feedItems, mapView, passedSpecialIds, selected],
  );
  // While the feed is hidden behind the map, the row is the queue: its card is on screen, the next ones are numbered.
  const mapPinQueue = useMemo<FeedQueue>(() => {
    if (!mapView) return feedQueue;
    const ids = mapRowItems.map(feedItemId);
    const index = selected ? ids.indexOf(selected) : -1;
    return { current: selected ?? null, upcoming: index >= 0 ? ids.slice(index + 1, index + 1 + FEED_MAP_UPCOMING) : [] };
  }, [feedQueue, mapRowItems, mapView, selected]);
  // Moving the map in the map view starts the row at its first card too, once the new results are in.
  const rowRestartRef = useRef(feedRestartToken);
  useEffect(() => {
    if (rowRestartRef.current === feedRestartToken) return;
    rowRestartRef.current = feedRestartToken;
    const first = mapRowItems[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- also rewrites the address, which cannot happen during render
    if (mapView && first) followFeed(feedItemId(first));
  }, [feedRestartToken, followFeed, mapRowItems, mapView]);
  const clearQuick = () => {
    const url = new URL(window.location.href); url.searchParams.delete("quick");
    window.history.pushState(window.history.state, "", url);
  };
  const distance = (lat: number, lng: number) => {
    if (!bounds) return undefined;
    const centerLat = userLocation?.lat ?? (bounds.north + bounds.south) / 2, centerLng = userLocation?.lng ?? (bounds.east + bounds.west) / 2, radians = Math.PI / 180;
    const a = Math.sin((lat - centerLat) * radians / 2) ** 2 + Math.cos(lat * radians) * Math.cos(centerLat * radians) * Math.sin((lng - centerLng) * radians / 2) ** 2;
    return (6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)))).toFixed(1) + (userLocation ? " km away" : " km from map centre");
  };
  const selectedCard = selectedItem && "offerId" in selectedItem ? <OfferFeedCard item={selectedItem} selected expanded onOpenDetails={details ? () => details.open(selectedItem.offerId) : undefined} onClose={closeSelection} distance={distance(selectedItem.content.latitude, selectedItem.content.longitude)} /> : selectedItem ? <EntryFeedCard item={selectedItem} selected expanded onOpenDetails={details ? () => details.open(selectedItem.entryId) : undefined} onClose={closeSelection} distance={distance(selectedItem.content.latitude, selectedItem.content.longitude)} /> : undefined;
  // The map area was empty: say how far the nearest result is, and zoom the map out to it.
  const widenedSearch = useMemo<WidenedSearch | null>(() => widened && bounds ? {
    bounds: widened.bounds,
    nonce: widened.nonce,
    distanceKm: nearestResultKm(bounds, points.map(point => ({ lat: point.latitude, lng: point.longitude }))),
  } : null, [bounds, points, widened]);
  const areaPhrase = widenedSearch ? "nearby" : "in view";
  const mapProps: DiscoveryMapProps = { searchingWider: widening, widenedSearch, mapApiKey, place: currentPlace, searchQuery: controls.query, targetBounds: urlBounds ?? placeBounds, onBoundsChange, onCameraChange: liveArea.onCameraChange, onUserLocation: setUserLocation, userLocation, serverNow: activeFeed?.serverNow ?? initialClock, points, selectedId: points.some(point => point.id === selected) ? selected : undefined, previewedId: previewed, passedIds: feedEnabled ? passedSpecialIds : undefined, ...(feedMapOn ? { feedMap: true, upcomingIds: mapPinQueue.upcoming, savedIds: savedSpecialIds, onAreaSearch: handleFeedAreaSearch, coveredBottom: mapView ? mapRowHeight : 0 } : {}), onPreviewChange: setPreviewed, onSelect: select, categoryLabel: "Specials", selectedCard: details?.id || feedOpen ? undefined : selectedCard, onCloseSelection: closeSelection };
  // The open special, so "Ask Piko" answers about it from its own fields.
  const openDetailId = details?.id;
  const openFeedItem = openDetailId ? feedItems?.find(item => feedItemId(item) === openDetailId) : undefined;
  // Piko's one tip for the open special (piko/tips.ts).
  const openTip = useMemo(() => {
    if (!openFeedItem) return null;
    const clock = new Date(activeFeed?.serverNow ?? initialClock);
    const now = Number.isFinite(clock.getTime()) ? clock : new Date();
    if ("offerId" in openFeedItem) return pikoTip({ now, endsAt: openFeedItem.endsAt, publishedAt: openFeedItem.confirmedAt });
    return pikoTip({ now, endsAt: openFeedItem.content.endsAt, publishedAt: openFeedItem.approvedAt });
  }, [activeFeed?.serverNow, initialClock, openFeedItem]);
  // Piko's top results, in the list's order. Opening one closes the chat on phones, where the detail needs the screen.
  const assistantPicks = useMemo(() => (feedItems ?? []).slice(0, 3).map(pikoItemFromFeed), [feedItems]);
  // Piko's no-results rescue: what a changed search would find in this map area.
  const feedServerNow = activeFeed?.serverNow ?? initialClock;
  const countAssistantMatches = useCallback((next: SectionSearch) => {
    if (!bounds) return Promise.resolve(null);
    const now = new Date(feedServerNow);
    return countSectionMatches(next, {
      query: controls.query, items: allFeedItems,
      now: Number.isFinite(now.getTime()) ? now : new Date(),
      fetchItems: async q => {
        const key = new URLSearchParams({ category, bbox: formatViewportBbox(bounds), q, sort: controls.sort });
        try {
          const response = await fetch("/api/discovery/viewport?" + key, { cache: "no-store", signal: AbortSignal.timeout(10000) });
          if (!response.ok) return null;
          const fresh = viewportResponseSchema.parse(await response.json());
          return fresh.category === category ? fresh.items : null;
        } catch { return null; }
      },
    });
  }, [allFeedItems, bounds, category, controls.query, controls.sort, feedServerNow]);
  const openFromAssistant = (id: string) => { if (window.matchMedia?.("(max-width: 1023px)").matches) setAssistantOpen(false); details?.open(id); };
  const sortControls = <DiscoverySortPills options={specialSorts} value={controls.sort} onChange={controls.setSort} />;
  // The Filters panel opens in the results. While the feed covers them it drops under the header on
  // desktop (as Property's "More filters" does) and rises over the feed on a phone.
  const filtersPanel = filtersOpen ? <SectionFiltersPanel onClose={() => setFiltersOpen(false)} className={feedOpen ? sectionFiltersDropdownClassName : undefined}>
        <nav aria-label="Special type" className="flex flex-wrap gap-2">{(["shopping", "tourism", "event"] as const).map(kind => <Link key={kind} prefetch={false} aria-current={kind === category ? "page" : undefined} href={categoryHref(kind)} onNavigate={navigation ? event => { event.preventDefault(); navigation.go(categoryHref(kind), kind); } : undefined} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-semibold aria-[current=page]:bg-selection aria-[current=page]:text-selection-foreground">{kind === "shopping" ? "Shopping" : kind === "tourism" ? "Places" : "Events"}</Link>)}</nav>
        <SectionQuickChips category={category} active={quick.active} onToggle={quick.toggle} />
        {/* On phones the feed's top row has no room for the sort, so it lives here. */}
        {feedOpen ? <DiscoverySheetOnly><div data-slot="filters-browse-controls" className="space-y-2"><p className="text-xs font-semibold text-muted-foreground">Sort</p>{sortControls}</div></DiscoverySheetOnly> : null}
      </SectionFiltersPanel> : null;
  const toggleFilters = () => setFiltersOpen(open => !open);
  // The feed's empty state says where it is looking and what narrows it, and offers ways on.
  const postHref = category === "shopping" ? "/post/offers" : `/post/entries/${category === "tourism" ? "tourism" : "event"}`;
  const emptyContext: FeedEmptyContext = {
    area: currentPlace ? nearbyIncluded ? `${currentPlace.label} and areas around` : currentPlace.label : liveArea.label,
    onIncludeNearby: currentPlace && !nearbyIncluded ? () => setNearby(true) : undefined,
    onChooseArea: () => document.getElementById("viewport-location-trigger")?.click(),
    query: controls.query,
    onClearQuery: () => controls.setQuery(""),
    filterLabels: quick.active.map(sectionQuickLabel),
    create: {
      prompt: category === "shopping" ? "Run a business here?" : category === "tourism" ? "Run a place worth visiting here?" : "Hosting something here?",
      label: category === "shopping" ? "Post a special" : category === "tourism" ? "List your place" : "Post an event",
      href: isAuthenticated ? postHref : authPathForRedirect(postHref),
    },
  };
  // Phones: Filters leads the quick filter chips on the feed and its map view.
  const mobileQuickChips = <ChipsWithLeading leading={<FiltersChip open={filtersOpen} activeCount={quick.active.length} controls={SECTION_FILTERS_PANEL_ID} onToggle={toggleFilters} />}>
    <SectionQuickChips category={category} active={quick.active} onToggle={quick.toggle} />
  </ChipsWithLeading>;
  return <PikoTipProvider tip={openTip}><DiscoveryClock serverNow={activeFeed?.serverNow ?? initialClock}>{assistantOpen ? <SectionAssistantPanel category={category} onClose={() => { setAssistantOpen(false); focusDockAssistant(); }} resultCount={!loading && !error && feedItems ? feedItems.length : undefined} openItem={openFeedItem ? pikoItemFromFeed(openFeedItem) : null} topPicks={assistantPicks} onOpenItem={openFromAssistant} countMatches={countAssistantMatches} openItemTip={openTip} /> : null}<DiscoveryShell
    sheetKey={category}
    resultsSummary={<DiscoveryResultsSummary label="Specials" count={activeFeed?.items.length} totalCount={activeFeed?.totalCount}
      loading={loading || !bounds} error={error || invalid || (placeError && !urlBounds)}
      message={invalid ? "This map link is invalid. Choose a location above." : placeError && !urlBounds ? "The linked location could not be loaded." : undefined}
      onRetry={() => { refresh(); setPlaceRetry(value => value + 1); }} />}
    detail={feedOpen ? (surface: "desktop" | "mobile") => <SpecialFeedView items={feedItems ?? []} serverNow={activeFeed?.serverNow ?? initialClock} noun={{ singular, plural }}
      openId={details?.id} surface={surface} resultsLoading={loading || !bounds} toolbar={surface === "desktop" ? sortControls : undefined} onCursorChange={followFeed}
      chips={surface === "mobile" ? mobileQuickChips : <SectionQuickChips category={category} active={quick.active} onToggle={quick.toggle} />}
      onQueueChange={feedMapOn ? setFeedQueue : undefined} restartToken={feedMapOn ? feedRestartToken : 0}
      filters={quick.active.length ? { label: feedFilterLabel(quick.active.map(sectionQuickLabel)), onClear: clearQuick } : undefined}
      onClearFilters={quick.active.length ? clearQuick : undefined} emptyContext={emptyContext}
      resultsError={error ? { message: `Check your connection, then try again.`, onRetry: () => { refresh(); setPlaceRetry(value => value + 1); } } : null} />
      : details?.id ? <SpecialDetailSurface /> : undefined}
    mobileView={mapView ? "map" : "detail"}
    mobileMapChips={mapView ? mobileQuickChips : undefined}
    mobileMapOverlay={mapView ? <SpecialsMapRow items={mapRowItems} serverNow={activeFeed?.serverNow ?? initialClock} noun={plural} currentId={selected ?? null}
      status={{ loading: loading || !bounds, searchingWider: widening, nearestKm: widenedSearch?.distanceKm,
        error: error ? { message: "Check your connection, then try again.", onRetry: () => { refresh(); setPlaceRetry(value => value + 1); } } : null }}
      onCurrentChange={followFeed} onOpenInFeed={openInFeed} onHeightChange={setMapRowHeight} /> : undefined}
    detailLabel={feedOpen ? label + " feed" : "Special details"} detailPlacement={feedOpen ? "rail" : "floating"} compactResults resultsLabel={label + " near the map"} header={<div className="relative z-[var(--z-chrome)] shrink-0"><PinpointHeader
    category="specials" areaId={areaId} area={currentPlace?.fullAddress} count={!loading && !error ? activeFeed?.totalCount : undefined}
    location={<LocationSelector idPrefix="viewport" selectedLocation={currentPlace?.label} viewingArea={liveArea.label} onSelect={choose} nearby={{ included: nearbyIncluded, onChange: setNearby }} />}
    searchActive={Boolean(controls.query)} search={<form role="search" className="xl:max-w-[520px]" onSubmit={event => event.preventDefault()}>
      <Search size={16} aria-hidden="true" /><input type="search" aria-label="Search specials on this page" placeholder="Search specials or venues" value={controls.query} onChange={event => controls.setQuery(event.target.value)} className="bg-transparent outline-none" />
      {controls.query ? <button type="button" aria-label="Clear search" className="flex size-11 shrink-0 items-center justify-center" onClick={() => controls.setQuery("")}><X size={16} aria-hidden="true" /></button> : null}
    </form>}
    toolbar={feedOpen ? undefined : sortControls}
    filters={<SectionFiltersButton open={filtersOpen} activeCount={quick.active.length} onToggle={toggleFilters} />}
    viewSwitch={feedMapOn ? <FeedViewSwitch value={mapView ? "map" : "feed"} onChange={changeFeedView} /> : undefined}
  />{feedOpen ? filtersPanel : null}</div>} map={cameraReady ? <DiscoveryMapSlot layer={{ kind: "points", environment: category, areaId, props: mapProps }} fallback={<DiscoveryMapLoader {...mapProps} />} /> : <p role="status" className="p-6">Loading map location…</p>}
    results={<div className="space-y-3 px-4 py-4"><header className="sr-only lg:not-sr-only"><h1 className="font-heading text-lg font-semibold leading-tight tracking-tight text-ink">{!loading && !error && activeFeed ? <><AnimatedNumber value={activeFeed.totalCount} /> {activeFeed.totalCount === 1 ? singular : plural} {areaPhrase}</> : label + " in view"}</h1>{liveArea.label ? <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{liveArea.label}</p> : null}</header>
      {feedOpen ? null : filtersPanel}
      {invalid ? <p role="alert" className="text-status-warning-text">This map link doesn’t work any more. Choose a location to carry on.</p> : null}
      {placeError && !urlBounds ? <p role="alert" className="text-status-warning-text">We couldn’t find that location, so the map is showing the default area.</p> : null}
      <div className="flex items-center justify-between gap-2"><p role="status" className="text-xs text-muted-foreground">{loading || !bounds ? "Loading…" : quick.active.length ? `${feedItems?.length ?? 0} of ${activeFeed?.items.length ?? 0} match your filters` : activeFeed && activeFeed.totalCount > activeFeed.items.length ? `Showing ${activeFeed.items.length} of ${activeFeed.totalCount}` : ""}</p>
      <button type="button" aria-label="Refresh specials" onClick={() => { refresh(); setPlaceRetry(value => value + 1); }} className="flex size-11 shrink-0 items-center justify-center rounded-full text-forest hover:bg-panel focus-visible:ring-2 focus-visible:ring-ring"><RotateCw size={16} aria-hidden="true" /></button></div>
      {error ? <p role="alert" className="text-sm leading-6 text-status-error-text">{"Couldn’t refresh " + plural + ". You’re still seeing the last results. Tap refresh to try again."}</p> : null}
      {activeFeed && activeFeed.totalCount > activeFeed.items.length ? <p className="text-xs text-muted-foreground">Zoom in or add a filter to see the rest.</p> : null}
      {controls.sort === "Nearest" ? <p className="text-xs text-muted-foreground">Sorted by distance from the centre of the map.</p> : null}
      {!loading && !error && activeFeed && feedItems?.length === 0 ? <ListEmpty context={emptyContext} noun={plural} onClearFilters={quick.active.length ? clearQuick : undefined} /> : null}
      <ul className="flex flex-col gap-2.5">{feedItems?.slice(0, listCount).map((item, index) => {
        const id = feedItemId(item);
        const active = selected;
        return <FeedRow key={id} item={item} id={id} index={index} distance={distance(item.content.latitude, item.content.longitude)} selected={selected === id} previewed={previewed === id} dimmed={Boolean(active && active !== id)} onShowOnMap={select} onPreviewChange={setPreviewed} />;
      })}</ul>
      {listHasMore ? <div ref={listSentinel} aria-hidden="true" className="h-px w-full" /> : null}
    </div>} /></DiscoveryClock></PikoTipProvider>;
}


/** The results list's empty state: the feed's words and ways forward, sized for the sheet. */
function ListEmpty({ context, noun, onClearFilters }: { context: FeedEmptyContext; noun: string; onClearFilters?: () => void }) {
  const copy = feedEmptyCopy({ noun: { singular: noun, plural: noun }, seenAll: false, passedCount: 0, context });
  const query = context.query?.trim();
  return <div role="status" className="rounded-xl border border-dashed border-border bg-panel p-4">
    <p className="font-semibold text-ink">{copy.title}</p>
    <p className="mt-1 text-sm leading-6 text-muted-foreground">{copy.description}</p>
    <div className="mt-3 flex flex-wrap gap-2">
      {query && context.onClearQuery ? <Button className="min-h-11" onClick={context.onClearQuery}>Clear search</Button> : null}
      {onClearFilters ? <Button className="min-h-11" variant={query ? "outline" : "default"} onClick={onClearFilters}>Clear filters</Button> : null}
      {context.onIncludeNearby ? <Button className="min-h-11" variant={query || onClearFilters ? "outline" : "default"} onClick={context.onIncludeNearby}>Include areas around</Button> : null}
      {context.onChooseArea ? <Button className="min-h-11" variant={query || onClearFilters || context.onIncludeNearby ? "outline" : "default"} onClick={context.onChooseArea}>Try another area</Button> : null}
    </div>
  </div>;
}
