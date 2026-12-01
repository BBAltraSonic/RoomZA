"use client";

import Image from "next/image";
import { Heart, ImageOff, Layers } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/** One card in the row over the map: enough to choose, the rest is in the feed. */
export type FeedMapRowItem = {
  id: string;
  title: string;
  imageUrl?: string | null;
  /** The headline figure, e.g. "R 9 500", and what it is per ("/month"). Some specials have none. */
  price?: string | null;
  priceSuffix?: string | null;
  /** One line, e.g. "Parkhurst · 1 bed · 1 bath". */
  facts: string;
};

/** How long a scroll must be still before the card under it counts as chosen (where `scrollend` is missing). */
const SETTLE_MS = 120;

/**
 * Phones, map view: the feed's cards as a row over the map. Swiping it chooses a card,
 * which lights its pin and becomes the card the feed opens on; choosing a pin scrolls
 * the row to it. "Open in feed" goes back to one card at a time on that one.
 */
export function FeedMapRow({ items, currentId, noun, onCurrentChange, onOpenInFeed, isSaved, onToggleSave, onHeightChange, className }: {
  items: readonly FeedMapRowItem[];
  currentId: string | null;
  /** Plural, for "3 of 42 homes in this area". */
  noun: string;
  onCurrentChange: (id: string) => void;
  onOpenInFeed: (id: string) => void;
  isSaved: (id: string) => boolean;
  onToggleSave: (id: string) => void;
  /** The row's height, so the map can keep pins clear of it. */
  onHeightChange?: (height: number) => void;
  className?: string;
}) {
  const reducedMotion = Boolean(useReducedMotion());
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLUListElement>(null);
  // The card the row is scrolling to on its own; the scroll it causes is not a choice.
  const steering = useRef<string | null>(null);
  const settleTimer = useRef<number | null>(null);
  const index = currentId ? items.findIndex((item) => item.id === currentId) : -1;

  useLayoutEffect(() => {
    const node = root.current;
    if (!node || !onHeightChange) return;
    onHeightChange(node.offsetHeight);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => onHeightChange(node.offsetHeight));
    observer.observe(node);
    return () => { observer.disconnect(); onHeightChange(0); };
  }, [onHeightChange]);

  const cardAt = useCallback((id: string) => scroller.current?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`) ?? null, []);

  // Follow a choice made elsewhere (a pin, the feed, a new area): bring its card into the row.
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    const list = scroller.current;
    if (!list || !currentId || shown === currentId) return;
    const card = cardAt(currentId);
    if (!card) return;
    const left = card.offsetLeft - list.offsetLeft - parseFloat(getComputedStyle(list).paddingLeft || "0");
    // The first time the row opens it is already in place; later it glides.
    const instant = shown === null || reducedMotion;
    if (Math.abs(list.scrollLeft - left) > 1) {
      steering.current = currentId;
      list.scrollTo({ left, behavior: instant ? "instant" : "smooth" });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- remembers which card the row already shows
    setShown(currentId);
  }, [cardAt, currentId, reducedMotion, shown]);

  const settle = useCallback(() => {
    const list = scroller.current;
    if (!list) return;
    const cards = [...list.querySelectorAll<HTMLElement>("[data-row-id]")];
    if (cards.length === 0) return;
    const start = list.scrollLeft + parseFloat(getComputedStyle(list).paddingLeft || "0");
    let nearest = cards[0]!;
    for (const card of cards) {
      if (Math.abs(card.offsetLeft - list.offsetLeft - start) < Math.abs(nearest.offsetLeft - list.offsetLeft - start)) nearest = card;
    }
    const id = nearest.dataset.rowId!;
    const steered = steering.current;
    steering.current = null;
    if (steered && steered === id) return;
    setShown(id);
    if (id !== currentId) onCurrentChange(id);
  }, [currentId, onCurrentChange]);

  useEffect(() => {
    const list = scroller.current;
    if (!list) return;
    const supportsScrollEnd = "onscrollend" in window;
    const onScroll = () => {
      if (supportsScrollEnd) return;
      if (settleTimer.current) window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(settle, SETTLE_MS);
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    if (supportsScrollEnd) list.addEventListener("scrollend", settle);
    return () => {
      list.removeEventListener("scroll", onScroll);
      list.removeEventListener("scrollend", settle);
      if (settleTimer.current) window.clearTimeout(settleTimer.current);
    };
  }, [settle]);

  return (
    <div ref={root} data-slot="feed-map-row" className={cn("pointer-events-none pb-[calc(0.75rem+var(--feed-bottom-inset,0px))]", className)}>
      <p aria-live="polite" className="mb-2 px-4">
        <span className="pointer-events-auto inline-flex min-h-7 items-center rounded-full border border-border bg-panel px-3 text-xs font-bold text-ink shadow-[var(--elevation-1)]">
          {items.length === 0 ? `No ${noun} in this area` : index >= 0 ? `${index + 1} of ${items.length} ${noun} in this area` : `${items.length} ${noun} in this area`}
        </span>
      </p>
      {items.length === 0 ? (
        <p className="pointer-events-auto mx-3 rounded-[1.25rem] bg-panel p-4 text-sm text-muted-foreground shadow-[var(--elevation-3)]">
          Move the map and press <span className="font-semibold text-ink">Search this area</span>, or loosen your filters.
        </p>
      ) : (
        <ul ref={scroller} aria-label={`${noun[0]!.toUpperCase()}${noun.slice(1)} on the map`}
          className="pointer-events-auto flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none] [scroll-padding-inline:0.75rem] [&::-webkit-scrollbar]:hidden">
          {items.map((item) => (
            <RowCard key={item.id} item={item} current={item.id === currentId} saved={isSaved(item.id)}
              onOpenInFeed={() => onOpenInFeed(item.id)} onToggleSave={() => onToggleSave(item.id)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RowCard({ item, current, saved, onOpenInFeed, onToggleSave }: {
  item: FeedMapRowItem; current: boolean; saved: boolean; onOpenInFeed: () => void; onToggleSave: () => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <li data-row-id={item.id} aria-current={current || undefined} className="w-[calc(100%-2.5rem)] max-w-sm shrink-0 snap-start">
      <article aria-label={item.title}
        className={cn("flex h-full gap-3 rounded-[1.25rem] border bg-panel p-2.5 shadow-[var(--elevation-3)] transition-colors", current ? "border-selection" : "border-transparent")}>
        <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-media-surface">
          {item.imageUrl && !failed ? (
            <Image src={item.imageUrl} alt="" fill sizes="96px" loading="lazy" className="object-cover" onError={() => setFailed(true)} />
          ) : (
            <div className="flex size-full items-center justify-center text-media-foreground/60"><ImageOff className="size-5" aria-hidden="true" /></div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="line-clamp-2 text-[0.9375rem] font-bold leading-tight text-ink">{item.title}</h3>
          {item.price ? (
            <p className="text-[0.9375rem] font-extrabold text-ink">
              {item.price}{item.priceSuffix ? <span className="text-xs font-medium text-muted-foreground"> {item.priceSuffix}</span> : null}
            </p>
          ) : null}
          <p className="truncate text-xs text-muted-foreground">{item.facts}</p>
          <div className="mt-auto flex items-center gap-1.5 pt-1.5">
            <button type="button" onClick={onOpenInFeed}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--brand-charcoal)] px-3 text-[0.8125rem] font-bold text-[var(--brand-panel)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              <Layers className="size-4" aria-hidden="true" />
              Open in feed
            </button>
            <button type="button" onClick={onToggleSave} aria-pressed={saved} aria-label={`Save ${item.title}`}
              className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-panel text-ink hover:bg-warm-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Heart className={cn("size-[1.125rem]", saved && "fill-[var(--pin-live,currentColor)] text-[var(--pin-live,currentColor)]")} aria-hidden="true" />
            </button>
          </div>
        </div>
      </article>
    </li>
  );
}
