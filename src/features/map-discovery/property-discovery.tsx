import type { SwipeFeedMode } from "@/features/swipe-feed/feature-flag";

import { DiscoveryPage } from "./discovery-page";
export function PropertyDiscovery({ mapApiKey, swipeFeedMode, feedMapMode }: { mapApiKey?: string; swipeFeedMode?: SwipeFeedMode; feedMapMode?: SwipeFeedMode }) {
  return <DiscoveryPage mapApiKey={mapApiKey} swipeFeedMode={swipeFeedMode} feedMapMode={feedMapMode} />;
}
