import type { ReactNode } from "react";

/**
 * Room the overlay text leaves at the bottom of the photo for the action dock.
 * The dock is sticky, so at the top of a card it sits on the photo itself.
 */
export const FEED_DOCK_CLEARANCE = "calc(4rem + env(safe-area-inset-bottom, 0px) + var(--feed-bottom-inset, 0px))";

/** On the photo the actions are small chips under the text, clear of the side rail. */
const chips = [
  "border-transparent bg-transparent px-4 pt-0 pb-3 shadow-none",
  "[&_[role=group]]:flex [&_[role=group]]:flex-wrap [&_[role=group]]:justify-start [&_[role=group]]:gap-2 [&_[role=group]]:pr-16",
  "[&_[role=group]>*]:w-auto [&_[role=group]>*]:flex-none [&_[role=group]_[data-side]]:flex-none",
  "[&_[role=group]_a]:min-h-10 [&_[role=group]_button]:h-10 [&_[role=group]_button]:min-h-10 [&_[role=group]_button]:w-auto",
  "[&_[role=group]_a]:rounded-full [&_[role=group]_button]:rounded-full [&_[role=group]_a]:px-4 [&_[role=group]_button]:px-4",
  "[&_[role=group]_a]:text-sm [&_[role=group]_button]:text-sm [&_[role=group]_a]:font-bold [&_[role=group]_button]:font-bold",
  "[&_[role=group]_a]:border-media-foreground/25 [&_[role=group]_button]:border-media-foreground/25",
  "[&_[role=group]_a]:bg-media-surface/45 [&_[role=group]_button]:bg-media-surface/45",
  "[&_[role=group]_a]:text-media-foreground [&_[role=group]_button]:text-media-foreground",
  "[&_[role=group]_a]:backdrop-blur-md [&_[role=group]_button]:backdrop-blur-md",
  // The main action is the one solid white chip.
  "[&_[role=group]_[data-emphasis=primary]]:border-transparent [&_[role=group]_[data-emphasis=primary]]:bg-[var(--brand-panel)] [&_[role=group]_[data-emphasis=primary]]:text-[var(--brand-charcoal)]",
].join(" ");

/**
 * Room under the action row. On the photo the dock itself sits above the page's floating
 * dock; once the details scroll in the bar runs on under that dock, so its own padding lifts
 * the actions clear of it. Passed inline: the bar sets its padding inline, which a class can't beat.
 */
export function feedDockBarPadding(onPhoto: boolean) {
  return onPhoto ? "0.75rem" : "calc(0.75rem + var(--feed-bottom-inset, 0px))";
}

/**
 * Styles for the action row inside the dock: small chips on the photo (the main one solid
 * white, which reads on a dark photo where navy would not), the usual flat bar once the
 * details scroll in.
 */
export function feedDockBarClass(onPhoto: boolean) {
  return onPhoto ? chips : "rounded-none pb-[calc(0.75rem+var(--feed-bottom-inset,0px))]";
}

/**
 * The card's actions. At the top of a card they are small chips on the photo (Book,
 * Directions), with ✕ ↶ ♡ on the side rail; once the details scroll in they become the usual
 * bar pinned to the bottom, Book | ✕ ↶ ♡ | Directions, so ✕ and ♡ stay in reach
 * (requirements 4.2, 4.4 and 4.5).
 */
export function FeedActionDock({ onPhoto, children }: { onPhoto: boolean; children: ReactNode }) {
  return (
    // On phones the page's dock floats over the feed's bottom edge, so the actions sit
    // just above it (--feed-bottom-inset) and the photo or bar runs on underneath.
    <div data-slot="feed-action-dock" data-on-photo={onPhoto || undefined}
      className="sticky bottom-0 z-20"
      style={{ paddingBottom: onPhoto ? "var(--feed-bottom-inset, 0px)" : undefined }}>
      {children}
    </div>
  );
}
