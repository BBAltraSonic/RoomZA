import { describe, expect, it } from "vitest";

import { listingDraftSchema, listingSchema } from "../schema";
import { listingFieldErrors } from "./validation";

describe("listingFieldErrors", () => {
  it("should_ask_for_the_rent_even_while_later_screens_are_empty", () => {
    const errors = listingFieldErrors(listingDraftSchema, { listing_type: "rent", title: "Garden flat", property_type: "house", price: "" });
    expect(errors.price).toEqual(["Enter the monthly rent"]);
    expect(errors.address).toEqual(["Search for the address and place the pin on the map"]);
    expect(errors.latitude).toBeUndefined();
  });

  it("should_report_a_missing_sale_price_on_the_visible_field_only", () => {
    const errors = listingFieldErrors(listingSchema, { listing_type: "sale", sale_price: "", price: "" });
    expect(errors.sale_price).toEqual(["Enter the purchase price"]);
    expect(errors.price).toBeUndefined();
  });

  it("should_turn_technical_messages_into_instructions", () => {
    const errors = listingFieldErrors(listingSchema, { listing_type: "rent", price: "100", bedrooms: "" });
    expect(errors.bedrooms).toEqual(["Enter the number of bedrooms"]);
    expect(errors.parking_type).toEqual(["Select a parking type"]);
  });
});
