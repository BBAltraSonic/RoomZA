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

  it("should_load_phones_into_the_map_and_keep_the_feed_card_for_desktop_when_the_map_is_on", () => {
    render(<DiscoveryPageFallback feed phoneMap />);
    const map = document.querySelector('[aria-label="Loading map"]')!.closest("section")!;
    const card = screen.getByRole("status", { name: "Loading listings" }).closest("aside")!;
    expect(map).not.toHaveClass("hidden");
    expect(card).toHaveClass("max-lg:hidden");
  });

  it("should_keep_the_map_off_phones_while_it_loads_when_the_map_is_off", () => {
    render(<DiscoveryPageFallback feed />);
    expect(document.querySelector('[aria-label="Loading map"]')!.closest("section")).toHaveClass("hidden", "lg:block");
  });

  it("should_keep_the_list_and_map_frame_when_the_feed_is_off", () => {
    render(<DiscoveryPageFallback />);
    expect(screen.getByText("Loading homes in this area")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="feed-card-skeleton"]')).toBeNull();
  });
});
