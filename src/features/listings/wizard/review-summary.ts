import {
  electricityTypeLabels,
  leaseDurationLabels,
  listingTypeLabels,
  MIN_LISTING_IMAGES,
  parkingTypeLabels,
  propertyTypeLabels,
  waterTypeLabels,
} from "../schema";
import { errorsForStep, listingSteps, type ListingStepId } from "./steps";

export type ReviewItem = {
  step: ListingStepId;
  label: string;
  summary: string;
  /** Something that stops the listing going live. */
  issue?: string;
  /** Worth a look but does not block publishing. */
  note?: string;
};

type Values = Record<string, unknown>;

const rand = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : value === null || value === undefined ? "" : String(value);
}

function label<Key extends string>(labels: Record<Key, string>, value: unknown) {
  return labels[text(value) as Key] ?? "";
}

function money(value: unknown) {
  const amount = Number(text(value));
  return text(value) !== "" && Number.isFinite(amount) ? rand.format(amount) : "";
}

function count(value: unknown, one: string, many: string) {
  const raw = text(value);
  if (raw === "") return "";
  return `${raw} ${Number(raw) === 1 ? one : many}`;
}

function amenityCount(metadata: unknown) {
  try {
    const parsed = JSON.parse(text(metadata) || "{}") as { amenities?: Record<string, unknown> };
    return Object.values(parsed.amenities ?? {}).reduce<number>((total, items) => total + (Array.isArray(items) ? items.length : 0), 0);
  } catch {
    return 0;
  }
}

function parkingSummary(type: unknown, bays: unknown) {
  if (type === "none") return "No parking";
  const kind = label(parkingTypeLabels, type).toLowerCase();
  const raw = text(bays);
  if (raw === "") return kind ? `${kind.charAt(0).toUpperCase()}${kind.slice(1)} parking` : "";
  return [raw, kind, Number(raw) === 1 ? "bay" : "bays"].filter(Boolean).join(" ");
}

function joined(parts: string[], empty: string) {
  const present = parts.filter(Boolean);
  return present.length ? present.join(" · ") : empty;
}

/** One line per screen, so people can check everything before it goes live. */
export function buildReview(
  values: Values,
  errors: Record<string, string[] | undefined>,
  { imageCount, hasContact }: { imageCount: number; hasContact: boolean },
): ReviewItem[] {
  const sale = values.listing_type === "sale";
  const included = (["electricity", "water", "wifi", "parking"] as const)
    .filter((cost) => values[`${cost}_included`] === "true")
    .map((cost) => (cost === "wifi" ? "WiFi" : cost.charAt(0).toUpperCase() + cost.slice(1)));
  const date = text(values.availability_date);
  const amenities = amenityCount(values.metadata);

  const summaries: Record<Exclude<ListingStepId, "review">, string> = {
    type: label(listingTypeLabels, values.listing_type) || "Not chosen",
    kind: label(propertyTypeLabels, values.property_type) || "Not chosen",
    pricing: joined(
      [text(values.title), sale ? money(values.sale_price) : money(values.price) && `${money(values.price)} a month`],
      "No headline or price yet",
    ),
    location: text(values.address) || "No address yet",
    rooms: joined(
      [
        count(values.bedrooms, "bedroom", "bedrooms"),
        count(values.bathrooms, "bathroom", "bathrooms"),
        parkingSummary(values.parking_type, values.parking_count),
      ],
      "Not answered yet",
    ),
    utilities: joined(
      [
        label(electricityTypeLabels, values.electricity_type) && `${label(electricityTypeLabels, values.electricity_type)} electricity`,
        label(waterTypeLabels, values.water_availability) && `${label(waterTypeLabels, values.water_availability)} water`,
      ],
      "Not answered yet",
    ),
    lease: joined(
      [
        label(leaseDurationLabels, values.lease_duration),
        date && `Available ${day.format(new Date(`${date}T00:00:00Z`))}`,
      ],
      "Not answered yet",
    ),
    costs: joined(
      [
        !sale && money(values.deposit_amount) ? `Deposit ${money(values.deposit_amount)}` : "",
        included.length ? `${included.join(", ")} included` : "",
      ],
      "Optional, nothing added",
    ),
    amenities: amenities ? `${amenities} ${amenities === 1 ? "amenity" : "amenities"} selected` : "Optional, none selected",
    photos: `${imageCount} ${imageCount === 1 ? "photo" : "photos"}`,
    contact: hasContact ? "Public contact added" : "No public contact yet",
  };

  return listingSteps
    .filter((step) => step.id !== "review")
    .map((step) => {
      const id = step.id as Exclude<ListingStepId, "review">;
      const issue = Object.values(errorsForStep(id, errors))[0]?.[0];
      return {
        step: id,
        label: step.label,
        summary: summaries[id],
        issue: id === "photos" && imageCount < MIN_LISTING_IMAGES
          ? `Add at least ${MIN_LISTING_IMAGES} photos. You have ${imageCount}.`
          : issue,
        note: id === "contact" && !hasContact ? "Add a phone number, WhatsApp number or email so guests can enquire." : undefined,
      };
    });
}
