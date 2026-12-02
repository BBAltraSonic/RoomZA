"use client";

import { CalendarClock, ChevronUp, MapPin } from "lucide-react";
import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDealPrice } from "@/features/discovery/deal-format";
import { SpecialActions, SpecialDetailSections, specialLabel } from "@/features/discovery/special-detail-content";
import type { SpecialDetailData, SpecialDetailState, SpecialDetailTarget } from "@/features/discovery/special-detail-data";
import { useSpecialDetail } from "@/features/discovery/use-special-detail";
import { formatEntryTimeSast } from "@/features/entries/schema";

import { DecisionBar, FeedSideRail } from "./decision-bar";
import { FEED_DOCK_CLEARANCE, FeedActionDock, feedDockBarClass } from "./feed-action-dock";
import type { FeedCardHandle } from "./feed-card";
import { stepPhoto } from "./feed-media";
import { PhotoStage } from "./photo-stage";
import type { SwipeDecision } from "./swipe-physics";
import { useSwipeGesture } from "./use-swipe-gesture";


type SpecialFeedCardProps = {
  target: SpecialDetailTarget;
  /** From the map results, shown at once while availability is checked. */
  seed: SpecialDetailState;
  active: boolean;
  saved: boolean;
  canUndo: boolean;
  reducedMotion: boolean;
  onDecision: (decision: SwipeDecision) => void;
  onUndo: () => void;
  /** The special has ended, been withdrawn or is no longer approved. */
  onGone: () => void;
  /** Without it the details show no "Open on map". */
  onOpenOnMap?: () => void;
  ref?: Ref<FeedCardHandle>;
};

/**
 * One special in the swipe feed. The photo fills the card from top to bottom with
 * Book and Directions docked on it, and scrolling up shows the same details the
 * Specials detail view shows.
 */
export function SpecialFeedCard({
  target, seed, active, saved, canUndo, reducedMotion, onDecision, onUndo, onGone, onOpenOnMap, ref,
}: SpecialFeedCardProps) {
  const titleId = useId();
  const detailsId = useId();
  const scrollRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const controller = useSpecialDetail(target, seed);
  const { detail, checking, acting, error, directions } = controller;
  // Keep showing what the map knew until the check says otherwise.
  const item: SpecialDetailData | null = detail ? detail.item : seed.item;
  const shown = item ?? seed.item!;
  const imageUrls = (shown.media ?? []).map((media) => media.url);

  const gone = !checking && !error && detail !== null && detail.item === null;
  useEffect(() => { if (gone) onGone(); }, [gone, onGone]);

  const onTap = useCallback((xRatio: number) => {
    setPhotoIndex((index) => stepPhoto({ index, count: imageUrls.length, xRatio }));
  }, [imageUrls.length]);
  const getTarget = useCallback(() => scrollRef.current, []);
  const gesture = useSwipeGesture({ enabled: active && !scrolled, reducedMotion, onDecision, onTap, getTarget });
  useImperativeHandle(ref, () => ({ decide: gesture.flyOut }), [gesture.flyOut]);

  const label = specialLabel(shown.category);
  const upcoming = detail?.status === "upcoming" || seed.status === "upcoming";

  return (
    <article
      ref={scrollRef}
      aria-labelledby={titleId}
      aria-hidden={active ? undefined : true}
      inert={!active}
      data-slot="feed-card"
      data-special-id={target.id}
      onScroll={(event) => {
        const next = event.currentTarget.scrollTop > 4;
        setScrolled((current) => (current === next ? current : next));
      }}
      className="scroll-contained absolute inset-0 overflow-y-auto overscroll-contain bg-panel text-ink scrollbar-hide"
    >
      <div
        {...gesture.bind}
        data-slot="feed-media-stage"
        className="relative min-h-[22rem] select-none overflow-hidden bg-media-surface text-media-foreground will-change-transform"
        style={{ ...gesture.bind.style, height: "100%" }}
      >
        <PhotoStage imageUrls={imageUrls} title={shown.title} index={photoIndex} eager={active} />

        <span aria-hidden="true" className="pointer-events-none absolute left-5 top-24 z-10 -rotate-12 rounded-lg border-4 border-selection bg-media-surface/40 px-3 py-1 text-2xl font-black uppercase tracking-wide text-selection"
          style={{ opacity: "var(--swipe-save-opacity, 0)" }}>Save</span>
        <span aria-hidden="true" className="pointer-events-none absolute right-5 top-24 z-10 rotate-12 rounded-lg border-4 border-media-foreground bg-media-surface/40 px-3 py-1 text-2xl font-black uppercase tracking-wide text-media-foreground"
          style={{ opacity: "var(--swipe-pass-opacity, 0)" }}>Pass</span>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-media-surface/90 via-media-surface/45 to-transparent pl-4 pr-20 pt-24" style={{ paddingBottom: FEED_DOCK_CLEARANCE }}>
          <p className="text-xs font-bold uppercase tracking-wide text-media-foreground/90 [text-shadow:0_1px_4px_rgb(0_0_0/0.7)]">{label}{upcoming ? " · Upcoming" : ""}</p>
          <h2 id={titleId} className="mt-1 line-clamp-2 text-xl font-extrabold leading-snug tracking-tight [text-shadow:0_1px_4px_rgb(0_0_0/0.7)]">{shown.title}</h2>
          {shown.priceCents !== undefined ? (
            <p className="mt-0.5 text-lg font-extrabold [text-shadow:0_1px_4px_rgb(0_0_0/0.7)]">
              {formatDealPrice(shown.priceCents)}
              {shown.originalPriceCents !== undefined && shown.originalPriceCents > shown.priceCents ? (
                <span className="ml-2 text-sm font-semibold text-media-foreground/80 line-through">{formatDealPrice(shown.originalPriceCents)}</span>
              ) : null}
            </p>
          ) : null}
          <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-semibold text-media-foreground/90 [text-shadow:0_1px_4px_rgb(0_0_0/0.7)]">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{shown.identity}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-media-foreground/90 [text-shadow:0_1px_4px_rgb(0_0_0/0.7)]">
            <CalendarClock className="size-4 shrink-0" aria-hidden="true" />
            <span>{upcoming ? "Starts " + formatEntryTimeSast(shown.startsAt) : "Until " + formatEntryTimeSast(shown.endsAt)}</span>
          </p>
          <button
            type="button"
            aria-controls={detailsId}
            onClick={() => scrollRef.current?.scrollTo({ top: scrollRef.current.clientHeight * 0.6, behavior: reducedMotion ? "auto" : "smooth" })}
            className="pointer-events-auto -ml-1 mt-1 flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-bold text-media-foreground/90 [text-shadow:0_1px_4px_rgb(0_0_0/0.7)] hover:text-media-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronUp className="size-4" aria-hidden="true" />
            Details
          </button>
        </div>
        <div className="absolute right-2 z-20" style={{ bottom: FEED_DOCK_CLEARANCE }}>
          <FeedSideRail onPass={() => gesture.flyOut("pass")} onSave={() => gesture.flyOut("save")} onUndo={onUndo} saved={saved} canUndo={canUndo} disabled={!active} />
        </div>
      </div>

      <div id={detailsId} className="space-y-5 p-4" data-slot="feed-details">
        <p role="status" className="text-sm text-muted-foreground">
          {checking ? "Checking current availability…" : error ? "Availability could not be checked." : upcoming ? "Upcoming" : "Available now"}
        </p>
        <SpecialDetailSections item={shown} />
        <SpecialActions item={shown} disabled={checking || acting || !item} acting={acting} contained onDirections={() => void directions()} part="secondary" split />
        {error ? (
          <div className="rounded-xl border border-status-warning-border bg-status-warning-surface p-4 text-sm text-status-warning-text">
            <p role="alert">{error}</p>
            <Button variant="outline" className="mt-3 min-h-11" onClick={controller.refresh}>Check again</Button>
          </div>
        ) : null}
        {onOpenOnMap ? (
          <Button variant="outline" className="min-h-11" onClick={onOpenOnMap}>
            <MapPin className="size-4" aria-hidden="true" />
            Open on map
          </Button>
        ) : null}
      </div>

      <FeedActionDock onPhoto={!scrolled}>
        <SpecialActions item={shown} disabled={checking || acting || !item} acting={acting} contained onDirections={() => void directions()} part="primary" split={scrolled} className={cn("px-3", feedDockBarClass(!scrolled))}
          middle={scrolled ? <DecisionBar compact onPass={() => gesture.flyOut("pass")} onSave={() => gesture.flyOut("save")} onUndo={onUndo} saved={saved} canUndo={canUndo} disabled={!active} /> : undefined} />
      </FeedActionDock>
    </article>
  );
}
