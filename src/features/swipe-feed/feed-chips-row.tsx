import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The quick filter chips on a line of their own, as the feed and its map view draw them:
 * one row that scrolls sideways when it runs long. Over a photo or the map it is frosted
 * (`backdrop="media"`, globals.css); over the plain page the chips keep their panel look.
 * Kept apart from the feed's controls so the map view can draw it without the feed's chunk.
 */
export function FeedChipsRow({ backdrop, className, children }: { backdrop: "media" | "plain"; className?: string; children: ReactNode }) {
  return (
    <div data-slot="feed-chips" data-backdrop={backdrop}
      className={cn("pointer-events-auto overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_button]:whitespace-nowrap [&_li]:shrink-0 [&_ul]:flex-nowrap", className)}>
      {children}
    </div>
  );
}
