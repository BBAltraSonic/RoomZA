/**
 * Whether discovery shows the feed, and at which listing. The feed is the only
 * explore view, so it is open whenever it is enabled. `listingId` or a
 * `/listing/[id]` page opens it at that listing, which the feed reports as
 * unavailable if it is gone (requirement 8.3).
 */
export function feedEntry({ enabled, searchParams, pathname, routeListingId }: {
  enabled: boolean;
  searchParams: Pick<URLSearchParams, "get">;
  pathname: string;
  /** The id in `/listing/[id]`, passed whether or not that listing still exists. */
  routeListingId?: string | null;
}): { open: boolean; target: string | null } {
  const linked = searchParams.get("listingId");
  const routed = pathname.startsWith("/listing/") ? routeListingId ?? null : null;
  return { open: enabled, target: linked ?? routed };
}

/**
 * Phones: which view discovery shows. The map is home. `view=feed` (set by the switch or
 * "Open in feed") shows the feed, and so does a link to one listing or special, which
 * opens on that card. Desktop shows both side by side and ignores this.
 */
export function phoneFeedView({ view, linked }: { view: string | null; linked: boolean }): "feed" | "map" {
  if (view === "feed" || view === "map") return view;
  return linked ? "feed" : "map";
}

/** Whether `view` names one of the phone views, so it is kept in the address. */
export function isPhoneView(view: string | null): view is "feed" | "map" {
  return view === "feed" || view === "map";
}
