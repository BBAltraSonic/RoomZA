/**
 * `body[data-feed-immersive]` runs the phone feed edge to edge: the categories and
 * Filters float on the photo and the dock floats over its bottom (globals.css and
 * pinpoint-header.module.css).
 *
 * Two places hold it: the discovery shell, as soon as it knows the feed is the page
 * (so the first paint already has the feed's look, before the feed's own chunk has
 * loaded), and the feed's controls. Holds are counted, so one letting go (an
 * environment hidden behind another, a feed still loading) never drops it while
 * another still needs it.
 */
let holds = 0;

export function holdFeedImmersive() {
  holds += 1;
  document.body.dataset.feedImmersive = "true";
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
    if (holds === 0) delete document.body.dataset.feedImmersive;
  };
}
