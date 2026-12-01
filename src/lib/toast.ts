"use client";

import type { toast as SonnerToast } from "sonner";

/**
 * `toast` for code on a page's first load. Sonner (and its Toaster) load just after
 * the page, so they stay out of the first-load JavaScript; a toast raised before
 * then waits and shows once the Toaster is up. Code that already loads later can
 * import `toast` from "sonner" directly: it is the same store.
 */
type Sonner = typeof import("sonner");
type Show = (...args: Parameters<typeof SonnerToast>) => void;
type Variant = "success" | "error" | "info" | "warning" | "message";

let markReady: (sonner: Sonner) => void = () => {};
const ready = new Promise<Sonner>((resolve) => { markReady = resolve; });

/** Called by the Toaster once it has mounted, so queued toasts are not lost. */
export function toasterMounted(sonner: Sonner) {
  markReady(sonner);
}

function variant(name: Variant): Show {
  return (...args) => { void ready.then(({ toast }) => toast[name](...args)); };
}

export const toast: Show & Record<Variant, Show> = Object.assign(
  ((...args) => { void ready.then(({ toast: show }) => show(...args)); }) as Show,
  { success: variant("success"), error: variant("error"), info: variant("info"), warning: variant("warning"), message: variant("message") },
);
