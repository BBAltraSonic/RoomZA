import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Room the overlay text leaves at the bottom of the photo for the action dock.
 * The dock is sticky, so at the top of a card it sits on the photo itself.
 */
export const FEED_DOCK_CLEARANCE = "calc(6rem + env(safe-area-inset-bottom, 0px))";

/** Styles for the action bar inside the dock: a floating panel on the photo, a flat bar once scrolled. */
export function feedDockBarClass(onPhoto: boolean) {
  return onPhoto
    ? "rounded-2xl border border-border/40 bg-panel/90 pb-3 shadow-[var(--elevation-3)] backdrop-blur-md"
    : "rounded-none";
}

/**
 * The card's actions (Book, Directions; Message, Viewing). At the top of a card they float
 * on the photo so the photo can fill the card; once the details scroll in they become
 * the usual bar pinned to the bottom (requirement 4.2 and 4.4).
 */
export function FeedActionDock({ onPhoto, children }: { onPhoto: boolean; children: ReactNode }) {
  return (
    <div data-slot="feed-action-dock" data-on-photo={onPhoto || undefined}
      className={cn("sticky bottom-0 z-20 transition-[padding] duration-200 motion-reduce:transition-none", onPhoto && "px-3 pb-3")}>
      {children}
    </div>
  );
}
