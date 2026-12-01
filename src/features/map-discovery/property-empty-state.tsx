"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { DiscoveryLocationAction } from "@/features/discovery/location-action";
import { Piko } from "@/features/piko/piko";
import { describeFilters } from "@/features/swipe-feed/feed-empty-state";

type PropertyEmptyStateProps = {
  hasFilters: boolean;
  onClear: () => void;
  location: string;
  selectedPlace?: boolean;
  compact?: boolean;
  /** The search and filters that are on, so the message can name what is narrowing it. */
  query?: string | null;
  filterLabels?: readonly string[];
  /** Specials in the same area, for when there are no homes to see. */
  specialsHref?: string;
};

export function PropertyEmptyState({
  hasFilters,
  onClear,
  location,
  selectedPlace = false,
  compact = false,
  query,
  filterLabels = [],
  specialsHref,
}: PropertyEmptyStateProps) {
  const where = selectedPlace ? `in ${location}` : "in this map area";
  const filters = describeFilters(filterLabels);
  const title = hasFilters
    ? query ? `No homes match “${query}”` : "No homes match these filters"
    : compact
      ? "No homes here yet"
      : `No homes ${where} yet`;
  // "“garden” and 2+ beds are narrowing the homes in Claremont."
  const narrowing = [query ? `“${query}”` : null, filters || null].filter(Boolean).join(" and ") || "Your filters";
  const single = filterLabels.length + Number(Boolean(query)) === 1;
  const description = hasFilters
    ? `${narrowing} ${single ? "is" : "are"} narrowing the homes ${where}. Clear ${single ? "it" : "them"} to see everything, or look somewhere else.`
    : `Nothing is listed ${where} right now. Move the map to look nearby, or choose another location. Viewing ${location}.`;

  return (
    <section className={compact ? "py-1" : "px-5 py-6"} aria-label="No matching homes">
      {!compact ? <Piko mood="noResults" height={100} className="mb-3" /> : null}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {!compact ? <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {hasFilters ? (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-11 items-center rounded-full bg-forest px-5 text-sm font-semibold text-primary-foreground hover:bg-forest/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {query && filterLabels.length ? "Clear search and filters" : query ? "Clear search" : "Clear filters"}
          </button>
        ) : null}
        <DiscoveryLocationAction idPrefix="desktop">Choose another location</DiscoveryLocationAction>
      </div>
      {specialsHref && !compact ? (
        <Link prefetch={false} href={specialsHref} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-4">
          Browse specials here instead
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : null}
    </section>
  );
}
