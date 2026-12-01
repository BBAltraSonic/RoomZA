/**
 * The listing journey, one question per screen. Creating a draft covers the Basics phase;
 * the editor carries on through Details, Photos and Publish. Every step names the form
 * fields it owns so validation errors can send people to the screen that fixes them.
 */
export const listingPhases = [
  { id: "basics", label: "Basics" },
  { id: "details", label: "Details" },
  { id: "photos", label: "Photos" },
  { id: "publish", label: "Publish" },
] as const;

export type ListingPhaseId = (typeof listingPhases)[number]["id"];

export type ListingStep = {
  id: string;
  phase: ListingPhaseId;
  label: string;
  fields: readonly string[];
};

export const listingSteps = [
  { id: "type", phase: "basics", label: "Listing type", fields: ["listing_type"] },
  { id: "kind", phase: "basics", label: "Property type", fields: ["property_type"] },
  { id: "pricing", phase: "basics", label: "Headline and price", fields: ["title", "description", "price", "sale_price"] },
  { id: "location", phase: "basics", label: "Location", fields: ["address", "latitude", "longitude"] },
  { id: "rooms", phase: "details", label: "Rooms and parking", fields: ["bedrooms", "bathrooms", "parking_type", "parking_count"] },
  { id: "utilities", phase: "details", label: "Utilities", fields: ["electricity_type", "water_availability"] },
  { id: "lease", phase: "details", label: "Lease and availability", fields: ["lease_duration", "availability_date"] },
  {
    id: "costs",
    phase: "details",
    label: "Costs",
    fields: [
      "deposit_amount", "admin_fee",
      "electricity_included", "electricity_estimate",
      "water_included", "water_estimate",
      "wifi_available", "wifi_included", "wifi_estimate",
      "parking_included", "parking_estimate",
      "security_fee_estimate",
    ],
  },
  { id: "amenities", phase: "details", label: "Amenities", fields: ["metadata"] },
  { id: "photos", phase: "photos", label: "Photos", fields: ["gallery"] },
  { id: "contact", phase: "publish", label: "Guest enquiries", fields: ["guest_contact"] },
  { id: "review", phase: "publish", label: "Review", fields: [] },
] as const satisfies readonly ListingStep[];

export type ListingStepId = (typeof listingSteps)[number]["id"];

/** The screens a new listing goes through before its private draft exists. */
export const draftStepIds = ["type", "kind", "pricing", "location"] as const satisfies readonly ListingStepId[];

/** Section anchors the long form used, so older links still land on the right screen. */
const legacyAnchors: Record<string, ListingStepId> = {
  essentials: "type",
  details: "rooms",
  move_in_costs: "costs",
  gallery: "photos",
  guest_contact: "contact",
  "instant-connect": "contact",
  publish: "review",
};

export function stepIndex(id: ListingStepId) {
  return listingSteps.findIndex((step) => step.id === id);
}

export function getStep(id: ListingStepId): ListingStep {
  return listingSteps.find((step) => step.id === id) ?? listingSteps[0];
}

/** The screen `offset` places away within `ids`, staying on `id` at either end. */
export function neighbourStep<Id extends ListingStepId>(ids: readonly Id[], id: Id, offset: 1 | -1): Id {
  return ids[ids.indexOf(id) + offset] ?? id;
}

export function stepForField(field: string): ListingStepId | null {
  return listingSteps.find((step) => (step.fields as readonly string[]).includes(field))?.id ?? null;
}

/** Reads `#rooms`, `#gallery` or `#bedrooms` style anchors. */
export function stepForHash(hash: string): ListingStepId | null {
  const key = decodeURIComponent(hash.replace(/^#/, "")).trim();
  if (!key) return null;
  const legacy = legacyAnchors[key];
  if (legacy) return legacy;
  const direct = listingSteps.find((step) => step.id === key);
  return direct?.id ?? stepForField(key);
}

/** The field errors that belong to one screen. */
export function errorsForStep(id: ListingStepId, fieldErrors: Record<string, string[] | undefined>) {
  const fields = getStep(id).fields;
  return Object.fromEntries(
    Object.entries(fieldErrors).filter(
      (entry): entry is [string, string[]] => (fields as readonly string[]).includes(entry[0]) && Boolean(entry[1]?.length),
    ),
  );
}

/** The earliest screen among `ids` with something to fix, or null when every screen is complete. */
export function firstStepWithErrors<Id extends ListingStepId>(ids: readonly Id[], fieldErrors: Record<string, string[] | undefined>): Id | null {
  return ids.find((id) => Object.keys(errorsForStep(id, fieldErrors)).length > 0) ?? null;
}
