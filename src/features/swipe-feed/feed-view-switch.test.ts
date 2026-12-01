import { describe, expect, it } from "vitest";

import { isFeedViewMode, phoneFeedView } from "./feed-view-switch";

describe("phoneFeedView", () => {
  it("should_open_on_the_map_when_the_address_names_no_view", () => {
    expect(phoneFeedView(null)).toBe("map");
  });

  it("should_follow_the_switch_when_the_address_names_a_view", () => {
    expect(phoneFeedView("feed")).toBe("feed");
    expect(phoneFeedView("map")).toBe("map");
  });

  it("should_open_a_listing_page_in_the_feed_unless_the_map_is_asked_for", () => {
    expect(phoneFeedView(null, "feed")).toBe("feed");
    expect(phoneFeedView("map", "feed")).toBe("map");
  });

  it("should_ignore_old_view_values", () => {
    expect(phoneFeedView("list")).toBe("map");
    expect(isFeedViewMode("list")).toBe(false);
    expect(isFeedViewMode("feed")).toBe(true);
  });
});
