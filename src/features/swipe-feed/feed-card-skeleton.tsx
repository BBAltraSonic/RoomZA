import { cn } from "@/lib/utils";

/**
 * What the feed looks like while it loads: one card, the photo filling it, the
 * title and price at its foot, ✕ ↶ ♡ on its right edge and the two actions docked
 * under it. Used by the page's loading frame and by the feed itself, so the card
 * that arrives lands where its outline already was.
 */
export function FeedCardSkeleton({ label = "Loading feed", className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label} data-slot="feed-card-skeleton"
      className={cn("relative h-full min-h-[22rem] w-full overflow-hidden bg-media-surface", className)}>
      {/* A soft pulse rather than the shared shimmer sweep, which is drawn for light surfaces. */}
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="absolute inset-0 bg-media-foreground/[0.06]" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-media-surface/90 via-media-surface/45 to-transparent" />

      {/* The position, top right, where the feed's own row draws it. */}
      <div aria-hidden="true" className="absolute right-4 top-8 h-3 w-8 rounded-full bg-media-foreground/20" />

      {/* ♡ ✕ ↶ on the right edge. */}
      <div aria-hidden="true" className="absolute right-3 flex animate-pulse flex-col items-center gap-5 motion-reduce:animate-none" style={{ bottom: "calc(6.5rem + var(--feed-bottom-inset, 0px))" }}>
        {[0, 1, 2].map((index) => <span key={index} className="size-10 rounded-full bg-media-foreground/15" />)}
      </div>

      {/* Title, price, area and facts at the foot of the photo. */}
      <div aria-hidden="true" className="absolute inset-x-4 animate-pulse space-y-2.5 pr-16 motion-reduce:animate-none" style={{ bottom: "calc(6.5rem + var(--feed-bottom-inset, 0px))" }}>
        <div className="h-5 w-3/5 rounded bg-media-foreground/25" />
        <div className="h-4 w-2/5 rounded bg-media-foreground/20" />
        <div className="h-3.5 w-1/2 rounded bg-media-foreground/15" />
        <div className="h-3.5 w-1/3 rounded bg-media-foreground/15" />
      </div>

      {/* The two docked actions. */}
      <div aria-hidden="true" className="absolute inset-x-4 flex animate-pulse gap-2.5 motion-reduce:animate-none" style={{ bottom: "calc(1.25rem + var(--feed-bottom-inset, 0px))" }}>
        <span className="h-11 w-40 rounded-full bg-media-foreground/15" />
        <span className="h-11 w-28 rounded-full bg-media-foreground/20" />
      </div>
    </div>
  );
}
