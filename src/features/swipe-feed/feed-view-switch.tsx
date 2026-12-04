"use client";

import { Layers, Map as MapIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export type FeedViewMode = "feed" | "map";

const option = "flex size-10 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Phones: one card at a time, or the map with a row of the same cards. Sits in the
 * app bar beside the location, so it is in the same place in both views. Kept tiny:
 * it ships with the page, while the map's card row loads only when it is opened.
 */
export function FeedViewSwitch({ value, onChange, className }: { value: FeedViewMode; onChange: (value: FeedViewMode) => void; className?: string }) {
  return (
    <div role="group" aria-label="View" data-slot="feed-view-switch"
      className={cn("flex shrink-0 gap-0.5 rounded-full border border-[var(--border)] bg-[var(--panel)] p-0.5", className)}>
      {(["feed", "map"] as const).map((mode) => {
        const Icon = mode === "feed" ? Layers : MapIcon;
        const active = value === mode;
        return (
          <button key={mode} type="button" aria-label={mode === "feed" ? "Feed" : "Map"} aria-pressed={active}
            onClick={() => { if (!active) onChange(mode); }}
            className={cn(option, active ? "bg-[var(--brand-amber)] text-[var(--brand-charcoal)]" : "text-[var(--muted-foreground)] hover:text-[var(--ink)]")}>
            <Icon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
