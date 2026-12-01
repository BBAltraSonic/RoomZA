import { describe, expect, it } from "vitest";

import { propertyFilterLabels } from "./filter-labels";

describe("propertyFilterLabels", () => {
  it("names each filter that is on, quick filter first", () => {
    // Rand amounts use the locale's own spaces, so compare with plain ones.
    const labels = propertyFilterLabels({ price: { max: 8000 }, beds: 2, baths: 1, availableNow: true }, "Furnished").map(label => label.replace(/\s/g, " "));
    expect(labels).toEqual(["Furnished", "Under R 8 000", "2+ beds", "1+ bath", "Available now"]);
  });

  it("is empty when nothing narrows the results", () => {
    expect(propertyFilterLabels({})).toEqual([]);
  });

  it("describes a price range and several property types", () => {
    const [range, types] = propertyFilterLabels({ price: { min: 5000, max: 9000 }, propertyTypes: ["house", "flat"] });
    expect(range).toMatch(/^R 5.000–R 9.000$/);
    expect(types).toBe("2 property types");
  });
});
