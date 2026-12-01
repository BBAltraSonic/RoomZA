"use client";

import { Heart, Info, Search, X } from "lucide-react";

import { cn } from "@/lib/utils";

import { useFeedMapKeyHidden, type FeedPinState } from "./feed-map";

/**
 * Drawn inside a pin button (which must be `relative`): "On screen" above the
 * card the feed is showing, a number on the next three, and a heart on saves.
 * Hidden from screen readers; the pin's own label says the same in words.
 */
export function FeedPinBadges({ role, next, saved }: Pick<FeedPinState, "role" | "next" | "saved">) {
  return (
    <>
      {role === "current" ? (
        <span aria-hidden="true" data-slot="feed-pin-on-screen"
          className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--brand-charcoal)] px-2 py-0.5 text-[0.625rem] font-bold uppercase leading-4 tracking-wide text-[var(--brand-panel)] shadow-[var(--elevation-2)]">
          On screen
        </span>
      ) : null}
      {role === "next" && next ? (
        <span aria-hidden="true" data-slot="feed-pin-next"
          className="pointer-events-none absolute -left-2 -top-2 flex size-5 items-center justify-center rounded-full border-2 border-panel bg-forest text-[0.6875rem] font-extrabold leading-none text-white shadow-[var(--elevation-1)]">
          {next}
        </span>
      ) : null}
      {saved ? (
        <span aria-hidden="true" data-slot="feed-pin-saved"
          className="pointer-events-none absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full border border-border bg-panel shadow-[var(--elevation-1)]">
          <Heart className="size-3 fill-[var(--pin-live,currentColor)] text-[var(--pin-live,currentColor)]" />
        </span>
      ) : null}
    </>
  );
}

/** What the pins mean beside the feed. Closing it is remembered on this device; a small button brings it back. */
export function FeedMapKey({ className }: { className?: string }) {
  const [hidden, setHidden] = useFeedMapKeyHidden();
  if (hidden) {
    return (
      <button type="button" onClick={() => setHidden(false)} data-slot="feed-map-key-show"
        className={cn("z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-panel px-3 text-xs font-semibold text-ink shadow-[var(--elevation-2)] hover:bg-warm-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
        <Info className="size-3.5" aria-hidden="true" />
        Map key
      </button>
    );
  }
  return (
    <section aria-label="Map key" data-slot="feed-map-key"
      className={cn("z-10 w-56 rounded-2xl border border-border bg-panel py-2 pl-3 pr-1 text-xs text-ink shadow-[var(--elevation-2)]", className)}>
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold">Map key</h2>
        <button type="button" aria-label="Hide map key" onClick={() => setHidden(true)}
          className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-warm-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <ul className="space-y-1.5 pb-1 pr-2">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-7 shrink-0 rounded-full bg-selection" />
          On screen in the feed
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="flex w-7 shrink-0 justify-center">
            <span className="flex size-4 items-center justify-center rounded-full bg-forest text-[0.625rem] font-extrabold text-white">1</span>
          </span>
          Up next, in order
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="flex w-7 shrink-0 justify-center"><Heart className="size-3.5 fill-[var(--pin-live,currentColor)] text-[var(--pin-live,currentColor)]" /></span>
          Saved
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-7 shrink-0 rounded-full border border-border bg-[var(--brand-panel)] opacity-30 saturate-0" />
          Passed this visit
        </li>
      </ul>
    </section>
  );
}

/**
 * Beside the feed, moving the map does not reshuffle the cards. This pill offers
 * the new area instead; pressing it reloads and starts the feed at the first result.
 */
export function AreaSearchPill({ onSearch, className }: { onSearch: () => void; className?: string }) {
  return (
    <button type="button" onClick={onSearch} data-slot="feed-area-search"
      className={cn("inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--brand-charcoal)] px-4 text-sm font-semibold text-[var(--brand-panel)] shadow-[var(--elevation-3)] animate-in fade-in slide-in-from-top-2 duration-200 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:animate-none", className)}>
      <Search className="size-4" aria-hidden="true" />
      Search this area
    </button>
  );
}
