"use client";

import { getImageProps } from "next/image";
import { useRouter } from "next/navigation";
import { useReducedMotion } from "motion/react";
import { CloudOff, X } from "lucide-react";
import { preload } from "react-dom";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { ListingDetail } from "@/features/listings/detail-cards/types";
import { useFavorites } from "@/features/map-discovery/hooks/use-favorites";
import type { ListingCardModel } from "@/features/map-discovery/lib/types";
import { cn } from "@/lib/utils";

import { FeedCard, type FeedCardHandle } from "./feed-card";
import { FeedCardSkeleton } from "./feed-card-skeleton";
import { FeedEmptyState, type FeedEmptyContext } from "./feed-empty-state";
import type { FeedFilterSummary } from "./feed-filter-label";
import { FeedOverlayControls } from "./feed-overlay-controls";
import { useFeedRestart, useQueueReport, type FeedQueue } from "./feed-map";
import { createFeedState, feedPosition, feedReducer, upcomingIds } from "./feed-queue";
import { summaryFromDetail, toFeedSummary, type FeedSummary } from "./feed-summary";
import { useFeedSaves } from "./feed-saves";
import { FEED_IMAGE_SIZES } from "./photo-stage";
import { readSessionPasses, writeSessionPasses } from "./session-passes";
import type { SwipeDecision } from "./swipe-physics";
import { useFeedKeys } from "./use-feed-keys";
import { useListingDetails } from "./use-listing-details";

export type FeedViewProps = {
  /** The current results, in the order the map and list show them. */
  listings: readonly ListingCardModel[];
  /** The listing the URL names: a pin or card tap, or a /listing/[id] link. */
  openListingId?: string | null;
  listingMode: "rent" | "buy";
  initialListing?: ListingDetail | null;
  initialIntent?: "apply" | "message";
  mapApiKey?: string;
  surface: "desktop" | "mobile";
  /** The filters that are on, shown as one pill over the photo. */
  filters?: FeedFilterSummary;
  resultsLoading?: boolean;
  /** The browse controls (market, sort), drawn in the feed's top row. */
  toolbar?: ReactNode;
  /** The quick filter chips, on their own line under the feed's top row. */
  chips?: ReactNode;
  onCursorChange: (id: string | null) => void;
  /** The card on screen and the next few, for the map beside the feed. */
  onQueueChange?: (queue: FeedQueue) => void;
  /** Each new value starts the feed again at its first card (the map moved to a new area). */
  restartToken?: number;
  /** A way out of the feed. Without it the feed is the page: no back button, no M / Escape. */
  onClose?: () => void;
  /** Without it the details show no "Open on map". */
  onOpenOnMap?: (id: string) => void;
  onClearFilters?: () => void;
  /** Where the feed is looking and what narrows it, for the empty state. */
  emptyContext?: FeedEmptyContext;
  /** The search for listings failed. Shown in place of the empty state, never over cards already here. */
  resultsError?: { message: string; onRetry: () => void } | null;
};

/**
 * One listing at a time: ✕ passes for this session, ♡ saves, both move on, and
 * scrolling up opens the details (requirements 1–10).
 */
export function FeedView({
  listings, openListingId, listingMode, initialListing, initialIntent, mapApiKey, surface, filters,
  resultsLoading, toolbar, chips, onCursorChange, onQueueChange, restartToken = 0, onClose, onOpenOnMap, onClearFilters, emptyContext, resultsError,
}: FeedViewProps) {
  const router = useRouter();
  const reducedMotion = Boolean(useReducedMotion());
  const { isFavorite, toggleFavorite, authenticated } = useFavorites();

  // A listing opened from outside (pin, card or link) stays in the queue even when the results do not include it.
  const [pinnedId, setPinnedId] = useState(openListingId ?? null);
  const reportedRef = useRef(openListingId ?? null);
  // Listings whose details came back "not found": unpublished or let since the results loaded (requirement 8.3).
  const [goneIds, setGoneIds] = useState<ReadonlySet<string>>(() => new Set());
  const [openedListingGone, setOpenedListingGone] = useState(false);
  const ids = useMemo(() => listings.map((listing) => listing.id), [listings]);
  const order = useMemo(() => {
    const live = goneIds.size > 0 ? ids.filter((id) => !goneIds.has(id)) : ids;
    return pinnedId && !goneIds.has(pinnedId) && !ids.includes(pinnedId) ? [pinnedId, ...live] : live;
  }, [goneIds, ids, pinnedId]);

  const [state, dispatch] = useReducer(feedReducer, undefined, () => createFeedState(order, { cursor: openListingId ?? undefined }));
  const cursor = state.cursor;
  const next = upcomingIds(state, 2);
  const details = useListingDetails({ ids: cursor ? [cursor, ...next.slice(0, 1)] : [], listingMode, seed: initialListing });

  // Drop gone listings during render, so their card never settles on screen.
  const newlyGone = [cursor, next[0]].filter((id): id is string => typeof id === "string" && details.get(id).status === "missing" && !goneIds.has(id));
  if (newlyGone.length > 0) {
    setGoneIds(new Set([...goneIds, ...newlyGone]));
    if (pinnedId && newlyGone.includes(pinnedId)) setOpenedListingGone(true);
  }

  useEffect(() => { dispatch({ type: "passes", ids: readSessionPasses() }); }, []);
  useEffect(() => { writeSessionPasses(state.passed); }, [state.passed]);
  useEffect(() => { dispatch({ type: "results", order }); }, [order]);
  // After the results effect, so a restart in the same render lands on the new first card.
  const restart = useCallback(() => dispatch({ type: "restart" }), []);
  useFeedRestart(restartToken, restart);
  useQueueReport(state, onQueueChange);

  // Before the open effect: when a hidden feed comes back with a card picked on the map,
  // both run at once, and the card it is leaving must not be reported as the new one.
  useEffect(() => {
    if (cursor === reportedRef.current) return;
    reportedRef.current = cursor;
    onCursorChange(cursor);
  }, [cursor, onCursorChange]);

  useEffect(() => {
    if (!openListingId || openListingId === reportedRef.current) return;
    reportedRef.current = openListingId;
    setPinnedId(openListingId);
    dispatch({ type: "open", id: openListingId });
  }, [openListingId]);

  const summaries = useMemo(() => new Map(listings.map((listing) => [listing.id, toFeedSummary(listing)])), [listings]);
  const summaryFor = useCallback((id: string): FeedSummary => {
    const known = summaries.get(id);
    if (known) return known;
    const entry = details.get(id);
    if (entry.status === "ready") return summaryFromDetail(entry.detail);
    if (initialListing?.id === id) return summaryFromDetail(initialListing);
    return { id, title: "Loading listing", area: null, imageUrls: [], price: 0, listingType: "rent", bedrooms: 0, bathrooms: 0, propertyType: null };
  }, [details, initialListing, summaries]);

  // The photo two cards ahead starts loading now; the next card is already mounted.
  const preloadUrl = next[1] ? summaryFor(next[1]).imageUrls[0] : undefined;
  useEffect(() => {
    if (!preloadUrl) return;
    const { props } = getImageProps({ src: preloadUrl, alt: "", fill: true, sizes: FEED_IMAGE_SIZES });
    preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: props.sizes, fetchPriority: "low" });
  }, [preloadUrl]);

  const saves = useFeedSaves({ authenticated: Boolean(authenticated), isFavorite, toggleFavorite, router });

  const decide = useCallback((id: string, decision: SwipeDecision) => {
    setOpenedListingGone(false);
    dispatch({ type: decision, id });
    if (decision === "save") void saves.save(id, summaryFor(id).listingType);
  }, [saves, summaryFor]);

  const undo = useCallback(() => {
    const last = state.history.at(-1);
    if (!last) return;
    dispatch({ type: "undo" });
    if (last.type === "save") void saves.unsave(last.id);
  }, [saves, state.history]);

  const cardRef = useRef<FeedCardHandle>(null);
  useFeedKeys({ cardRef, undo, onClose });

  const position = feedPosition(state);
  // A new card starts at the top, so the top row goes back to its soft shade.
  const [topSolid, setTopSolid] = useState(false);
  const [shadeCursor, setShadeCursor] = useState(cursor);
  if (shadeCursor !== cursor) {
    setShadeCursor(cursor);
    setTopSolid(false);
  }
  const current = cursor ? summaryFor(cursor) : null;

  return (
    <section aria-label="Listing feed" data-slot="swipe-feed" className="relative flex h-full min-h-0 flex-col bg-surface-results text-ink">
      <FeedOverlayControls solid={topSolid} backdrop={cursor || (resultsLoading && order.length === 0) ? "media" : "plain"} surface={surface} position={cursor ? position : undefined} filters={filters} leading={toolbar} chips={chips} onClose={onClose} />

      {openedListingGone ? (
        <div role="status" className={cn("absolute inset-x-3 z-30 flex items-center gap-2 rounded-xl border border-border bg-panel py-1 pl-3 pr-1 text-sm text-ink shadow-[var(--elevation-2)]", surface === "mobile" ? "top-36" : "top-32")}>
          <p className="min-w-0 flex-1"><span className="font-semibold">That listing is no longer available.</span> Here are other homes in this area.</p>
          <Button variant="ghost" className="size-11 shrink-0 p-0" aria-label="Dismiss" onClick={() => setOpenedListingGone(false)}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1 overflow-hidden"
        // Scroll does not bubble; catching it here tells the top row when the card is in its details.
        onScrollCapture={(event) => {
          const next = event.target instanceof HTMLElement && event.target.dataset.slot === "feed-card" && event.target.scrollTop > 4;
          if (next !== topSolid) setTopSolid(next);
        }}>
        {cursor ? (
          [...next.slice(0, 1).reverse(), cursor].map((id) => (
            <FeedCard
              key={id}
              ref={id === cursor ? cardRef : undefined}
              summary={summaryFor(id)}
              detail={details.get(id)}
              onRetryDetail={() => details.retry(id)}
              active={id === cursor}
              saved={saves.isSaved(id)}
              canUndo={state.history.length > 0}
              authenticated={Boolean(authenticated)}
              reducedMotion={reducedMotion}
              onDecision={(decision) => decide(id, decision)}
              onUndo={undo}
              onOpenOnMap={onOpenOnMap ? () => onOpenOnMap(id) : undefined}
              initialIntent={id === initialListing?.id ? initialIntent : undefined}
              mapApiKey={mapApiKey}
            />
          ))
        ) : resultsLoading && order.length === 0 ? (
          <FeedCardSkeleton label="Loading listings" className="absolute inset-0" />
        ) : resultsError && order.length === 0 ? (
          <div role="alert" data-slot="feed-results-error" className="flex h-full flex-col items-center justify-center-safe p-6 pt-32 text-center">
            <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full border border-border bg-muted text-ink">
              <CloudOff className="size-6" strokeWidth={1.9} />
            </span>
            <h2 className="mt-4 max-w-[28ch] text-lg font-semibold leading-snug text-ink">Listings couldn&apos;t load</h2>
            <p className="mt-2 max-w-[36ch] text-sm leading-6 text-muted-foreground">{resultsError.message}</p>
            <Button type="button" className="mt-5 w-full max-w-xs" onClick={resultsError.onRetry}>Try again</Button>
          </div>
        ) : (
          <FeedEmptyState
            noun={{ singular: "listing", plural: "listings" }}
            seenAll={order.length > 0}
            passedCount={state.passed.size}
            onRestorePassed={() => dispatch({ type: "restorePassed" })}
            onClearFilters={onClearFilters}
            onClose={onClose}
            surface={surface}
            context={emptyContext}
          />
        )}
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {current ? `${current.title}, ${position.index} of ${position.total}` : order.length === 0 ? "No listings match" : "You have seen every listing here"}
      </p>
    </section>
  );
}

