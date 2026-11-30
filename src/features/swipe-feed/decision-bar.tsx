"use client";

import { Heart, Undo2, X } from "lucide-react";

import type React from "react";

import { cn } from "@/lib/utils";

const barButton = "flex w-12 shrink-0 flex-col items-center gap-0.5 rounded-lg py-0.5 text-[10px] font-semibold leading-none text-ink transition-[transform,color] duration-[var(--motion-fast)] active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 motion-reduce:transform-none motion-reduce:transition-none";

/**
 * ✕ / ↶ / ♡ as plain icons with a small label under each, the same look as the side rail
 * but in ink, for the flat bar a card shows once its details scroll in. Every swipe has a
 * button here (requirement 10.1).
 */
export function DecisionBar({ onPass, onSave, onUndo, saved, canUndo, disabled, className }: {
  onPass: () => void;
  onSave: () => void;
  onUndo: () => void;
  saved: boolean;
  canUndo: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Decide on this listing" data-slot="decision-bar" className={cn("flex shrink-0 items-center justify-center gap-0.5", className)}>
      <button type="button" onClick={onPass} disabled={disabled} aria-label="Pass" aria-keyshortcuts="ArrowLeft" className={barButton}>
        <X className="size-6" strokeWidth={1.8} aria-hidden="true" />
        <span aria-hidden="true">Pass</span>
      </button>
      <button type="button" onClick={onUndo} disabled={disabled || !canUndo} aria-label="Undo" aria-keyshortcuts="z" className={cn(barButton, "text-muted-foreground")}>
        <Undo2 className="size-6" strokeWidth={1.8} aria-hidden="true" />
        <span aria-hidden="true">Undo</span>
      </button>
      <button type="button" onClick={onSave} disabled={disabled} aria-label="Save" aria-pressed={saved} aria-keyshortcuts="ArrowRight" className={barButton}>
        <Heart className={cn("size-6", saved && "fill-current text-selection")} strokeWidth={1.8} aria-hidden="true" />
        <span aria-hidden="true">{saved ? "Saved" : "Save"}</span>
      </button>
    </div>
  );
}

const railButton = "pointer-events-auto flex w-14 flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-semibold text-media-foreground [filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.55))] transition-transform duration-[var(--motion-fast)] active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 motion-reduce:transform-none motion-reduce:transition-none";

/**
 * ♡ / ✕ / ↶ as a column of plain icons on the photo's right edge, in the manner of
 * short-video apps: no circles, a small label under each (requirement 10.1).
 */
export function FeedSideRail({ onPass, onSave, onUndo, saved, canUndo, disabled, extra, className }: {
  onPass: () => void;
  onSave: () => void;
  onUndo: () => void;
  saved: boolean;
  canUndo: boolean;
  disabled?: boolean;
  /** One more control at the foot of the rail, such as a home's ⋯ menu. */
  extra?: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Decide on this listing" data-slot="feed-side-rail" className={cn("flex flex-col items-center gap-3", className)}>
      <button type="button" onClick={onSave} disabled={disabled} aria-label="Save" aria-pressed={saved} aria-keyshortcuts="ArrowRight" className={railButton}>
        <Heart className={cn("size-8", saved && "fill-current text-selection")} strokeWidth={1.8} aria-hidden="true" />
        <span aria-hidden="true">{saved ? "Saved" : "Save"}</span>
      </button>
      <button type="button" onClick={onPass} disabled={disabled} aria-label="Pass" aria-keyshortcuts="ArrowLeft" className={railButton}>
        <X className="size-8" strokeWidth={1.8} aria-hidden="true" />
        <span aria-hidden="true">Pass</span>
      </button>
      <button type="button" onClick={onUndo} disabled={disabled || !canUndo} aria-label="Undo" aria-keyshortcuts="z" className={railButton}>
        <Undo2 className="size-7" strokeWidth={1.8} aria-hidden="true" />
        <span aria-hidden="true">Undo</span>
      </button>
      {extra}
    </div>
  );
}
