import { LoaderCircle, MapPin } from "lucide-react";

import { cn } from "@/lib/utils";

import type { WidenedSearch } from "./lib/widen-search";

/**
 * Over the map, says when an empty area is being searched further out and, once
 * something turns up, how far away the nearest result is. The region is always
 * rendered so screen readers hear each change; it never takes clicks from the map.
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
  const message = searching
    ? `No ${noun} here. Looking further out…`
    : widened
      ? `No ${noun} in that area. Nearest is ${widened.distanceKm} km away`
      : null;
  return (
    <div role="status" aria-live="polite" data-slot="area-search-status"
      className={cn("pointer-events-none absolute inset-x-0 top-4 z-[var(--z-controls)] flex justify-center px-20", className)}>
      {message ? (
        <span key={searching ? "searching" : `widened-${widened?.nonce}`}
          className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-3xl bg-[var(--brand-charcoal)] px-4 py-2 text-sm font-semibold text-[var(--brand-panel)] shadow-[var(--elevation-3)] animate-in fade-in slide-in-from-top-2 duration-200 motion-reduce:animate-none">
          {searching
            ? <LoaderCircle className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            : <MapPin className="size-4 shrink-0" aria-hidden="true" />}
          <span>{message}</span>
        </span>
      ) : null}
    </div>
  );
}
