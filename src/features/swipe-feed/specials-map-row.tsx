"use client";

import { useCallback, useMemo } from "react";

import { formatDealPrice } from "@/features/discovery/deal-format";
import { specialLabel } from "@/features/discovery/special-detail-content";
import { formatEntryTimeSast } from "@/features/entries/schema";

import { FeedMapRow, type FeedMapRowItem, type FeedMapRowStatus } from "./feed-map-row";
import { specialFeedData, specialFeedId, type SpecialFeedItem } from "./special-feed-item";
import { savedTarget, useSpecialSaveToggle } from "./special-feed-saves";

/**
 * The Specials feed's card row over the map (phones). Loaded only when the map
 * view opens, so the page's first load does not carry it.
 */
export function SpecialsMapRow({ items, serverNow, noun, status, currentId, onCurrentChange, onOpenInFeed, onHeightChange }: {
  /** The specials in the feed's order, without the ones passed this visit. */
  items: readonly SpecialFeedItem[];
  serverNow: string;
  /** Plural, e.g. "specials" or "events". */
  noun: string;
  /** Loading, searching further out, or how far the nearest special is. */
  status?: FeedMapRowStatus;
  currentId: string | null;
  onCurrentChange: (id: string) => void;
  onOpenInFeed: (id: string) => void;
  onHeightChange?: (height: number) => void;
}) {
  const saves = useSpecialSaveToggle();
  const byId = useMemo(() => new Map(items.map((item) => [specialFeedId(item), item] as const)), [items]);
  const rows = useMemo<FeedMapRowItem[]>(() => items.map((item) => {
    const data = specialFeedData(item, serverNow);
    const upcoming = Date.parse(data.startsAt) > Date.parse(serverNow);
    return {
      id: specialFeedId(item), title: data.title, imageUrl: data.media?.[0]?.url ?? null,
      price: data.priceCents !== undefined ? formatDealPrice(data.priceCents) : specialLabel(data.category),
      facts: [data.identity, upcoming ? "Starts " + formatEntryTimeSast(data.startsAt) : "Until " + formatEntryTimeSast(data.endsAt)].filter(Boolean).join(" · "),
    };
  }), [items, serverNow]);
  const isSaved = useCallback((id: string) => {
    const item = byId.get(id);
    return item ? saves.isSaved(savedTarget(item)) : false;
  }, [byId, saves]);
  const toggleSave = useCallback((id: string) => {
    const item = byId.get(id);
    if (item) void saves.toggle(savedTarget(item));
  }, [byId, saves]);
  return (
    <FeedMapRow items={rows} currentId={currentId} noun={noun} status={status} onCurrentChange={onCurrentChange}
      onOpenInFeed={onOpenInFeed} isSaved={isSaved} onToggleSave={toggleSave} onHeightChange={onHeightChange} />
  );
}
