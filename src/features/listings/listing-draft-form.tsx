"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ChevronLeft, ChevronRight, Lock, MapPin, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PROPERTY_LISTINGS_HREF } from "@/features/marketplace/my-listings";

import { clearListingHandoff, parseListingHandoff, readStoredHandoff, type ListingHandoff } from "@/features/assistant/business/listing-handoff";

import { addAssistantWritingToDraft, createListingDraft } from "./actions";
import { LocationPickerLoader } from "./location-picker-loader";
import { listingDraftSchema, listingTypes, propertyTypes } from "./schema";
import { ChoiceCards, FieldError, MoneyField } from "./wizard/controls";
import { listingTypeOptions, propertyTypeOptions } from "./wizard/listing-options";
import { draftStepIds, errorsForStep, firstStepWithErrors, neighbourStep } from "./wizard/steps";
import { useFieldErrors } from "./wizard/use-field-errors";
import { focusFirstInvalid, formValues, listingFieldErrors } from "./wizard/validation";
import { revealStep, StepScreen, WizardFooter, WizardProgress } from "./wizard/wizard-chrome";

type DraftStepId = (typeof draftStepIds)[number];

function subscribeToNothing() {
  return () => undefined;
}

function handoffNote(prefill: ListingHandoff) {
  const extras = [
    prefill.description ? "the suggested description" : "",
    prefill.features.length ? `${prefill.features.length} ${prefill.features.length === 1 ? "feature" : "features"}` : "",
  ].filter(Boolean);
  const added = extras.length ? ` When you create the draft, ${extras.join(" and ")} will be added to it.` : "";
  return `Filled in from the assistant. Check each answer and place the property.${added}`;
}

export function ListingDraftForm({
  mapApiKey,
}: {
  mapApiKey?: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const draftId = useRef<string | null>(null);
  const busy = useRef(false);
  const [step, setStep] = useState<DraftStepId>("type");
  const [furthest, setFurthest] = useState(0);
  const movedByUser = useRef(false);
  const [chosenType, setListingType] = useState<(typeof listingTypes)[number] | null>(null);
  const [chosenPropertyType, setPropertyType] = useState<(typeof propertyTypes)[number] | null>(null);
  const { errors, setErrors, clearError, errorFor } = useFieldErrors();
  const [isPending, startTransition] = useTransition();
  // A suggestion handed over from the assistant on My listings. Session storage is read as an
  // external store, so the server render (no storage) and the browser agree after hydration.
  const storedHandoff = useSyncExternalStore(subscribeToNothing, readStoredHandoff, () => null);
  const [dismissed, setDismissed] = useState(false);
  const prefill = useMemo(() => (dismissed ? null : parseListingHandoff(storedHandoff)), [storedHandoff, dismissed]);
  const listingType = chosenType ?? prefill?.listingType ?? "rent";
  const propertyType = chosenPropertyType ?? prefill?.propertyType ?? null;
  const stepNumber = draftStepIds.indexOf(step);
  const isLastStep = stepNumber === draftStepIds.length - 1;
  const priceField = listingType === "sale" ? "sale_price" : "price";

  useEffect(() => {
    if (!movedByUser.current) return;
    revealStep(formRef.current, headingRef.current);
  }, [step]);

  function goTo(id: DraftStepId) {
    movedByUser.current = true;
    setStep(id);
    setFurthest((current) => Math.max(current, draftStepIds.indexOf(id)));
  }

  function handleContinue() {
    const form = formRef.current;
    if (!form) return;
    const stepErrors = errorsForStep(step, listingFieldErrors(listingDraftSchema, formValues(form)));
    if (Object.keys(stepErrors).length) {
      setErrors(stepErrors);
      focusFirstInvalid(form);
      return;
    }
    setErrors({});
    goTo(neighbourStep(draftStepIds, step, 1));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLastStep) {
      handleContinue();
      return;
    }
    if (busy.current) return;
    const form = event.currentTarget;
    const clientErrors = listingFieldErrors(listingDraftSchema, formValues(form));
    const unfinished = firstStepWithErrors(draftStepIds, clientErrors);
    if (unfinished) {
      setErrors(clientErrors);
      if (unfinished !== step) goTo(unfinished);
      focusFirstInvalid(form);
      return;
    }

    busy.current = true;
    const formData = new FormData(form);
    draftId.current ??= crypto.randomUUID();
    formData.set("draftId", draftId.current);
    setErrors({});

    startTransition(async () => {
      let result;
      try { result = await createListingDraft(formData); }
      catch { busy.current = false; setErrors({ _form: ["We couldn't confirm the draft was created. Try again, or check My listings for it."] }); return; }
      if (!result.success) {
        busy.current = false;
        const fieldErrors = result.details?.fieldErrors ?? { _form: [result.error] };
        setErrors(fieldErrors);
        const target = firstStepWithErrors(draftStepIds, fieldErrors);
        if (target && target !== step) goTo(target);
        return;
      }

      if (prefill && (prefill.description || prefill.features.length)) {
        const added = await addAssistantWritingToDraft(result.data.listingId, { description: prefill.description, features: prefill.features }).catch(() => null);
        if (!added?.success) toast.warning("The suggested description wasn't added", { description: "Add it on the headline step." });
      }
      clearListingHandoff();
      toast.success("Private draft created", {
        description: "Next: rooms, utilities and photos.",
      });
      router.push(`/dashboard/listings/${result.data.listingId}/edit#rooms`);
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="scroll-mt-20 overflow-clip rounded-[var(--radius-panel)] border border-border bg-panel shadow-[var(--elevation-1)]"
    >
      <div className="border-b border-border px-3 py-4 sm:px-7 sm:py-5">
        <WizardProgress current={step} reachable={draftStepIds.slice(0, furthest + 1)} onSelectStep={(id) => goTo(id as DraftStepId)} />
      </div>

      <div className="px-4 py-8 sm:px-7 sm:py-10">
        {prefill ? (
          <div role="status" className="mx-auto mb-8 flex max-w-2xl items-start gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
            <p className="min-w-0 flex-1">{handoffNote(prefill)}</p>
            <button
              type="button"
              onClick={() => {
                clearListingHandoff();
                setDismissed(true);
              }}
              className="shrink-0 font-semibold text-brand-ink underline-offset-4 hover:underline"
            >
              Start blank
            </button>
          </div>
        ) : null}

        {errors._form ? (
          <div className="mx-auto mb-8 max-w-2xl rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive" role="alert">
            {errors._form[0]}
          </div>
        ) : null}

        <StepScreen
          id="type"
          active={step === "type"}
          headingRef={headingRef}
          title="What would you like to do?"
          description="Choose one. You can switch between rent and sale later."
        >
          <ChoiceCards
            name="listing_type"
            legend="Listing type"
            hideLegend
            layout="row"
            options={listingTypeOptions}
            value={listingType}
            onValueChange={(value) => { setListingType(value); clearError("listing_type"); }}
            error={errorFor("listing_type")}
          />
        </StepScreen>

        <StepScreen
          id="kind"
          active={step === "kind"}
          headingRef={headingRef}
          title="What kind of place is it?"
          description="Pick the closest match. Renters filter by this."
        >
          <ChoiceCards
            name="property_type"
            legend="Property type"
            hideLegend
            columns={3}
            options={propertyTypeOptions}
            value={propertyType}
            onValueChange={(value) => { setPropertyType(value); clearError("property_type"); }}
            error={errorFor("property_type")}
          />
        </StepScreen>

        <StepScreen
          id="pricing"
          active={step === "pricing"}
          headingRef={headingRef}
          title={listingType === "sale" ? "Name it and set the price" : "Name it and set the rent"}
          description="The headline and price are the first things people see in search."
        >
          <div className="space-y-6">
            <div>
              <label htmlFor="title" className="block text-sm font-semibold text-ink">Listing headline</label>
              <Input
                key={`title-${prefill?.savedAt ?? 0}`}
                defaultValue={prefill?.title}
                id="title"
                name="title"
                maxLength={120}
                placeholder="Sunny 2 bedroom home in Rosebank"
                className="mt-2 h-12 rounded-xl bg-background text-base shadow-none"
                autoComplete="off"
                onChange={() => clearError("title")}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "title-error title-hint" : "title-hint"}
              />
              <p id="title-hint" className="mt-1.5 text-xs text-muted-foreground">Lead with the size, the type of place and the area.</p>
              <FieldError name="title" message={errorFor("title")} />
            </div>
            <MoneyField
              key={`price-${listingType}-${prefill?.savedAt ?? 0}`}
              id={priceField}
              name={priceField}
              label={listingType === "sale" ? "Purchase price (ZAR)" : "Monthly rent (ZAR)"}
              hint={listingType === "sale" ? "The asking price. You can change it until the property sells." : "Rent per month before utilities. You'll add utility costs later."}
              placeholder={listingType === "sale" ? "1850000" : "12000"}
              defaultValue={prefill?.price ?? undefined}
              min={1}
              size="lg"
              onValueChange={() => clearError(priceField)}
              error={errorFor(priceField)}
            />
            <input type="hidden" name={listingType === "sale" ? "price" : "sale_price"} value="" />
          </div>
        </StepScreen>

        <StepScreen
          id="location"
          active={step === "location"}
          headingRef={headingRef}
          title="Where is it?"
          description="Search the address, then drag the pin to the exact spot if it needs adjusting."
          width="wide"
        >
          {mapApiKey ? (
            <LocationPickerLoader mapApiKey={mapApiKey} invalid={Boolean(errors.address)} />
          ) : (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
              <MapPin className="size-6 text-muted-foreground" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink">The location picker isn&apos;t available right now</p>
              <p className="mt-1">Its map or address service is not configured, so the draft can&apos;t be created yet.</p>
            </div>
          )}
          <FieldError name="address" message={errorFor("address")} />
        </StepScreen>
      </div>

      <WizardFooter
        back={
          stepNumber === 0 ? (
            <Button variant="ghost" size="lg" render={<Link href={PROPERTY_LISTINGS_HREF} />} nativeButton={false} className="rounded-full px-4">
              Cancel
            </Button>
          ) : (
            <Button type="button" variant="outline" size="lg" onClick={() => goTo(neighbourStep(draftStepIds, step, -1))} disabled={isPending} className="rounded-full pl-3 pr-4">
              <ChevronLeft aria-hidden="true" />
              Back
            </Button>
          )
        }
        status={
          <span className="inline-flex items-center gap-1.5">
            <Lock className="size-3.5" aria-hidden="true" />
            Only you can see this draft until you publish it.
          </span>
        }
        actions={
          <Button type="submit" size="lg" disabled={isPending || (isLastStep && !mapApiKey)} className="rounded-full px-5">
            {isLastStep ? (isPending ? "Creating draft…" : "Create private draft") : "Continue"}
            {!isLastStep ? <ChevronRight aria-hidden="true" /> : null}
          </Button>
        }
      />
    </form>
  );
}
