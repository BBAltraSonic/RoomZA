import type { z } from "zod";

import { publishFieldMessage } from "../publish-validation";

export type FieldErrors = Record<string, string[]>;

const locationFields = ["address", "latitude", "longitude"];

/**
 * Runs a listing schema in the browser and returns errors in plain language, keyed by the
 * field people fix. Zod skips an object's refinements while any field is missing, so the
 * price is checked here directly; otherwise an unanswered later screen would hide it.
 */
export function listingFieldErrors(schema: z.ZodTypeAny, values: Record<string, unknown>): FieldErrors {
  const parsed = schema.safeParse(values);
  const raw = parsed.success ? {} : (parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>);
  const errors: FieldErrors = {};
  for (const [field, messages] of Object.entries(raw)) {
    const first = messages?.[0];
    if (first) errors[field] = [publishFieldMessage(field, first === "Required" ? "expected value" : first)];
  }

  const sale = values.listing_type === "sale";
  const priceField = sale ? "sale_price" : "price";
  const amount = Number(values[priceField]);
  if (values[priceField] === "" || values[priceField] === undefined || !Number.isFinite(amount) || amount <= 0) {
    errors[priceField] = [sale ? "Enter the purchase price" : "Enter the monthly rent"];
  }
  // A sale listing's rent field mirrors its price, so only the visible field reports.
  if (sale) delete errors.price;

  if (locationFields.some((field) => errors[field])) {
    for (const field of locationFields) delete errors[field];
    errors.address = ["Search for the address and place the pin on the map"];
  }
  return errors;
}

export function formValues(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form).entries()) as Record<string, unknown>;
}

/** Moves focus to the first control on the visible screen that has an error. */
export function focusFirstInvalid(container: HTMLElement | null) {
  requestAnimationFrame(() => {
    const invalid = container?.querySelector<HTMLElement>("section:not([hidden]) [aria-invalid='true']");
    const target = invalid?.matches("fieldset") ? invalid.querySelector<HTMLElement>("input") : invalid;
    target?.focus();
  });
}
