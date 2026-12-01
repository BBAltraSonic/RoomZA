import { MapPin } from "lucide-react";

import { cn } from "@/lib/utils";

import type { WidenedSearch } from "./lib/widen-search";

/**
 * Over the map, says how far away the nearest result is once an empty area has been
 * searched further out. The search itself shows nothing on the map (the map moving
 * out is the feedback) and is only announced. The region is always rendered so screen
 * readers hear each change; it never takes clicks from the map.
 */
export function AreaSearchStatus({
  searching,
  widened,
  noun = "homes",
  className,
}: {
  searching: boolean;
  widened: WidenedSearch | null | undefined;
  /** What the map shows, in the plural: "homes", "specials". */
  noun?: string;
  className?: string;
}) {
  return (
    <div role="status" aria-live="polite" data-slot="area-search-status"
      className={cn("pointer-events-none absolute inset-x-0 top-4 z-[var(--z-controls)] flex justify-center px-20", className)}>
      {searching ? (
        <span className="sr-only">{`No ${noun} here. Looking further out…`}</span>
      ) : widened ? (
        <span key={`widened-${widened.nonce}`}
          className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-3xl bg-[var(--brand-charcoal)] px-4 py-2 text-sm font-semibold text-[var(--brand-panel)] shadow-[var(--elevation-3)] animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none">
          <MapPin className="size-4 shrink-0" aria-hidden="true" />
          <span>{`No ${noun} in that area. Nearest is ${widened.distanceKm} km away`}</span>
        </span>
      ) : null}
    </div>
  );
}
