"use client";
import type { PublicContact } from "./schema";

export function ContactFields({ value, consent, onChange, onConsentChange, disabled = false, idPrefix = "public-contact", hideLegend = false }: {
  value: PublicContact; consent: boolean; onChange: (value: PublicContact) => void; onConsentChange: (value: boolean) => void;
  disabled?: boolean; idPrefix?: string; hideLegend?: boolean;
}) {
  return <fieldset disabled={disabled} className="space-y-4">
    <legend className={hideLegend ? "sr-only" : "mb-2 text-base font-semibold"}>Guest enquiries</legend>
    <p className="text-sm text-muted-foreground">Add a WhatsApp number so guests can message you without an account. Existing listings stay available; add contact details to help new visitors.</p>
    <div className="grid gap-4 sm:max-w-sm">{(["whatsapp"] as const).map(key => <label key={key} htmlFor={idPrefix + "-" + key} className="grid gap-2 text-sm font-medium">
      Public WhatsApp number
      <input id={idPrefix + "-" + key} type="tel" maxLength={16} value={value[key] ?? ""} placeholder="+27215550100"
        className="min-h-11 min-w-0 rounded-lg border border-border bg-panel px-3 py-2" onChange={event => { const next = { ...value }; if (event.target.value) next[key] = event.target.value; else delete next[key]; onChange(next); onConsentChange(false); }} />
    </label>)}</div>
    <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={consent} onChange={event => onConsentChange(event.target.checked)} className="mt-1 size-5 shrink-0" /><span>I have permission to make this number public for guest enquiries.</span></label>
  </fieldset>;
}
