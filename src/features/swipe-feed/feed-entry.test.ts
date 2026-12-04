import { describe, expect, it } from "vitest";

import { feedEntry, phoneFeedView } from "./feed-entry";

const params = (query = "") => new URLSearchParams(query);

describe("feedEntry", () => {
  it("should_stay_closed_when_the_flag_is_off", () => {
    expect(feedEntry({ enabled: false, searchParams: params("view=feed&listingId=a"), pathname: "/" })).toEqual({ open: false, target: "a" });
  });

  it("should_open_at_the_first_result_when_no_listing_is_named", () => {
    expect(feedEntry({ enabled: true, searchParams: params("view=feed"), pathname: "/" })).toEqual({ open: true, target: null });
  });

  it("should_open_at_the_listing_the_address_names", () => {
    expect(feedEntry({ enabled: true, searchParams: params("listingId=a"), pathname: "/" })).toEqual({ open: true, target: "a" });
  });

  it("should_open_a_listing_page_at_its_listing_even_when_it_is_gone", () => {
    expect(feedEntry({ enabled: true, searchParams: params(), pathname: "/listing/gone", routeListingId: "gone" })).toEqual({ open: true, target: "gone" });
  });

  it("should_open_the_feed_even_when_nothing_asks_for_it", () => {
    expect(feedEntry({ enabled: true, searchParams: params("mode=buy"), pathname: "/" })).toEqual({ open: true, target: null });
  });
});

describe("phoneFeedView", () => {
  it("should_open_on_the_map_when_nothing_asks_for_the_feed", () => {
    expect(phoneFeedView({ view: null, linked: false })).toBe("map");
  });

  it("should_open_a_link_to_one_listing_in_the_feed", () => {
    expect(phoneFeedView({ view: null, linked: true })).toBe("feed");
  });

  it("should_follow_the_view_the_address_names", () => {
    expect(phoneFeedView({ view: "feed", linked: false })).toBe("feed");
    expect(phoneFeedView({ view: "map", linked: true })).toBe("map");
  });

  it("should_treat_an_old_view_value_as_no_choice", () => {
    expect(phoneFeedView({ view: "list", linked: false })).toBe("map");
  });
});
