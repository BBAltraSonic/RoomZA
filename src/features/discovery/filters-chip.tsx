"use client";

import { SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Phones: Filters as the first of the quick filter chips, on the feed and its map view.
 * It takes the chips' shape so the row reads as one set of controls; the header's own
 * Filters button steps aside while it shows (pinpoint-header.module.css).
 */
export function FiltersChip({ open, activeCount, controls, onToggle }: {
  open: boolean;
  activeCount: number;
  /** The id of the panel it opens. */
  controls: string;
  onToggle: () => void;
}) {
  return <button type="button" data-slot="filters-chip" aria-expanded={open} aria-controls={controls} onClick={onToggle}
    className={cn(
      "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      open ? "border-forest bg-panel text-ink" : "border-border bg-panel text-ink hover:border-forest/40",
    )}>
    <SlidersHorizontal className="size-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
    <span className="sr-only">Filters</span>
    {activeCount ? <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-selection px-1.5 text-[11px] font-bold tabular-nums text-selection-foreground"><span className="sr-only"> · </span>{activeCount}</span> : null}
  </button>;
}

/** The chips with something before them (Filters), kept outside the list: it is not a quick filter. */
export function ChipsWithLeading({ leading, children }: { leading?: ReactNode; children: ReactNode }) {
  if (!leading) return children;
  return <div className="flex items-center gap-2">{leading}{children}</div>;
}
