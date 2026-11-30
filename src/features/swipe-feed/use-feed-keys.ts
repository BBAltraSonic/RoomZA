"use client";

import { useEffect, type RefObject } from "react";

import type { FeedCardHandle } from "./feed-card";

/**
 * The feed's keys (requirement 10.2): ← passes, → saves, Z undoes, M returns to
 * the map, and Escape does too on phones. Ignored while typing or in a dialog.
 */
export function useFeedKeys({ cardRef, undo, onClose, surface }: {
  cardRef: RefObject<FeedCardHandle | null>;
  undo: () => void;
  onClose: () => void;
  surface: "desktop" | "mobile";
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (event.key === "ArrowLeft") cardRef.current?.decide("pass");
      else if (event.key === "ArrowRight") cardRef.current?.decide("save");
      else if (event.key === "z" || event.key === "Z") undo();
      else if (event.key === "m" || event.key === "M" || (event.key === "Escape" && surface === "mobile")) onClose();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cardRef, onClose, surface, undo]);
}

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}
