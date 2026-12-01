import { formatPrice } from "@/lib/utils";

import type { FilterState } from "../filter-bar";

/**
 * The filters that are on, each in a few plain words ("Under R 8 000", "2+ beds"), so an
 * empty result can say what is narrowing it. The quick filter's own label comes first.
 */
export function propertyFilterLabels(filters: FilterState, quickLabel?: string | null): string[] {
  const labels: string[] = [];
  if (quickLabel) labels.push(quickLabel);
  const { min, max } = filters.price ?? {};
  if (min && max) labels.push(`${formatPrice(min)}–${formatPrice(max)}`);
  else if (max) labels.push(`Under ${formatPrice(max)}`);
  else if (min) labels.push(`From ${formatPrice(min)}`);
  if (filters.beds !== undefined) labels.push(`${filters.beds}+ ${filters.beds === 1 ? "bed" : "beds"}`);
  if (filters.baths !== undefined) labels.push(`${filters.baths}+ ${filters.baths === 1 ? "bath" : "baths"}`);
  if (filters.propertyTypes?.length) labels.push(filters.propertyTypes.length === 1 ? capitalise(filters.propertyTypes[0]!) : `${filters.propertyTypes.length} property types`);
  if (filters.availableNow) labels.push("Available now");
  if (filters.liveTours) labels.push("Live tours");
  if (filters.instantViewings) labels.push("Instant viewings");
  if (filters.repliesUnder5) labels.push("Fast replies");
  return labels;
}

function capitalise(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/[-_]/g, " ");
}
