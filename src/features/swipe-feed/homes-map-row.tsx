"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo } from "react";

import { useFavorites } from "@/features/map-discovery/hooks/use-favorites";
import type { ListingCardModel } from "@/features/map-discovery/lib/types";

import { FeedMapRow, type FeedMapRowItem, type FeedMapRowStatus } from "./feed-map-row";
import { useSaveToggle } from "./feed-saves";
import { summaryFacts, summaryPrice, toFeedSummary } from "./feed-summary";

/**
 * The homes feed's card row over the map (phones). Loaded only when the map view
 * opens, so the page's first load does not carry it.
 */
export function HomesMapRow({ cards, currentId, status, onCurrentChange, onOpenInFeed, onHeightChange }: {
  /** The homes in the feed's order, without the ones passed this visit. */
  cards: readonly ListingCardModel[];
  currentId: string | null;
  /** Loading, searching further out, or how far the nearest home is. */
  status?: FeedMapRowStatus;
  onCurrentChange: (id: string) => void;
  onOpenInFeed: (id: string) => void;
  onHeightChange?: (height: number) => void;
}) {
  const router = useRouter();
  const { isFavorite, toggleFavorite, authenticated } = useFavorites();
  const saves = useSaveToggle({ authenticated: Boolean(authenticated), isFavorite, toggleFavorite, router });
  const types = useMemo(() => new Map(cards.map((card) => [card.id, card.listingType ?? "rent"] as const)), [cards]);
  const items = useMemo<FeedMapRowItem[]>(() => cards.map((card) => {
    const summary = toFeedSummary(card);
    const price = summaryPrice(summary);
    return {
      id: card.id, title: card.title, imageUrl: card.imageUrls[0] ?? null,
      price: price.amount, priceSuffix: price.suffix,
      facts: [summary.area, summaryFacts(summary)].filter(Boolean).join(" · "),
    };
  }), [cards]);
  const toggleSave = useCallback((id: string) => { void saves.toggle(id, types.get(id) ?? "rent"); }, [saves, types]);
  return (
    <FeedMapRow items={items} currentId={currentId} noun="homes" status={status} onCurrentChange={onCurrentChange}
      onOpenInFeed={onOpenInFeed} isSaved={saves.isSaved} onToggleSave={toggleSave} onHeightChange={onHeightChange} />
  );
}
