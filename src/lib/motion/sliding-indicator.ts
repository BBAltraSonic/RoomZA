"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

import { MOTION_EASING } from "./tokens";

/** Long enough to read as one object moving, short enough to never hold up a tap. */
export const INDICATOR_DURATION_MS = 320;
const EASE = `cubic-bezier(${MOTION_EASING.easeOut.join(",")})`;

const prefersReducedMotion = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

type Box = { left: number; top: number; width: number; height: number };
const boxOf = (element: HTMLElement): Box =>
  ({ left: element.offsetLeft, top: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight });

/**
 * One highlight behind a row of tabs that slides and resizes to the selected tab,
 * instead of the selection blinking off one tab and onto another. The container
 * must be positioned (`relative`); the indicator is its absolutely positioned child.
 *
 * With `flip`, the tabs themselves glide to their new places when the selection
 * changes their widths (a selected tab that shows its name, say), so nothing jumps.
 * Tabs opt in with `data-flip-key`; a `data-flip-label` inside fades in.
 *
 * The selected tab should keep its own background until the indicator carries
 * `data-ready="true"` (put the indicator first and style the tabs as its peers),
 * so the first paint before hydration still shows the selection.
 *
 * `selectionKey` is whatever identifies the selection (usually the pathname): the
 * indicator moves when it changes and is simply re-placed on resize.
 */
export function useSlidingIndicator<C extends HTMLElement, I extends HTMLElement>(
  container: RefObject<C | null>,
  selectionKey: string,
  { selector = '[aria-current="page"]', flip = false }: { selector?: string; flip?: boolean } = {},
) {
  const indicator = useRef<I>(null);
  const placed = useRef<Box | null>(null);
  const previousBoxes = useRef(new Map<string, Box>());

  useLayoutEffect(() => {
    const host = container.current;
    const mark = indicator.current;
    if (!host || !mark) return;
    const reduced = prefersReducedMotion();

    const place = (animate: boolean) => {
      const active = host.querySelector<HTMLElement>(selector);
      if (!active) {
        mark.style.opacity = "0";
        placed.current = null;
        delete mark.dataset.ready;
        return;
      }
      const box = boxOf(active);
      const last = placed.current;
      // Observers also report on their first look: nothing moved, so leave a running slide alone.
      if (!animate && last && last.left === box.left && last.top === box.top && last.width === box.width && last.height === box.height) return;
      // The first placement (and any after the highlight was hidden) appears in place.
      const slide = animate && last !== null && !reduced;
      mark.style.transition = slide
        ? `transform ${INDICATOR_DURATION_MS}ms ${EASE}, width ${INDICATOR_DURATION_MS}ms ${EASE}, height ${INDICATOR_DURATION_MS}ms ${EASE}, opacity 150ms ${EASE}`
        : `opacity 150ms ${EASE}`;
      mark.style.transform = `translate3d(${box.left}px, ${box.top}px, 0)`;
      mark.style.width = `${box.width}px`;
      mark.style.height = `${box.height}px`;
      mark.style.opacity = "1";
      placed.current = box;
      // Until now the selected tab drew its own background (server HTML, before hydration).
      mark.dataset.ready = "true";
    };

    const animations: Animation[] = [];
    if (flip) {
      const tabs = host.querySelectorAll<HTMLElement>("[data-flip-key]");
      const next = new Map<string, Box>();
      tabs.forEach((tab) => {
        const key = tab.dataset.flipKey!;
        const box = boxOf(tab);
        next.set(key, box);
        const before = previousBoxes.current.get(key);
        if (reduced || !before || !tab.animate) return;
        const dx = before.left - box.left;
        try {
          if (Math.abs(dx) > 0.5) {
            animations.push(tab.animate([{ transform: `translate3d(${dx}px, 0, 0)` }, { transform: "none" }],
              { duration: INDICATOR_DURATION_MS, easing: EASE }));
          }
          const label = tab.querySelector<HTMLElement>('[data-flip-label][data-visible="true"]');
          if (label && before.width < box.width - 0.5) {
            animations.push(label.animate([{ opacity: 0, transform: "translate3d(-4px, 0, 0)" }, { opacity: 1, transform: "none" }],
              { duration: INDICATOR_DURATION_MS, easing: EASE, delay: 60, fill: "backwards" }));
          }
        } catch {
          // Decoration only: a failed animation leaves the tabs where they belong.
        }
      });
      previousBoxes.current = next;
    }

    place(true);

    // Fonts, a rotated phone or a badge appearing change the tab's size: follow without sliding.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => place(false));
    observer?.observe(host);
    const active = host.querySelector<HTMLElement>(selector);
    if (active) observer?.observe(active);
    return () => {
      observer?.disconnect();
      // A newer selection takes over from wherever the glide had reached.
      for (const animation of animations) animation.cancel();
    };
  }, [container, selectionKey, selector, flip]);

  return indicator;
}
