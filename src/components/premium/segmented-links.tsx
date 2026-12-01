"use client";

import Link from "next/link";
import { useRef } from "react";

import { useSlidingIndicator } from "@/lib/motion/sliding-indicator";
import { cn } from "@/lib/utils";

export type SegmentedLink = { id: string; label: string; href: string };

/**
 * A two-or-three way switch between views of one page (Saved homes / Saved specials),
 * drawn like the feed's Rent / Buy switch: the selection slides between segments.
 */
export function SegmentedLinks({ label, items, active, className }: {
  label: string;
  items: readonly SegmentedLink[];
  /** The `id` of the selected item. */
  active: string;
  className?: string;
}) {
  const nav = useRef<HTMLElement>(null);
  const highlight = useSlidingIndicator<HTMLElement, HTMLSpanElement>(nav, active);
  return (
    <nav ref={nav} aria-label={label}
      className={cn("relative inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-panel p-1 shadow-[var(--shadow-control)] [scrollbar-width:none]", className)}>
      <span ref={highlight} aria-hidden="true" className="peer/segments pointer-events-none absolute left-0 top-0 rounded-full bg-selection opacity-0" />
      {items.map((item) => {
        const selected = item.id === active;
        return (
          <Link key={item.id} href={item.href} aria-current={selected ? "page" : undefined} scroll={false}
            className={cn(
              "relative inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring",
              selected
                ? "bg-selection text-selection-foreground peer-data-[ready=true]/segments:bg-transparent"
                : "text-muted-foreground hover:text-ink",
            )}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
