import { entryDetailData, offerDetailState, type SpecialDetailData, type SpecialDetailState, type SpecialDetailTarget } from "@/features/discovery/special-detail-data";
import type { ViewportResponse } from "@/features/discovery/viewport-contract";

/** One result on the Specials map: a live shopping offer, or a place or event. */
export type SpecialFeedItem = ViewportResponse["items"][number];

export const specialFeedId = (item: SpecialFeedItem) => ("offerId" in item ? item.offerId : item.entryId);

export function specialFeedTarget(item: SpecialFeedItem): SpecialDetailTarget {
  return "offerId" in item ? { id: item.offerId, category: "shopping" } : { id: item.entryId, category: item.category };
}

/**
 * What the feed already knows from the map results, so a card shows its details at
 * once while `useSpecialDetail` checks it is still available.
 */
export function specialFeedSeed(item: SpecialFeedItem, serverNow: string): SpecialDetailState {
  if ("offerId" in item) return offerDetailState({ ...item, serverNow });
  return { status: item.state, serverNow, item: entryDetailData(item), startsAt: item.content.startsAt, endsAt: item.content.endsAt };
}

export function specialFeedData(item: SpecialFeedItem, serverNow: string): SpecialDetailData {
  return specialFeedSeed(item, serverNow).item!;
}
