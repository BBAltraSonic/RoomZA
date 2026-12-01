import {
  Ban,
  BedDouble,
  Building,
  Building2,
  Car,
  CreditCard,
  Droplet,
  Droplets,
  House,
  KeyRound,
  Landmark,
  PlugZap,
  Sofa,
  Sun,
  Tag,
  Trees,
  Umbrella,
  Warehouse,
  ZapOff,
} from "lucide-react";

import {
  electricityTypeLabels,
  leaseDurationLabels,
  parkingTypeLabels,
  propertyTypeLabels,
  waterTypeLabels,
  type electricityTypes,
  type leaseDurations,
  type listingTypes,
  type parkingTypes,
  type propertyTypes,
  type waterTypes,
} from "../schema";
import type { ChoiceOption } from "./controls";

export const listingTypeOptions: readonly ChoiceOption<(typeof listingTypes)[number]>[] = [
  { value: "rent", label: "For rent", description: "Find a tenant who pays monthly rent.", icon: KeyRound },
  { value: "sale", label: "For sale", description: "Find a buyer for the property.", icon: Tag },
];

export const propertyTypeOptions: readonly ChoiceOption<(typeof propertyTypes)[number]>[] = [
  { value: "apartment", label: propertyTypeLabels.apartment, icon: Building2 },
  { value: "house", label: propertyTypeLabels.house, icon: House },
  { value: "townhouse", label: propertyTypeLabels.townhouse, icon: Building },
  { value: "cottage", label: propertyTypeLabels.cottage, icon: Trees },
  { value: "studio", label: propertyTypeLabels.studio, icon: Sofa },
  { value: "room", label: propertyTypeLabels.room, icon: BedDouble },
];

export const parkingTypeOptions: readonly ChoiceOption<(typeof parkingTypes)[number]>[] = [
  { value: "none", label: parkingTypeLabels.none, icon: Ban },
  { value: "uncovered", label: parkingTypeLabels.uncovered, icon: Car },
  { value: "covered", label: parkingTypeLabels.covered, icon: Umbrella },
  { value: "garage", label: parkingTypeLabels.garage, icon: Warehouse },
];

export const electricityTypeOptions: readonly ChoiceOption<(typeof electricityTypes)[number]>[] = [
  { value: "prepaid", label: electricityTypeLabels.prepaid, icon: CreditCard },
  { value: "conventional", label: electricityTypeLabels.conventional, icon: PlugZap },
  { value: "solar", label: electricityTypeLabels.solar, icon: Sun },
  { value: "none", label: electricityTypeLabels.none, icon: ZapOff },
];

export const waterTypeOptions: readonly ChoiceOption<(typeof waterTypes)[number]>[] = [
  { value: "municipal", label: waterTypeLabels.municipal, icon: Landmark },
  { value: "borehole", label: waterTypeLabels.borehole, icon: Droplet },
  { value: "both", label: waterTypeLabels.both, icon: Droplets },
  { value: "none", label: waterTypeLabels.none, icon: Ban },
];

export const leaseDurationOptions: readonly ChoiceOption<(typeof leaseDurations)[number]>[] = [
  { value: "month_to_month", label: leaseDurationLabels.month_to_month, description: "Flexible, either side can give notice." },
  { value: "6_months", label: leaseDurationLabels["6_months"], description: "A short fixed term." },
  { value: "12_months", label: leaseDurationLabels["12_months"], description: "The usual fixed term." },
  { value: "24_months", label: leaseDurationLabels["24_months"], description: "A long fixed term." },
];

export const includedOptions = [
  { value: "true", label: "Included" },
  { value: "false", label: "Extra" },
  { value: "", label: "Not sure" },
] as const;

export const availableOptions = [
  { value: "true", label: "Yes" },
  { value: "false", label: "No" },
  { value: "", label: "Not sure" },
] as const;

export function booleanChoiceValue(value: boolean | null | undefined) {
  return value === true ? "true" : value === false ? "false" : "";
}
