"use client";

import { List, Map as MapIcon, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { FeedFilterSummary } from "./feed-filter-label";
import { holdFeedImmersive } from "./feed-immersive";

/** What the top row sits on: a photo, or the page itself (loading is done and no card is showing). */
export type FeedBackdrop = "media" | "plain";

/**
 * Plain icons and text, as short-video apps draw them: no pills. Over a photo they
 * are white with a soft shadow; over the page they take its ink, so they never wash out.
 */
const plainControl = (backdrop: FeedBackdrop) => cn(
  "pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
  backdrop === "media" ? "text-media-foreground [filter:drop-shadow(0_1px_3px_rgb(0_0_0/0.75))]" : "text-ink",
);

/**
 * The feed's own controls, drawn over the photo so the photo can fill the card
 * (requirements 1.6, 2.4 and 2.5): the browse controls (`leading`), where you are in
 * the feed, and which filters are on. They stay put while a card is swiped away.
 */
export function FeedOverlayControls({ surface, position, filters, solid = false, backdrop = "media", leading, chips, onClose, className }: {
  surface: "desktop" | "mobile";
  /** "plain" when no photo is under the row (the empty state): no shade, ink-coloured controls. */
  backdrop?: FeedBackdrop;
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
  /**
   * The quick filters (All homes, NSFAS, Furnished… or Ending soon, Free…), one tap each.
   * They take a line of their own under the row and scroll sideways when they run long.
   */
  chips?: ReactNode;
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
    return holdFeedImmersive();
  }, [surface]);

  // The header's categories float in this row on phones; they follow the same backdrop.
  useEffect(() => {
    if (surface !== "mobile") return;
    document.body.dataset.feedBackdrop = backdrop;
    return () => { delete document.body.dataset.feedBackdrop; };
  }, [surface, backdrop]);
  const plain = plainControl(backdrop);

  // On a phone the map is behind the feed; on desktop the map is beside it and the list is what comes back.
  const BackIcon = surface === "desktop" ? List : MapIcon;
  const backLabel = surface === "desktop" ? "List" : "Map";

  return (
    // A soft shade keeps the controls legible on bright photos and turns solid over the details.
    // It wraps the controls, so it grows when they take a second line.
    <div data-slot="feed-top-shade" data-solid={solid || undefined}
      className={cn("pointer-events-none absolute inset-x-0 top-0 z-30 px-3 pb-3 pt-5 transition-colors duration-200 motion-reduce:transition-none",
        solid ? "bg-media-surface" : backdrop === "media" ? "bg-gradient-to-b from-media-surface/55 to-transparent" : "bg-transparent", className)}>
      {/* One row: the browse controls (or a way back) on the left, then on the right the filters that
          are on (desktop) and the position. On phones the page's categories sit centred in the same
          row (pinpoint-header.module.css) and Filters leads the chips, so the browse controls take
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
        {/* min-h-11 holds the row's height on phones, where the categories float over it. */}
        <div className="ml-auto flex min-h-11 min-w-0 items-center justify-end gap-3">
          {/* Phones show the count on the Filters chip under this row instead. */}
          {filters && surface === "desktop" ? (
            <div role="group" aria-label="Filters on" className={cn(plain, "min-w-0 text-sm")}>
              <span className="truncate font-semibold">{filters.label}</span>
              <button type="button" onClick={filters.onClear} aria-label={`Clear filters: ${filters.label}`}
                className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-current/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
          {position && position.total > 0 ? (
            <span data-slot="feed-position" className={cn(plain, "pointer-events-none shrink-0 justify-end text-sm font-bold tabular-nums", surface === "mobile" && "w-12")}>
              <span aria-hidden="true">{position.index} / {position.total}</span>
              <span className="sr-only">{position.index} of {position.total}</span>
            </span>
          ) : null}
        </div>
      </div>
      {chips ? (
        // Bleeds to the shade's edges so the chips scroll off the side of the screen, not short of it.
        // Over a photo they turn frosted (globals.css); over the plain page they keep their panel look.
        <div data-slot="feed-chips" data-backdrop={backdrop}
          className={cn("pointer-events-auto -mx-3 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_button]:whitespace-nowrap [&_li]:shrink-0 [&_ul]:flex-nowrap",
            // On phones the categories float just above: leave them some room.
            surface === "mobile" ? "mt-3" : "mt-1")}>
          {chips}
        </div>
      ) : null}
    </div>
  );
}
