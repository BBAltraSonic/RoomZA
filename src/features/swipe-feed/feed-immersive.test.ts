// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";

import { holdFeedImmersive } from "./feed-immersive";

afterEach(() => { delete document.body.dataset.feedImmersive; });

it("keeps the immersive look until every hold lets go", () => {
  const shell = holdFeedImmersive();
  const controls = holdFeedImmersive();
  expect(document.body.dataset.feedImmersive).toBe("true");
  controls();
  // The shell still holds it, e.g. while the feed's chunk for another environment loads.
  expect(document.body.dataset.feedImmersive).toBe("true");
  shell();
  expect(document.body.dataset.feedImmersive).toBeUndefined();
});

it("counts a release only once", () => {
  const first = holdFeedImmersive();
  const second = holdFeedImmersive();
  first();
  first();
  expect(document.body.dataset.feedImmersive).toBe("true");
  second();
  expect(document.body.dataset.feedImmersive).toBeUndefined();
});
