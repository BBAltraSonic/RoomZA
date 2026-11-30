"use client";

import { List, Map as MapIcon, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import type { FeedFilterSummary } from "./feed-filter-label";

const glass = "pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full border border-media-foreground/20 bg-media-surface/55 text-media-foreground shadow-[var(--elevation-2)] backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The feed's own controls, drawn over the photo so the photo can fill the card
 * (requirements 1.6, 2.4 and 2.5): back out, where you are in the feed, and
 * which filters are on. They stay put while a card is swiped away.
 */
export function FeedOverlayControls({ surface, position, filters, onClose, className }: {
  surface: "desktop" | "mobile";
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

  // On a phone the map is behind the feed; on desktop the map is beside it and the list is what comes back.
  const BackIcon = surface === "desktop" ? List : MapIcon;
  const backLabel = surface === "desktop" ? "List" : "Map";

  return (
    <div data-slot="feed-overlay-controls" className={cn("pointer-events-none absolute inset-x-3 top-5 z-30 flex items-start gap-2", className)}>
      <button ref={back} type="button" onClick={onClose} aria-keyshortcuts="m Escape" className={cn(glass, "shrink-0 px-4 text-sm font-semibold hover:bg-media-surface/75")}>
        <BackIcon className="size-4" aria-hidden="true" />
        {backLabel}
      </button>
      <div className="flex min-w-0 flex-1 justify-end gap-2">
        {filters ? (
          <div role="group" aria-label="Filters on" className={cn(glass, "min-w-0 pl-3 pr-0 text-sm")}>
            <span className="truncate font-semibold">{filters.label}</span>
            <button type="button" onClick={filters.onClear} aria-label={`Clear filters: ${filters.label}`}
              className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-media-foreground/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
        {position && position.total > 0 ? (
          <span data-slot="feed-position" className={cn(glass, "pointer-events-none shrink-0 px-3 text-xs font-semibold tabular-nums")}>
            <span aria-hidden="true">{position.index} / {position.total}</span>
            <span className="sr-only">{position.index} of {position.total}</span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
