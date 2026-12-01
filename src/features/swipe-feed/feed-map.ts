"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { localStore, readJson, subscribeToKey, writeJson } from "./browser-storage";
import { upcomingIds, type FeedState } from "./feed-queue";

/**
 * The map beside the feed (SWIPE_FEED_MAP): which card is on screen, which come
 * next, and what was saved or passed, drawn on the pins. The feed owns the queue
 * and publishes this snapshot, so the feed and the map always agree on one current
 * card. Kept apart from `feed-view.tsx` so the map never loads the feed's chunk.
 */

export type FeedQueue = {
  /** The card on screen; null at the end of the feed. */
  current: string | null;
  /** The next cards, in the order the feed will show them. */
  upcoming: readonly string[];
};

export const EMPTY_FEED_QUEUE: FeedQueue = { current: null, upcoming: [] };

/** How many upcoming cards get a number on their pin. */
export const FEED_MAP_UPCOMING = 3;

export type FeedPinState = {
  role: "current" | "next" | "passed" | "plain";
  /** 1-based place in the queue after the current card, for `next`. */
  next?: number;
  saved: boolean;
};

export function feedPinState(
  id: string,
  { current, upcoming, passed, saved }: { current?: string | null; upcoming?: readonly string[]; passed?: ReadonlySet<string>; saved?: ReadonlySet<string> },
): FeedPinState {
  const isSaved = Boolean(saved?.has(id));
  if (current && id === current) return { role: "current", saved: isSaved };
  const index = upcoming ? upcoming.indexOf(id) : -1;
  if (index !== -1 && index < FEED_MAP_UPCOMING) return { role: "next", next: index + 1, saved: isSaved };
  if (passed?.has(id)) return { role: "passed", saved: isSaved };
  return { role: "plain", saved: isSaved };
}

/** What a screen reader hears after the pin's own name, e.g. ", up next 2, saved". */
export function feedPinLabel(state: Pick<FeedPinState, "role" | "next" | "saved">) {
  const parts = [
    state.role === "current" ? "on screen in the feed" : state.role === "next" && state.next ? `up next ${state.next}` : state.role === "passed" ? "passed" : null,
    state.saved ? "saved" : null,
  ].filter(Boolean);
  return parts.map((part) => `, ${part}`).join("");
}

export type ScreenPoint = { x: number; y: number };
export type ViewInset = { top: number; right: number; bottom: number; left: number };

/** Room kept clear around the edge: the map controls, the search pill and the pin's own height. */
export const FEED_FOLLOW_INSET: ViewInset = { top: 88, right: 72, bottom: 48, left: 48 };

/** Whether a pin projected to the screen sits inside the map, clear of its edges. */
export function isInsideView(point: ScreenPoint, size: { width: number; height: number }, inset: ViewInset = FEED_FOLLOW_INSET) {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || size.width <= 0 || size.height <= 0) return false;
  return point.x >= inset.left && point.x <= size.width - inset.right && point.y >= inset.top && point.y <= size.height - inset.bottom;
}

/**
 * Why the camera moved, decided when the move starts:
 * - `gesture`: a person dragged, scrolled, zoomed or located. Results reload for the new
 *   area on their own and, beside the feed, the feed starts again at its first card.
 * - `quiet`: the map followed the feed. It never reloads results.
 * - `widen`: the map zoomed out to show the nearest results of a widened search. It never
 *   reloads results, or the empty area would be searched again.
 * - `report`: anything else, such as a chosen location. Results reload as before.
 */
export type MoveIntent = "gesture" | "quiet" | "widen" | "report";

/**
 * After the map moves to a new area, the feed starts again at its first card. It
 * restarts once straight away and again when the new results have loaded.
 */
export function useAreaSearchRestart(loading: boolean) {
  const [restartToken, setRestartToken] = useState(0);
  const [pending, setPending] = useState<{ sawLoading: boolean } | null>(null);

  const onAreaSearch = useCallback(() => {
    setPending({ sawLoading: false });
    setRestartToken((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!pending) return;
    if (loading) {
      if (pending.sawLoading) return;
      const id = window.setTimeout(() => setPending({ sawLoading: true }), 0);
      return () => window.clearTimeout(id);
    }
    // Results served from the cache never show loading, so stop waiting after a moment.
    const id = window.setTimeout(() => {
      setRestartToken((value) => value + 1);
      setPending(null);
    }, pending.sawLoading ? 0 : 1500);
    return () => window.clearTimeout(id);
  }, [loading, pending]);

  return { restartToken, onAreaSearch };
}

export const FEED_MAP_KEY_HIDDEN = "pinpoint.feed.map-key-hidden.v1";

/** Whether the pin key was closed on this device. Storage may be blocked, so it defaults to shown. */
export function useFeedMapKeyHidden(): [boolean, (hidden: boolean) => void] {
  const stored = useSyncExternalStore(subscribeKeyHidden, readKeyHidden, () => false);
  // Kept in memory too, so closing works even where storage is blocked.
  const [override, setOverride] = useState<boolean | null>(null);
  const update = useCallback((next: boolean) => {
    setOverride(next);
    writeJson(localStore(), FEED_MAP_KEY_HIDDEN, next);
  }, []);
  return [override ?? stored, update];
}

const subscribeKeyHidden = (onChange: () => void) => subscribeToKey(FEED_MAP_KEY_HIDDEN, onChange);
const readKeyHidden = () => readJson(localStore(), FEED_MAP_KEY_HIDDEN) === true;

/**
 * Used by the feeds: each new `restartToken` starts the feed again at its first card,
 * once. A feed hidden while the map shows (phones) runs its effects again when it comes
 * back, and an old token must not throw away the card picked on the map meanwhile.
 */
export function useFeedRestart(restartToken: number, restart: () => void) {
  // A feed that mounts after a search is already at its start (or on the card it was opened on).
  const handled = useRef(restartToken);
  useEffect(() => {
    if (restartToken <= handled.current) return;
    handled.current = restartToken;
    restart();
  }, [restart, restartToken]);
}

/** Used by the feeds: tells the map which card is on screen and which come next, only when that changes. */
export function useQueueReport(state: FeedState, onQueueChange?: (queue: FeedQueue) => void) {
  const upcomingKey = upcomingIds(state, FEED_MAP_UPCOMING).join("\n");
  const cursor = state.cursor;
  useEffect(() => {
    onQueueChange?.({ current: cursor, upcoming: upcomingKey ? upcomingKey.split("\n") : [] });
  }, [cursor, onQueueChange, upcomingKey]);
}
