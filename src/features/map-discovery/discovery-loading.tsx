import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

/**
 * Placeholder pins sit in the middle band of the map only. The real map chrome
 * (header, tabs, filter chips, zoom controls, results pill, bottom nav) floats
 * over this skeleton, so anything near the edges would show through it.
 */
const MAP_PINS = [
  { left: "22%", top: "40%", size: "size-8" },
  { left: "52%", top: "34%", size: "size-10" },
  { left: "68%", top: "50%", size: "size-8" },
  { left: "34%", top: "58%", size: "size-9" },
  { left: "56%", top: "68%", size: "size-8" },
];

export function MapLoadingSkeleton({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading map"
      className={cn("relative h-full min-h-[520px] overflow-hidden bg-[var(--brand-charcoal)]", className)}
      style={{
        "--panel": "oklch(0.3 0.023 265)",
        "--accent": "oklch(0.27 0.022 265)",
        "--forest": "var(--brand-panel)",
      } as CSSProperties}
    >
      <span className="sr-only">Loading map</span>
      <div className="absolute inset-0 bg-accent/35" aria-hidden="true" />

      <div className="absolute -left-[10%] top-[18%] h-3 w-[120%] rotate-[7deg] rounded-full bg-panel/70" aria-hidden="true" />
      <div className="absolute -left-[8%] top-[54%] h-2.5 w-[116%] -rotate-[11deg] rounded-full bg-panel/70" aria-hidden="true" />
      <div className="absolute left-[28%] top-[-10%] h-[120%] w-2 rotate-[16deg] rounded-full bg-panel/60" aria-hidden="true" />
      <div className="absolute right-[22%] top-[-10%] h-[120%] w-2 -rotate-[8deg] rounded-full bg-panel/60" aria-hidden="true" />

      {MAP_PINS.map((pin) => (
        <span
          key={`${pin.left}-${pin.top}`}
          className={cn(
            "absolute block -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full border-2 border-panel bg-forest/25 motion-reduce:animate-none",
            pin.size,
          )}
          style={{ left: pin.left, top: pin.top }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

const LISTING_SKELETON_KEYS = ["listing-1", "listing-2", "listing-3", "listing-4", "listing-5"];

export function ListingCarouselSkeleton({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading listings"
      className={cn("flex flex-col gap-2", className)}
    >
      <span className="sr-only">Loading homes in this area</span>
      <div className="flex flex-col gap-2.5 px-3 pb-1" aria-hidden="true">
        {LISTING_SKELETON_KEYS.map((key) => (
          <div
            key={key}
            className="flex min-h-28 w-full overflow-hidden rounded-[16px] border border-border/55 bg-card shadow-[var(--elevation-1)]"
          >
            <div className="w-28 shrink-0 bg-muted sm:w-32" />
            <div className="min-w-0 flex-1 space-y-2 px-3 py-3">
              <div className="motion-skeleton h-4 w-24 rounded bg-muted" />
              <div className="motion-skeleton h-3.5 w-4/5 rounded bg-muted" />
              <div className="motion-skeleton h-3 w-3/5 rounded bg-muted" />
              <div className="motion-skeleton h-3 w-2/5 rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
