// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";

import { DiscoveryPageFallback } from "./discovery-page-fallback";

afterEach(cleanup);

describe("DiscoveryPageFallback", () => {
  it("should_load_into_a_feed_card_and_no_list_when_the_feed_is_on", () => {
    render(<DiscoveryPageFallback feed />);
    expect(screen.getByRole("status", { name: "Loading listings" })).toHaveAttribute("data-slot", "feed-card-skeleton");
    expect(screen.queryByText("Loading homes in this area")).not.toBeInTheDocument();
  });

  it("should_keep_the_list_and_map_frame_when_the_feed_is_off", () => {
    render(<DiscoveryPageFallback />);
    expect(screen.getByText("Loading homes in this area")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="feed-card-skeleton"]')).toBeNull();
  });
});
