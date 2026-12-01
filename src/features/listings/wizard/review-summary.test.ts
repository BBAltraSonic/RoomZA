import { describe, expect, it } from "vitest";

import { buildReview } from "./review-summary";

const complete = {
  listing_type: "rent",
  property_type: "apartment",
  title: "Sunny 2 bedroom flat",
  price: "12000",
  address: "12 Main Road, Rosebank",
  bedrooms: "2",
  bathrooms: "1.5",
  parking_type: "covered",
  parking_count: "1",
  electricity_type: "prepaid",
  water_availability: "municipal",
  lease_duration: "12_months",
  availability_date: "2027-01-01",
  deposit_amount: "12000",
  water_included: "true",
  metadata: JSON.stringify({ amenities: { essentials: ["wifi", "furnished"], security: ["cctv"] } }),
};

describe("buildReview", () => {
  it("should_summarise_each_screen_in_one_line", () => {
    const review = Object.fromEntries(buildReview(complete, {}, { imageCount: 4, hasContact: true }).map((item) => [item.step, item]));
    expect(review.kind?.summary).toBe("Apartment");
    expect(review.pricing?.summary).toMatch(/^Sunny 2 bedroom flat · R\s?12\s?000 a month$/);
    expect(review.rooms?.summary).toBe("2 bedrooms · 1.5 bathrooms · 1 covered bay");
    expect(review.utilities?.summary).toBe("Prepaid electricity · Municipal water");
    expect(review.lease?.summary).toBe("12 months · Available 1 Jan 2027");
    expect(review.costs?.summary).toMatch(/^Deposit R\s?12\s?000 · Water included$/);
    expect(review.amenities?.summary).toBe("3 amenities selected");
    expect(Object.values(review).some((item) => item.issue)).toBe(false);
  });

  it("should_flag_what_stops_publishing", () => {
    const review = buildReview({ ...complete, bedrooms: "" }, { bedrooms: ["Enter the number of bedrooms"] }, { imageCount: 1, hasContact: false });
    const byStep = Object.fromEntries(review.map((item) => [item.step, item]));
    expect(byStep.rooms?.issue).toBe("Enter the number of bedrooms");
    expect(byStep.photos?.issue).toBe("Add at least 3 photos. You have 1.");
    expect(byStep.contact?.issue).toBeUndefined();
    expect(byStep.contact?.note).toMatch(/so guests can enquire/);
  });

  it("should_say_no_parking_plainly", () => {
    const review = buildReview({ ...complete, parking_type: "none", parking_count: "0" }, {}, { imageCount: 3, hasContact: true });
    expect(review.find((item) => item.step === "rooms")?.summary).toBe("2 bedrooms · 1.5 bathrooms · No parking");
  });
});
