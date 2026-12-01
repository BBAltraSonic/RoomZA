import "server-only";

import { parseSwipeFeedMode, type SwipeFeedMode } from "./feature-flag";

/** `SWIPE_FEED` is not NEXT_PUBLIC, so only the server can read it. */
export function readSwipeFeedMode(env: Record<string, string | undefined> = process.env): SwipeFeedMode {
  return parseSwipeFeedMode(env.SWIPE_FEED);
}

/** `SWIPE_FEED_SPECIALS`: the same modes, so Specials get their own preview step. */
export function readSpecialsFeedMode(env: Record<string, string | undefined> = process.env): SwipeFeedMode {
  return parseSwipeFeedMode(env.SWIPE_FEED_SPECIALS);
}

/** `SWIPE_FEED_MAP`: the map beside the feed (pin numbers, key, the feed restarting when the map moves). */
export function readFeedMapMode(env: Record<string, string | undefined> = process.env): SwipeFeedMode {
  return parseSwipeFeedMode(env.SWIPE_FEED_MAP);
}
