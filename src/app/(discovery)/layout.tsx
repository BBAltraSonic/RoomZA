import { Suspense, type ReactNode } from "react";

import { DiscoveryWorkspace } from "@/features/discovery/discovery-workspace";
import { DiscoveryPageFallback } from "@/features/map-discovery/discovery-page-fallback";
import { readFeedMapMode, readSpecialsFeedMode, readSwipeFeedMode } from "@/features/swipe-feed/feature-flag.server";

/** Lives above `/` and `/offers`, so moving between them keeps the map. */
export default function DiscoveryLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DiscoveryPageFallback feed={readSwipeFeedMode() === "on"} mobileMap={readSwipeFeedMode() === "on" && readFeedMapMode() === "on"} />}>
      <DiscoveryWorkspace mapApiKey={process.env.NEXT_PUBLIC_MAPTILER_API_KEY} swipeFeedMode={readSwipeFeedMode()} specialsFeedMode={readSpecialsFeedMode()} feedMapMode={readFeedMapMode()}>{children}</DiscoveryWorkspace>
    </Suspense>
  );
}
