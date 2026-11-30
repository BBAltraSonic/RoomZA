"use client";

import { Heart, Undo2, X } from "lucide-react";

import type React from "react";

import { cn } from "@/lib/utils";

const round = "flex shrink-0 items-center justify-center rounded-full border shadow-[var(--elevation-2)] transition-[transform,background-color,color] duration-[var(--motion-fast)] active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 motion-reduce:transform-none motion-reduce:transition-none";

/** ✕ / Undo / ♡. Every swipe has a button here (requirement 10.1). */
export function DecisionBar({ onPass, onSave, onUndo, saved, canUndo, disabled, compact = false, className }: {
  onPass: () => void;
  onSave: () => void;
  onUndo: () => void;
  saved: boolean;
  canUndo: boolean;
  disabled?: boolean;
  /** Smaller, for the one-line row between a card's two actions. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Decide on this listing" className={cn("flex items-center justify-center", compact ? "shrink-0 gap-1.5" : "gap-5", className)}>
      <button type="button" onClick={onPass} disabled={disabled} aria-label="Pass" aria-keyshortcuts="ArrowLeft"
        className={cn(round, compact ? "size-12" : "size-14", "border-border/60 bg-panel text-ink hover:bg-warm-surface")}>
        <X className={compact ? "size-5" : "size-6"} aria-hidden="true" />
      </button>
      <button type="button" onClick={onUndo} disabled={disabled || !canUndo} aria-label="Undo" aria-keyshortcuts="z"
        className={cn(round, compact ? "size-10" : "size-11", "border-border/60 bg-panel/90 text-muted-foreground hover:text-ink")}>
        <Undo2 className="size-4" aria-hidden="true" />
      </button>
      <button type="button" onClick={onSave} disabled={disabled} aria-label="Save" aria-pressed={saved} aria-keyshortcuts="ArrowRight"
        className={cn(round, compact ? "size-12" : "size-14", saved ? "border-transparent bg-selection text-selection-foreground" : "border-border/60 bg-panel text-ink hover:bg-warm-surface")}>
        <Heart className={cn(compact ? "size-5" : "size-6", saved && "fill-current")} aria-hidden="true" />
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
