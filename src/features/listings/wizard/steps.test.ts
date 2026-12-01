import { describe, expect, it } from "vitest";

import { listingSchema } from "../schema";
import { draftStepIds, errorsForStep, firstStepWithErrors, listingSteps, neighbourStep, stepForField, stepForHash } from "./steps";

describe("listing steps", () => {
  it("should_give_every_form_field_exactly_one_screen", () => {
    const fields = listingSteps.flatMap((step) => step.fields as readonly string[]);
    expect(new Set(fields).size).toBe(fields.length);
    // Every field the server validates must be reachable from a screen that can fix it.
    for (const field of Object.keys((listingSchema as unknown as { _def: { schema: { shape: object } } })._def.schema.shape)) {
      expect(stepForField(field), field).not.toBeNull();
    }
  });

  it("should_open_older_section_links_on_the_matching_screen", () => {
    expect(stepForHash("#gallery")).toBe("photos");
    expect(stepForHash("#details")).toBe("rooms");
    expect(stepForHash("#move_in_costs")).toBe("utilities");
    expect(stepForHash("#costs")).toBe("utilities");
    expect(stepForHash("#amenities")).toBe("utilities");
    expect(stepForHash("#instant-connect")).toBe("contact");
    expect(stepForHash("#location")).toBe("location");
    expect(stepForHash("#bedrooms")).toBe("rooms");
    expect(stepForHash("#lease")).toBe("utilities");
    expect(stepForHash("")).toBeNull();
    expect(stepForHash("#nothing-here")).toBeNull();
  });

  it("should_find_the_first_screen_with_something_to_fix", () => {
    const errors = { bedrooms: ["Enter the number of bedrooms"], title: ["Add a listing headline"], gallery: undefined };
    expect(firstStepWithErrors(listingSteps.map((step) => step.id), errors)).toBe("pricing");
    expect(errorsForStep("rooms", errors)).toEqual({ bedrooms: ["Enter the number of bedrooms"] });
    expect(firstStepWithErrors(draftStepIds, { bedrooms: ["x"] })).toBeNull();
  });

  it("should_stay_put_at_either_end", () => {
    expect(neighbourStep(draftStepIds, "type", -1)).toBe("type");
    expect(neighbourStep(draftStepIds, "location", 1)).toBe("location");
    expect(neighbourStep(draftStepIds, "kind", 1)).toBe("pricing");
  });
});
