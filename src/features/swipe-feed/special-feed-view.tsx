"use client";

import { useReducedMotion } from "motion/react";
import { RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { specialKey, useSavedSpecials, type SavedSpecialTarget } from "@/features/discovery/saved-specials-client";
import { authPathForRedirect } from "@/lib/redirects";
import { cn } from "@/lib/utils";

import type { FeedCardHandle } from "./feed-card";
import type { FeedFilterSummary } from "./feed-filter-label";
import { FeedOverlayControls } from "./feed-overlay-controls";
import { useQueueReport, type FeedQueue } from "./feed-map";
import { createFeedState, feedPosition, feedReducer, upcomingIds } from "./feed-queue";
import { addGuestSpecialSave, mergeGuestSpecialSaves, readGuestSpecialSaves, removeGuestSpecialSave, useGuestSpecialSaveKeys } from "./guest-special-saves";
import { readSessionPasses, SPECIAL_SESSION_PASSES_KEY, writeSessionPasses } from "./session-passes";
import { SpecialFeedCard } from "./special-feed-card";
import { specialFeedId, specialFeedSeed, specialFeedTarget, type SpecialFeedItem } from "./special-feed-item";
import type { SwipeDecision } from "./swipe-physics";
import { useFeedKeys } from "./use-feed-keys";

export type SpecialFeedViewProps = {
  /** The screen's filtered results, in the list's order. */
  items: readonly SpecialFeedItem[];
  serverNow: string;
  /** "Specials", "Places" or "Events", for the end-of-feed copy. */
  noun: { singular: string; plural: string };
  /** The special the URL names: a card, pin or shared link. */
  openId?: string | null;
  surface: "desktop" | "mobile";
  /** The quick filters that are on, shown as one pill over the photo. */
  filters?: FeedFilterSummary;
  resultsLoading?: boolean;
  /** The browse controls (sort), drawn in the feed's top row. */
  toolbar?: ReactNode;
  onCursorChange: (id: string | null) => void;
  /** The card on screen and the next few, for the map beside the feed. */
  onQueueChange?: (queue: FeedQueue) => void;
  /** Each new value starts the feed again at its first card ("Search this area"). */
  restartToken?: number;
  /** A way out of the feed. Without it the feed is the page: no back button, no M / Escape. */
  onClose?: () => void;
  /** Without it the details show no "Open on map". */
  onOpenOnMap?: (id: string) => void;
  onClearFilters?: () => void;
};

/**
 * Specials one at a time, with the homes feed's rules: ✕ passes for this session,
 * ♡ saves, both move on, and scrolling up shows the details (phase 1d).
 */
export function SpecialFeedView({
  items, serverNow, noun, openId, surface, filters, resultsLoading, toolbar, onCursorChange, onQueueChange, restartToken = 0, onClose, onOpenOnMap, onClearFilters,
}: SpecialFeedViewProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const byId = useMemo(() => new Map(items.map((item) => [specialFeedId(item), item])), [items]);
  // The opened special keeps its card even after the map moves on, until it is decided.
  const [pinned, setPinned] = useState<SpecialFeedItem | null>(() => (openId ? byId.get(openId) ?? null : null));
  const [goneIds, setGoneIds] = useState<ReadonlySet<string>>(() => new Set());
  const [openedGone, setOpenedGone] = useState(false);
  const reportedRef = useRef(openId ?? null);

  const order = useMemo(() => {
    const ids = items.map(specialFeedId).filter((id) => !goneIds.has(id));
    const pinnedId = pinned ? specialFeedId(pinned) : null;
    return pinnedId && !goneIds.has(pinnedId) && !ids.includes(pinnedId) ? [pinnedId, ...ids] : ids;
  }, [goneIds, items, pinned]);

  const [state, dispatch] = useReducer(feedReducer, undefined, () => createFeedState(order, { cursor: openId ?? undefined }));
  const cursor = state.cursor;
  const next = upcomingIds(state, 1);

  useEffect(() => { dispatch({ type: "passes", ids: readSessionPasses(undefined, SPECIAL_SESSION_PASSES_KEY) }); }, []);
  useEffect(() => { writeSessionPasses(state.passed, undefined, SPECIAL_SESSION_PASSES_KEY); }, [state.passed]);
  useEffect(() => { dispatch({ type: "results", order }); }, [order]);
  // After the results effect, so a restart in the same render lands on the new first card.
  useEffect(() => { if (restartToken > 0) dispatch({ type: "restart" }); }, [restartToken]);
  useQueueReport(state, onQueueChange);

  // A special opened from outside: a pin or card while the feed is already open.
  const [seenOpenId, setSeenOpenId] = useState(openId);
  if (openId !== seenOpenId) {
    setSeenOpenId(openId);
    const item = openId ? byId.get(openId) : undefined;
    if (item) setPinned(item);
  }
  useEffect(() => {
    if (!openId || openId === reportedRef.current) return;
    reportedRef.current = openId;
    dispatch({ type: "open", id: openId });
  }, [openId]);

  useEffect(() => {
    if (cursor === reportedRef.current) return;
    reportedRef.current = cursor;
    onCursorChange(cursor);
  }, [cursor, onCursorChange]);

  const itemFor = useCallback((id: string) => byId.get(id) ?? (pinned && specialFeedId(pinned) === id ? pinned : undefined), [byId, pinned]);

  const markGone = useCallback((id: string) => {
    setGoneIds((current) => (current.has(id) ? current : new Set([...current, id])));
    if (pinned && specialFeedId(pinned) === id) setOpenedGone(true);
  }, [pinned]);

  const saves = useSpecialFeedSaves();

  const decide = useCallback((id: string, decision: SwipeDecision) => {
    setOpenedGone(false);
    dispatch({ type: decision, id });
    const item = itemFor(id);
    if (decision === "save" && item) void saves.save(savedTarget(item));
  }, [itemFor, saves]);

  const undo = useCallback(() => {
    const last = state.history.at(-1);
    if (!last) return;
    dispatch({ type: "undo" });
    const item = itemFor(last.id);
    if (last.type === "save" && item) void saves.unsave(savedTarget(item));
  }, [itemFor, saves, state.history]);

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
  const current = cursor ? itemFor(cursor) : undefined;
  const cards = cursor ? [...next.slice(0, 1).reverse(), cursor].flatMap((id) => {
    const item = itemFor(id);
    return item ? [{ id, item }] : [];
  }) : [];

  return (
    <section aria-label={`${noun.plural} feed`} data-slot="swipe-feed" className="relative flex h-full min-h-0 flex-col bg-surface-results text-ink">
      <FeedOverlayControls solid={topSolid} surface={surface} position={cards.length > 0 ? position : undefined} filters={filters} leading={toolbar} onClose={onClose} />

      {openedGone ? (
        <div role="status" className={cn("absolute inset-x-3 z-30 flex items-center gap-2 rounded-xl border border-border bg-panel py-1 pl-3 pr-1 text-sm text-ink shadow-[var(--elevation-2)]", surface === "mobile" ? "top-32" : "top-20")}>
          <p className="min-w-0 flex-1"><span className="font-semibold">That {noun.singular} is no longer available.</span> Here are other {noun.plural} in this area.</p>
          <Button variant="ghost" className="size-11 shrink-0 p-0" aria-label="Dismiss" onClick={() => setOpenedGone(false)}>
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
        {cards.length > 0 ? (
          cards.map(({ id, item }) => (
            <SpecialFeedCard
              key={id}
              ref={id === cursor ? cardRef : undefined}
              target={specialFeedTarget(item)}
              seed={specialFeedSeed(item, serverNow)}
              active={id === cursor}
              saved={saves.isSaved(savedTarget(item))}
              canUndo={state.history.length > 0}
              reducedMotion={reducedMotion}
              onDecision={(decision) => decide(id, decision)}
              onUndo={undo}
              onGone={() => markGone(id)}
              onOpenOnMap={onOpenOnMap ? () => onOpenOnMap(id) : undefined}
            />
          ))
        ) : resultsLoading && order.length === 0 ? (
          <div role="status" aria-label={`Loading ${noun.plural}`} className="absolute inset-3 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />
        ) : (
          <div className={cn("flex h-full flex-col items-center justify-center gap-3 p-6 text-center", surface === "mobile" ? "pb-[calc(1.5rem+var(--feed-bottom-inset,0px))] pt-32" : "pt-20")}>
            <h2 className="text-lg font-semibold text-ink">{order.length === 0 ? `No ${noun.plural} match here` : `You've seen every ${noun.singular} here`}</h2>
            <p className="max-w-[32ch] text-sm text-muted-foreground">Choose another area or loosen your filters to see more.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {state.passed.size > 0 ? (
                <Button variant="outline" className="min-h-11" onClick={() => dispatch({ type: "restorePassed" })}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Show passed {noun.plural}
                </Button>
              ) : null}
              {onClearFilters ? <Button variant="outline" className="min-h-11" onClick={onClearFilters}>Clear filters</Button> : null}
              {onClose ? <Button className="min-h-11" onClick={onClose}>{surface === "desktop" ? "Back to list" : "Back to map"}</Button> : null}
            </div>
          </div>
        )}
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {current ? `${current.content.title}, ${position.index} of ${position.total}` : order.length === 0 ? `No ${noun.plural} match` : `You have seen every ${noun.singular} here`}
      </p>
    </section>
  );
}

const savedTarget = (item: SpecialFeedItem): SavedSpecialTarget =>
  "offerId" in item ? { category: "shopping", id: item.offerId } : { category: item.category, id: item.entryId };

/**
 * ♡ without a sign-in redirect: Saved Specials for signed-in visitors, this device
 * for guests, merged onto the account after they sign in.
 */
function useSpecialFeedSaves() {
  const account = useSavedSpecials();
  const local = useGuestSpecialSaveKeys();
  const addedRef = useRef(new Set<string>());
  const promptedRef = useRef(false);

  useEffect(() => {
    if (!account || readGuestSpecialSaves().length === 0) return;
    let cancelled = false;
    void account.isAuthenticated().then(async (signedIn) => {
      if (!signedIn || cancelled) return;
      const { merged } = await mergeGuestSpecialSaves((target) => account.mutate(target, 0, true));
      if (cancelled || merged.length === 0) return;
      toast.success(merged.length === 1 ? "Your saved special is on your account" : `${merged.length} saved specials are on your account`);
    });
    return () => { cancelled = true; };
    // Once per provider: a merge only needs to run after the page knows who is signed in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.isAuthenticated]);

  const save = useCallback(async (target: SavedSpecialTarget) => {
    const key = specialKey(target);
    if (account && await account.isAuthenticated()) {
      if (account.saved.has(key)) return;
      // A failed save stays on this device and is posted again after the next sign-in.
      if (await account.mutate(target, 0, true)) addedRef.current.add(key);
      else addGuestSpecialSave(target);
      return;
    }
    addGuestSpecialSave(target);
    if (promptedRef.current) return;
    promptedRef.current = true;
    toast("Saved on this device", {
      description: "Sign in to keep your saves on your account.",
      action: { label: "Sign in", onClick: () => window.location.assign(authPathForRedirect(`${window.location.pathname}${window.location.search}`)) },
    });
  }, [account]);

  const unsave = useCallback(async (target: SavedSpecialTarget) => {
    const key = specialKey(target);
    if (local.has(key)) {
      removeGuestSpecialSave(target);
      return;
    }
    if (account && addedRef.current.has(key)) {
      addedRef.current.delete(key);
      await account.mutate(target, 0, false);
    }
  }, [account, local]);

  const isSaved = useCallback((target: SavedSpecialTarget) => {
    const key = specialKey(target);
    return local.has(key) || Boolean(account?.saved.has(key));
  }, [account, local]);

  return useMemo(() => ({ save, unsave, isSaved }), [isSaved, save, unsave]);
}
