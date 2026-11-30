"use client";

import { List, Map as MapIcon, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import type { FeedFilterSummary } from "./feed-filter-label";

/** Plain icons and text on the photo, as short-video apps draw them: no pills, a soft shadow. */
const plain = "pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full text-media-foreground [filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.6))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The feed's own controls, drawn over the photo so the photo can fill the card
 * (requirements 1.6, 2.4 and 2.5): back out, where you are in the feed, and
 * which filters are on. They stay put while a card is swiped away.
 */
export function FeedOverlayControls({ surface, position, filters, solid = false, onClose, className }: {
  surface: "desktop" | "mobile";
  /** The card is scrolled into its details: the row gets a solid strip instead of a soft shade. */
  solid?: boolean;
  /** Shown once a card is on screen. */
  position?: { index: number; total: number };
  filters?: FeedFilterSummary;
  onClose: () => void;
  className?: string;
}) {
  const back = useRef<HTMLButtonElement>(null);
  // Move focus into the feed when it opens, and hand it back to the opener when it closes.
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // No focus ring unless the visitor is using a keyboard; focus still moves for assistive tech.
    back.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);

  // On phones the feed runs edge to edge: the categories float on the photo and the
  // dock floats over its bottom (globals.css and pinpoint-header.module.css).
  useEffect(() => {
    if (surface !== "mobile") return;
    document.body.dataset.feedImmersive = "true";
    return () => { delete document.body.dataset.feedImmersive; };
  }, [surface]);

  // On a phone the map is behind the feed; on desktop the map is beside it and the list is what comes back.
  const BackIcon = surface === "desktop" ? List : MapIcon;
  const backLabel = surface === "desktop" ? "List" : "Map";

  return (<>
    {/* A soft shade keeps the row legible on bright photos; it turns solid over the details. */}
    <div aria-hidden="true" data-slot="feed-top-shade" data-solid={solid || undefined}
      className={cn("pointer-events-none absolute inset-x-0 top-0 z-[25] h-[4.75rem] transition-colors duration-200 motion-reduce:transition-none",
        solid ? "bg-media-surface" : "bg-gradient-to-b from-media-surface/55 to-transparent")} />
    {/* One row: back out on the left, then on the right the filters that are on (desktop) and the
        position. On phones the page's categories sit centred in the same row and Filters beside the
        position (pinpoint-header.module.css). */}
    <div data-slot="feed-overlay-controls" className={cn("pointer-events-none absolute inset-x-3 top-5 z-30 flex items-center gap-2", className)}>
      <button ref={back} type="button" onClick={onClose} aria-keyshortcuts="m Escape" aria-label={surface === "mobile" ? backLabel : undefined}
        className={cn(plain, "shrink-0 text-sm font-semibold", surface === "mobile" ? "w-11 justify-center" : "px-1")}>
        <BackIcon className={surface === "mobile" ? "size-6" : "size-5"} strokeWidth={1.9} aria-hidden="true" />
        {surface === "mobile" ? null : backLabel}
      </button>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
        {/* Phones show the count on the Filters icon beside this row instead. */}
        {filters && surface === "desktop" ? (
          <div role="group" aria-label="Filters on" className={cn(plain, "min-w-0 text-sm")}>
            <span className="truncate font-semibold">{filters.label}</span>
            <button type="button" onClick={filters.onClear} aria-label={`Clear filters: ${filters.label}`}
              className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-media-foreground/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
        {position && position.total > 0 ? (
          <span data-slot="feed-position" className={cn(plain, "pointer-events-none shrink-0 justify-end text-xs font-semibold tabular-nums", surface === "mobile" && "w-12")}>
            <span aria-hidden="true">{position.index} / {position.total}</span>
            <span className="sr-only">{position.index} of {position.total}</span>
          </span>
        ) : null}
      </div>
    </div>
  </>);
}
