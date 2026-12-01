"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * The dock's Search circle belongs to the layout, while each discovery header owns its own
 * search field. A header with a search field registers here; the dock opens it. On phones the
 * swipe feed hides the field until it is asked for, so opening it is what makes it appear.
 */
type DockSearchState = { available: boolean; open: boolean };

let state: DockSearchState = { available: false, open: false };
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(next: Partial<DockSearchState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

const serverState: DockSearchState = { available: false, open: false };

export function useDockSearch(): DockSearchState {
  return useSyncExternalStore(subscribe, () => state, () => serverState);
}

export function openDockSearch() {
  publish({ open: true });
}

export function closeDockSearch() {
  if (state.open) publish({ open: false });
}

/**
 * Registers the page's search field with the dock while it is mounted, and opens it when the
 * person arrived from another page's Search circle.
 */
export function useRegisterDockSearch(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    publish({ available: true, open: takeSearchArrivalRequest() });
    return () => publish({ available: false, open: false });
  }, [enabled]);
}

/** Pages without a search field send people to Explore, which opens its search on arrival. */
const PENDING_KEY = "pinpoint:open-search";

export function requestSearchOnArrival() {
  try { sessionStorage.setItem(PENDING_KEY, "1"); } catch { /* Storage can be unavailable; Explore still loads. */ }
}

function takeSearchArrivalRequest(): boolean {
  try {
    if (sessionStorage.getItem(PENDING_KEY) !== "1") return false;
    sessionStorage.removeItem(PENDING_KEY);
    return true;
  } catch {
    return false;
  }
}
