"use client";

import { List, Map as MapIcon, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { FeedFilterSummary } from "./feed-filter-label";

/** Plain icons and text on the photo, as short-video apps draw them: no pills, a soft shadow. */
const plain = "pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full text-media-foreground [filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.6))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The feed's own controls, drawn over the photo so the photo can fill the card
 * (requirements 1.6, 2.4 and 2.5): the browse controls (`leading`), where you are in
 * the feed, and which filters are on. They stay put while a card is swiped away.
 */
export function FeedOverlayControls({ surface, position, filters, solid = false, leading, onClose, className }: {
  surface: "desktop" | "mobile";
  /** The card is scrolled into its details: the row gets a solid strip instead of a soft shade. */
  solid?: boolean;
  /** Shown once a card is on screen. */
  position?: { index: number; total: number };
  filters?: FeedFilterSummary;
  /**
   * The browse controls (market, sort) that would otherwise sit in the hidden results
   * panel. On the left of the row on desktop; on phones the page's categories hold the
   * row's centre, so they take a line of their own under it.
   */
  leading?: ReactNode;
  /** A way out of the feed. Without it there is no back button and no M / Escape. */
  onClose?: () => void;
  className?: string;
}) {
  const back = useRef<HTMLButtonElement>(null);
  // Move focus into the feed when it opens, and hand it back to the opener when it closes.
  // Only when the feed opens over something: as the page itself it leaves focus where it is.
  useLayoutEffect(() => {
    if (!back.current) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // No focus ring unless the visitor is using a keyboard; focus still moves for assistive tech.
    back.current.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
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

  return (
    // A soft shade keeps the controls legible on bright photos and turns solid over the details.
    // It wraps the controls, so it grows when they take a second line.
    <div data-slot="feed-top-shade" data-solid={solid || undefined}
      className={cn("pointer-events-none absolute inset-x-0 top-0 z-30 px-3 pb-3 pt-5 transition-colors duration-200 motion-reduce:transition-none",
        solid ? "bg-media-surface" : "bg-gradient-to-b from-media-surface/55 to-transparent", className)}>
      {/* One row: the browse controls (or a way back) on the left, then on the right the filters that
          are on (desktop) and the position. On phones the page's categories sit centred in the same
          row and Filters beside the position (pinpoint-header.module.css), so the browse controls take
          the line under it. On a narrow desktop rail the right side wraps under them instead. */}
      <div data-slot="feed-overlay-controls" className="flex flex-wrap items-center gap-2">
        {onClose ? (
          <button ref={back} type="button" onClick={onClose} aria-keyshortcuts="m Escape" aria-label={surface === "mobile" ? backLabel : undefined}
            className={cn(plain, "shrink-0 text-sm font-semibold", surface === "mobile" ? "w-11 justify-center" : "px-1")}>
            <BackIcon className={surface === "mobile" ? "size-6" : "size-5"} strokeWidth={1.9} aria-hidden="true" />
            {surface === "mobile" ? null : backLabel}
          </button>
        ) : null}
        {leading ? (
          <div data-slot="feed-toolbar"
            className={cn("pointer-events-auto flex min-w-0 max-w-full items-center gap-2 overflow-x-auto [scrollbar-width:none] [&>*]:shrink-0",
              surface === "mobile" && "order-last w-full")}>
            {leading}
          </div>
        ) : null}
        {/* min-h-11 holds the row's height on phones, where Filters and the categories float over it. */}
        <div className="ml-auto flex min-h-11 min-w-0 items-center justify-end gap-3">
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
    </div>
  );
}
