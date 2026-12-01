"use client";

import { ContactFields } from "@/features/guest-contact/contact-fields";
import type { PublicContact } from "@/features/guest-contact/schema";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import {
    AlertCircle,
    ArrowRight,
    Car,
    ChevronLeft,
    ChevronRight,
    CircleAlert,
    CircleCheck,
    CloudCheck,
    Droplets,
    ImagePlus,
    LoaderCircle,
    MapPin,
    Pencil,
    ShieldCheck,
    Wallet,
    Wifi,
    Zap,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ListingDepositNote, type ListingPayoutAccountState } from "@/features/payments/listing-deposit-note";

import { AmenitiesPicker } from "./amenities-picker";
import { InstantConnectPublisher } from "./components/instant-connect-publisher";
import { ImageUploader } from "./image-uploader";
import { LocationPickerLoader } from "./location-picker-loader";

import { createListing, updateListing, publishListing, type ListingImage } from "./actions";
import type { LiveTour } from "@/features/live-tours/types";
import type { AvailabilityMode } from "@/features/presence/presence-status";
import {
    listingFieldLabels,
    listingSchema,
    listingTypes,
    MIN_LISTING_IMAGES,
    type AmenitiesData,
    type ListingFormData,
} from "./schema";
import { cn } from "@/lib/utils";
import { publishFieldMessage } from "./publish-validation";
import { PROPERTY_LISTINGS_HREF } from "@/features/marketplace/my-listings";
import { ChoiceCards, FieldError, MoneyField, NumberStepper, SegmentedChoice } from "./wizard/controls";
import {
    availableOptions,
    booleanChoiceValue,
    electricityTypeOptions,
    includedOptions,
    leaseDurationOptions,
    listingTypeOptions,
    parkingTypeOptions,
    propertyTypeOptions,
    waterTypeOptions,
} from "./wizard/listing-options";
import { buildReview } from "./wizard/review-summary";
import { errorsForStep, firstStepWithErrors, getStep, listingSteps, neighbourStep, stepForField, stepForHash, stepIndex, type ListingStepId } from "./wizard/steps";
import { useFieldErrors } from "./wizard/use-field-errors";
import { focusFirstInvalid, listingFieldErrors } from "./wizard/validation";
import { revealStep, StepScreen, WizardFooter, WizardProgress } from "./wizard/wizard-chrome";

type ListingFormDefaults = {
    [Key in keyof ListingFormData]?: ListingFormData[Key] | null;
} & { id?: string; updated_at?: string };

type ListingFormProps = {
    defaultValues?: ListingFormDefaults;
    defaultMetadata?: { amenities?: AmenitiesData; publicContact?: PublicContact; contactConsent?: boolean };
    defaultImages?: ListingImage[];
    listingStatus?: string;
    mode?: "create" | "edit";
    mapApiKey?: string;
    instantConnect?: {
        availabilityMode: AvailabilityMode;
        upcomingTour?: LiveTour | null;
        scheduledToursEnabled?: boolean;
    };
    /** Whether the owner can take this listing's deposit through RoomZA; unknown when creating. */
    depositPayoutAccount?: ListingPayoutAccountState;
};

type PublishIssue = {
    field?: string;
    label: string;
    message: string;
    step?: ListingStepId;
};

const allStepIds: readonly ListingStepId[] = listingSteps.map((step) => step.id);
/** Screens with something to answer. Review only shows what was answered. */
const answerStepIds: readonly ListingStepId[] = allStepIds.filter((id) => id !== "review");
const listingCreateConfirmationMs = 3000;

function isoDate(date: Date) {
    return date.toISOString().slice(0, 10);
}

function todayDate() {
    return isoDate(new Date());
}

function firstOfNextMonth() {
    const now = new Date();
    return isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)));
}

function hasPublicContact(contact: PublicContact, consent: boolean) {
    return consent && Object.values(contact).some((value) => typeof value === "string" && value.trim() !== "");
}

/** The saved listing as the strings its form would submit. */
function valuesFromDefaults(defaults: ListingFormDefaults | undefined, amenities: AmenitiesData | undefined): Record<string, unknown> {
    const values: Record<string, unknown> = { listing_type: defaults?.listing_type === "sale" ? "sale" : "rent" };
    for (const [key, value] of Object.entries(defaults ?? {})) {
        if (key === "id" || key === "updated_at") continue;
        values[key] = typeof value === "boolean" ? String(value) : value === null || value === undefined ? "" : String(value);
    }
    if (values.listing_type === "sale") values.price = values.sale_price;
    values.metadata = JSON.stringify({ amenities: amenities ?? {} });
    return values;
}

function subscribeToHash(onChange: () => void) {
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
}

function readHash() {
    return window.location.hash;
}

function CostCard({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
    return (
        <div className="rounded-2xl border border-border bg-panel p-4 shadow-[var(--shadow-control)] sm:p-5">
            <div className="mb-4 flex items-center gap-3">
                <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-muted text-ink">
                    <Icon className="size-4" />
                </span>
                <h3 className="text-sm font-semibold text-ink">{title}</h3>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">{children}</div>
        </div>
    );
}

export function ListingForm({ defaultValues, defaultMetadata, defaultImages, listingStatus, mode = "create", mapApiKey, instantConnect, depositPayoutAccount }: ListingFormProps) {
    const router = useRouter();
    const formRef = useRef<HTMLFormElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const isEdit = mode === "edit" && Boolean(defaultValues?.id);
    const isDraft = isEdit && listingStatus === "draft";
    const isLive = isEdit && !isDraft;

    const initialListingType = defaultValues?.listing_type === "sale" ? "sale" : "rent";
    const [listingType, setListingType] = useState<(typeof listingTypes)[number]>(initialListingType);
    const [salePrice, setSalePrice] = useState(defaultValues?.sale_price?.toString() ?? "");
    const [parkingType, setParkingType] = useState(defaultValues?.parking_type ?? null);
    const [parkingCount, setParkingCount] = useState(defaultValues?.parking_count?.toString() ?? "");
    const [availabilityDate, setAvailabilityDate] = useState(defaultValues?.availability_date ?? "");
    const [isPending, startTransition] = useTransition();
    const { errors, setErrors, clearError, errorFor } = useFieldErrors();
    const [showIssues, setShowIssues] = useState(false);
    const [publishIssues, setPublishIssues] = useState<PublishIssue[]>([]);
    const [isPublishing, setIsPublishing] = useState(false);
    const [isPhotoPending, setIsPhotoPending] = useState(false);
    const [imageCount, setImageCount] = useState(defaultImages?.length ?? 0);
    const [submitStatus, setSubmitStatus] = useState<"idle" | "confirmed" | "failed">("idle");
    const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
    const [dirty, setDirty] = useState(false);
    const savedUpdatedAt = useRef(defaultValues?.updated_at);
    const [publicContact, setPublicContact] = useState<PublicContact>(defaultMetadata?.publicContact ?? {});
    const [contactConsent, setContactConsent] = useState(defaultMetadata?.contactConsent ?? false);
    const busy = isPending || isPublishing;

    // Drafts reopen on the first screen with something left to answer. Live listings open on
    // the review, which doubles as an overview with a way into every section.
    const [initial] = useState(() => {
        const values = valuesFromDefaults(defaultValues, defaultMetadata?.amenities);
        if (!isEdit) return { step: "type" as ListingStepId, values };
        if (isLive) return { step: "review" as ListingStepId, values };
        const unfinished = firstStepWithErrors(answerStepIds, listingFieldErrors(listingSchema, values));
        const step = unfinished
            ?? ((defaultImages?.length ?? 0) < MIN_LISTING_IMAGES ? "photos"
                : !hasPublicContact(defaultMetadata?.publicContact ?? {}, defaultMetadata?.contactConsent ?? false) ? "contact" : "review");
        return { step, values };
    });
    const hash = useSyncExternalStore(subscribeToHash, readHash, () => "");
    const [chosenStep, setChosenStep] = useState<ListingStepId | null>(null);
    const step = chosenStep ?? stepForHash(hash) ?? initial.step;
    const [furthestReached, setFurthestReached] = useState(stepIndex(initial.step));
    const furthest = Math.max(furthestReached, stepIndex(step));
    const reachable = isLive ? allStepIds : allStepIds.slice(0, furthest + 1);
    const [reviewValues, setReviewValues] = useState(initial.values);
    const movedByUser = useRef(false);
    const currentIndex = stepIndex(step);

    useEffect(() => {
        if (!movedByUser.current) return;
        revealStep(formRef.current, headingRef.current);
        window.history.replaceState(null, "", `#${step}`);
    }, [step]);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    function markDirty() {
        setDirty(true);
        setSaveState((current) => (current === "saved" ? "idle" : current));
    }

    function formDataForListing(form: HTMLFormElement) {
        const formData = new FormData(form);
        const rawMetadata = formData.get("metadata");
        const metadata = typeof rawMetadata === "string" ? JSON.parse(rawMetadata) : {};
        formData.set("metadata", JSON.stringify({ ...metadata, publicContact, contactConsent }));
        if (listingType === "sale") {
            formData.set("price", salePrice);
            formData.set("sale_price", salePrice);
        }
        if (savedUpdatedAt.current) formData.set("expectedUpdatedAt", savedUpdatedAt.current);
        return formData;
    }

    function currentValues() {
        const form = formRef.current;
        return form ? Object.fromEntries(formDataForListing(form).entries()) as Record<string, unknown> : initial.values;
    }

    function goTo(id: ListingStepId) {
        movedByUser.current = true;
        if (id === "review") setReviewValues(currentValues());
        setChosenStep(id);
        setFurthestReached((current) => Math.max(current, stepIndex(id)));
    }

    /** Shows server errors and moves to the first screen that can fix one. */
    function showSaveErrors(fieldErrors: Record<string, string[]>) {
        setErrors(fieldErrors);
        const target = firstStepWithErrors(answerStepIds, fieldErrors);
        setShowIssues(Boolean(target));
        if (target && target !== step) goTo(target);
        else focusFirstInvalid(formRef.current);
    }

    function save(onSaved: () => void) {
        const form = formRef.current;
        if (!form) return;
        const formData = formDataForListing(form);
        const clientErrors = listingFieldErrors(listingSchema, Object.fromEntries(formData.entries()));
        if (Object.keys(clientErrors).length) {
            setErrors(clientErrors);
            setShowIssues(true);
            if (Object.keys(errorsForStep(step, clientErrors)).length) focusFirstInvalid(form);
            return;
        }

        setErrors({});
        setShowIssues(false);
        setPublishIssues([]);
        setSubmitStatus("idle");
        setSaveState("saving");
        startTransition(async () => {
            const startedAt = performance.now();
            const result = isEdit ? await updateListing(defaultValues!.id!, formData) : await createListing(formData);
            const elapsedMs = performance.now() - startedAt;
            if (!result.success) {
                setSaveState("failed");
                if (!isEdit && elapsedMs > listingCreateConfirmationMs) setSubmitStatus("failed");
                showSaveErrors(result.details?.fieldErrors ?? { _form: [result.error] });
                return;
            }
            if (result.data.updatedAt) savedUpdatedAt.current = result.data.updatedAt;
            setDirty(false);
            setSaveState("saved");
            if (!isEdit) {
                setSubmitStatus("confirmed");
                toast.success("Draft created");
                router.push(`/dashboard/listings/${result.data.listingId}/edit#photos`);
                return;
            }
            onSaved();
        });
    }

    function handleSave() {
        save(() => {
            if (isLive) {
                toast.success("Listing saved");
                router.push(PROPERTY_LISTINGS_HREF);
            } else {
                toast.success("Draft saved", { description: "Only you can see it until you publish." });
            }
        });
    }

    function handleContinue() {
        const form = formRef.current;
        if (!form) return;
        const allErrors = listingFieldErrors(listingSchema, Object.fromEntries(formDataForListing(form).entries()));
        const stepErrors = errorsForStep(step, allErrors);
        if (Object.keys(stepErrors).length) {
            setErrors(stepErrors);
            focusFirstInvalid(form);
            return;
        }
        setErrors({});
        setShowIssues(false);
        const next = neighbourStep(allStepIds, step, 1);
        // A draft keeps its answers as people go, once everything required has been answered.
        if (isDraft && dirty && !isPhotoPending && Object.keys(allErrors).length === 0) {
            save(() => goTo(next));
            return;
        }
        goTo(next);
    }

    function focusPublishIssue(issue: PublishIssue) {
        if (!issue.step) return;
        goTo(issue.step);
        window.setTimeout(() => {
            const focusTarget =
                document.getElementById(issue.field ?? "") ??
                (issue.step === "location" ? document.getElementById("location-search") : null);
            focusTarget?.focus({ preventScroll: true });
        }, 120);
    }

    function showPublishBlockers(
        fieldErrors: Record<string, string[]> = {},
        imageError?: string | null,
        fallbackMessage?: string,
    ) {
        const normalizedErrors = Object.fromEntries(
            Object.entries(fieldErrors).map(([field, messages]) => [
                field,
                (messages ?? []).map((message) => publishFieldMessage(field, message)),
            ]),
        );

        if (normalizedErrors.address || normalizedErrors.latitude || normalizedErrors.longitude) {
            normalizedErrors.address = ["Search for the address and place the pin on the map"];
            delete normalizedErrors.latitude;
            delete normalizedErrors.longitude;
        }

        const formError = normalizedErrors._form?.[0] ?? fallbackMessage;
        delete normalizedErrors._form;

        if (imageError) normalizedErrors.gallery = [imageError];

        const seenSteps = new Set<string>();
        const issues: PublishIssue[] = [];
        for (const [field, messages] of Object.entries(normalizedErrors)) {
            const issueStep = stepForField(field) ?? undefined;
            const key = issueStep ?? field;
            if (!messages?.[0] || seenSteps.has(key)) continue;
            seenSteps.add(key);
            issues.push({
                field,
                label: field === "gallery" ? "Photos" : listingFieldLabels[field] ?? (field === "guest_contact" ? "Guest enquiries" : field),
                message: messages[0],
                step: issueStep,
            });
        }

        if (issues.length === 0 && formError) {
            issues.push({ label: "Publishing", message: formError });
        }

        setErrors(normalizedErrors);
        setPublishIssues(issues);
        setReviewValues(currentValues());
        if (step !== "review") goTo("review");
    }

    function handlePublish() {
        const form = formRef.current;
        if (!defaultValues?.id || !form) return;

        const clientErrors = listingFieldErrors(listingSchema, Object.fromEntries(formDataForListing(form).entries()));
        const photoError = imageCount < MIN_LISTING_IMAGES
            ? `Add at least ${MIN_LISTING_IMAGES} photos. You currently have ${imageCount}.`
            : null;
        if (Object.keys(clientErrors).length || photoError) {
            showPublishBlockers(clientErrors, photoError);
            return;
        }

        setIsPublishing(true);
        setErrors({});
        setPublishIssues([]);
        startTransition(async () => {
            const saveResult = await updateListing(defaultValues.id!, formDataForListing(form));
            if (!saveResult.success) {
                showPublishBlockers(
                    saveResult.details?.fieldErrors ?? {},
                    null,
                    saveResult.error,
                );
                setIsPublishing(false);
                return;
            }

            if (saveResult.data.updatedAt) savedUpdatedAt.current = saveResult.data.updatedAt;
            setDirty(false);
            const publishResult = await publishListing(defaultValues.id!, saveResult.data.updatedAt ?? "");
            if (publishResult.success) {
                toast.success("Listing published", { description: "It's now visible to people searching the area." });
                router.push(PROPERTY_LISTINGS_HREF);
            } else {
                showPublishBlockers(
                    publishResult.details?.fieldErrors ?? {},
                    publishResult.details?.imageError,
                    publishResult.error,
                );
            }
            setIsPublishing(false);
        });
    }

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || isPhotoPending) return;
        if (step !== "review") handleContinue();
        else if (isDraft) handlePublish();
        else handleSave();
    }

    const issueSteps = showIssues
        ? answerStepIds
            .map((id) => ({ id, message: Object.values(errorsForStep(id, errors))[0]?.[0] }))
            .filter((item): item is { id: ListingStepId; message: string } => Boolean(item.message))
        : [];

    const contactAdded = hasPublicContact(publicContact, contactConsent);
    const review = useMemo(
        () => buildReview(reviewValues, { ...listingFieldErrors(listingSchema, reviewValues), ...errors }, { imageCount, hasContact: contactAdded }),
        [reviewValues, errors, imageCount, contactAdded],
    );
    const reviewBlockers = review.filter((item) => item.issue).length;
    const isRent = listingType === "rent";

    const saveStatus = saveState === "saving" ? (
        <span className="inline-flex items-center gap-1.5" role="status"><LoaderCircle className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />Saving…</span>
    ) : saveState === "failed" ? (
        <span className="inline-flex items-center gap-1.5 text-destructive" role="status"><CircleAlert className="size-3.5" aria-hidden="true" />Not saved</span>
    ) : dirty ? (
        <span role="status">{isDraft ? "Your answers save when you continue" : "Unsaved changes"}</span>
    ) : saveState === "saved" ? (
        <span className="inline-flex items-center gap-1.5" role="status"><CloudCheck className="size-3.5" aria-hidden="true" />{isDraft ? "Draft saved" : "Saved"}</span>
    ) : isEdit ? (
        <span className="inline-flex items-center gap-1.5"><CloudCheck className="size-3.5" aria-hidden="true" />All changes saved</span>
    ) : undefined;

    const primaryLabel = step !== "review"
        ? "Continue"
        : isDraft
            ? (isPublishing ? "Publishing…" : "Publish listing")
            : isEdit
                ? (isPending ? "Saving…" : "Save changes")
                : (isPending ? "Creating draft…" : "Create draft & add photos");

    return (
        <form
            ref={formRef}
            onSubmit={handleSubmit}
            onChange={markDirty}
            noValidate
            className="workspace-editor scroll-mt-20 overflow-clip rounded-[var(--radius-panel)] border border-border bg-panel shadow-[var(--elevation-1)] selection:bg-accent selection:text-forest"
        >
            <div className="border-b border-border px-3 py-4 sm:px-7 sm:py-5">
                <WizardProgress current={step} reachable={reachable} onSelectStep={goTo} />
            </div>

            <div className="sr-only" role="status" aria-live="polite">
                {submitStatus === "confirmed" ? "Listing creation confirmed." : null}
                {submitStatus === "failed" ? "Listing creation was not confirmed within 3 seconds." : null}
            </div>

            <div className="px-4 py-8 sm:px-7 sm:py-10">
                {errors._form ? (
                    <div className="mx-auto mb-8 max-w-2xl rounded-xl border border-destructive/30 bg-destructive/5 px-5 py-4 text-sm font-medium text-destructive" role="alert">
                        {errors._form[0]}
                    </div>
                ) : null}

                {issueSteps.length > 0 && step !== "review" ? (
                    <div className="mx-auto mb-8 max-w-2xl rounded-xl border border-status-warning-border bg-status-warning-surface px-5 py-4 text-sm text-status-warning-text" role="alert">
                        <p className="font-semibold">Answer these to save</p>
                        <p className="mt-0.5 text-status-warning-text/80">Required details are missing on {issueSteps.length === 1 ? "one screen" : `${issueSteps.length} screens`}.</p>
                        <ul className="mt-3 space-y-1.5">
                            {issueSteps.map((item) => (
                                <li key={item.id}>
                                    <button type="button" onClick={() => goTo(item.id)} className="group inline-flex min-h-11 items-center gap-2 text-left font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0">
                                        <span><span className="font-semibold">{getStep(item.id).label}:</span> {item.message}</span>
                                        <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : null}

                {/* ─── Basics ─── */}
                <StepScreen id="type" active={step === "type"} headingRef={headingRef} title="What would you like to do?" description="Choose one. This decides whether people see a monthly rent or a price.">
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

                <StepScreen id="kind" active={step === "kind"} headingRef={headingRef} title="What kind of place is it?" description="Pick the closest match. Renters filter by this.">
                    <ChoiceCards
                        name="property_type"
                        legend="Property type"
                        hideLegend
                        columns={3}
                        options={propertyTypeOptions}
                        defaultValue={defaultValues?.property_type ?? null}
                        onValueChange={() => clearError("property_type")}
                        error={errorFor("property_type")}
                    />
                </StepScreen>

                <StepScreen
                    id="pricing"
                    active={step === "pricing"}
                    headingRef={headingRef}
                    title={listingType === "sale" ? "Name it, price it, describe it" : "Name it, set the rent, describe it"}
                    description="The headline and price are the first things people see in search."
                >
                    <div className="space-y-6">
                        <div>
                            <label htmlFor="title" className="block text-sm font-semibold text-ink">Listing headline</label>
                            <Input
                                id="title"
                                name="title"
                                maxLength={120}
                                placeholder="Sunny 2 bedroom home in Rosebank"
                                defaultValue={defaultValues?.title ?? ""}
                                onChange={() => clearError("title")}
                                aria-invalid={Boolean(errors.title)}
                                aria-describedby={errors.title ? "title-error title-hint" : "title-hint"}
                                className="mt-2 h-12 rounded-xl bg-background text-base font-medium shadow-none"
                                autoComplete="off"
                            />
                            <p id="title-hint" className="mt-1.5 text-xs text-muted-foreground">Lead with the size, the type of place and the area.</p>
                            <FieldError name="title" message={errorFor("title")} />
                        </div>

                        {listingType === "sale" ? (
                            <>
                                <MoneyField
                                    id="sale_price"
                                    name="sale_price"
                                    label="Purchase price (ZAR)"
                                    hint="The asking price buyers see."
                                    placeholder="1850000"
                                    value={salePrice}
                                    onValueChange={(value) => { setSalePrice(value); clearError("sale_price"); }}
                                    min={1}
                                    size="lg"
                                    error={errorFor("sale_price")}
                                />
                                <input type="hidden" name="price" value={salePrice} />
                            </>
                        ) : (
                            <>
                                <MoneyField
                                    id="price"
                                    name="price"
                                    label="Monthly rent (ZAR)"
                                    hint="Rent per month before utilities. Utility costs come later."
                                    placeholder="12000"
                                    defaultValue={defaultValues?.price}
                                    onValueChange={() => clearError("price")}
                                    min={1}
                                    size="lg"
                                    error={errorFor("price")}
                                />
                                <input type="hidden" name="sale_price" value="" />
                            </>
                        )}

                        <div>
                            <div className="flex items-baseline justify-between gap-3">
                                <label htmlFor="description" className="block text-sm font-semibold text-ink">Description</label>
                                <span className="text-xs text-muted-foreground">Optional</span>
                            </div>
                            <Textarea
                                id="description"
                                name="description"
                                maxLength={2000}
                                placeholder="Add practical notes about layout, access, and nearby transport."
                                defaultValue={defaultValues?.description ?? ""}
                                rows={5}
                                aria-describedby="description-hint"
                                className="mt-2 resize-y rounded-xl bg-background shadow-none"
                            />
                            <p id="description-hint" className="mt-1.5 text-xs text-muted-foreground">Shown on the listing page. Up to 2,000 characters.</p>
                            <FieldError name="description" message={errorFor("description")} />
                        </div>
                    </div>
                </StepScreen>

                <StepScreen id="location" active={step === "location"} headingRef={headingRef} width="wide" title="Where is it?" description="Search the address, then drag the pin to the exact spot if it needs adjusting.">
                    {mapApiKey ? (
                        <LocationPickerLoader
                            mapApiKey={mapApiKey}
                            defaultAddress={defaultValues?.address ?? undefined}
                            defaultLat={defaultValues?.latitude ?? undefined}
                            defaultLng={defaultValues?.longitude ?? undefined}
                            invalid={Boolean(errors.address || errors.latitude || errors.longitude)}
                        />
                    ) : (
                        <>
                            <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
                                <MapPin className="size-6" aria-hidden="true" />
                                {mode === "edit" && defaultValues?.address ? (
                                    <>
                                        <p className="mt-3 font-semibold text-ink">{defaultValues.address}</p>
                                        <p className="mt-1">The map is unavailable. Your saved location will be kept.</p>
                                    </>
                                ) : <p className="mt-3">Location selection is currently unavailable.</p>}
                            </div>
                            <input type="hidden" name="address" value={defaultValues?.address ?? ""} />
                            <input type="hidden" name="latitude" value={defaultValues?.latitude ?? ""} />
                            <input type="hidden" name="longitude" value={defaultValues?.longitude ?? ""} />
                        </>
                    )}
                    <FieldError name="address" message={errorFor("address")} />
                </StepScreen>

                {/* ─── Details ─── */}
                <StepScreen id="rooms" active={step === "rooms"} headingRef={headingRef} title="Rooms and parking" description="Use + and −, or type a number.">
                    <div className="space-y-8">
                        <div className="grid gap-3">
                            <NumberStepper id="bedrooms" name="bedrooms" label="Bedrooms" hint="0 for a studio or bachelor flat." defaultValue={defaultValues?.bedrooms} start={1} onValueChange={() => { markDirty(); clearError("bedrooms"); }} error={errorFor("bedrooms")} />
                            <NumberStepper id="bathrooms" name="bathrooms" label="Bathrooms" hint="Count a shower or toilet-only room as 0.5." defaultValue={defaultValues?.bathrooms} step={0.5} start={1} onValueChange={() => { markDirty(); clearError("bathrooms"); }} error={errorFor("bathrooms")} />
                        </div>
                        <ChoiceCards
                            name="parking_type"
                            legend="Parking"
                            hint="The best parking that comes with the place."
                            options={parkingTypeOptions}
                            value={parkingType}
                            onValueChange={(value) => {
                                setParkingType(value);
                                if (value === "none") setParkingCount("0");
                                else if (parkingCount === "" || parkingCount === "0") setParkingCount("1");
                                clearError("parking_type");
                                clearError("parking_count");
                            }}
                            error={errorFor("parking_type")}
                        />
                        <NumberStepper id="parking_count" name="parking_count" label="Parking bays" hint="0 if there is no parking." value={parkingCount} start={1} onValueChange={(value) => { setParkingCount(value); markDirty(); clearError("parking_count"); }} error={errorFor("parking_count")} />
                    </div>
                </StepScreen>

                <StepScreen id="utilities" active={step === "utilities"} headingRef={headingRef} title="How do power and water work?" description="Choose how the property gets electricity and water.">
                    <div className="space-y-8">
                        <ChoiceCards name="electricity_type" legend="Electricity" options={electricityTypeOptions} defaultValue={defaultValues?.electricity_type ?? null} onValueChange={() => clearError("electricity_type")} error={errorFor("electricity_type")} />
                        <ChoiceCards name="water_availability" legend="Water" options={waterTypeOptions} defaultValue={defaultValues?.water_availability ?? null} onValueChange={() => clearError("water_availability")} error={errorFor("water_availability")} />
                    </div>
                </StepScreen>

                <StepScreen
                    id="lease"
                    active={step === "lease"}
                    headingRef={headingRef}
                    title={isRent ? "What lease do you offer?" : "Lease and move-in date"}
                    description={isRent ? "The lease term and the first day someone can move in." : "Any lease that applies, and when the property can be occupied."}
                >
                    <div className="space-y-8">
                        <ChoiceCards name="lease_duration" legend="Lease term" layout="row" options={leaseDurationOptions} defaultValue={defaultValues?.lease_duration ?? null} onValueChange={() => clearError("lease_duration")} error={errorFor("lease_duration")} />
                        <fieldset aria-invalid={errors.availability_date ? true : undefined}>
                            <legend className="mb-3">
                                <span className="block text-sm font-semibold text-ink">Available from</span>
                                <span className="mt-0.5 block text-sm text-muted-foreground">Pick a shortcut or choose a date.</span>
                            </legend>
                            <div className="flex flex-wrap items-center gap-2">
                                {[{ label: "Now", value: todayDate() }, { label: "1st of next month", value: firstOfNextMonth() }].map((option) => (
                                    <button
                                        key={option.label}
                                        type="button"
                                        aria-pressed={availabilityDate === option.value}
                                        onClick={() => { setAvailabilityDate(option.value); markDirty(); clearError("availability_date"); }}
                                        className={cn(
                                            "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                                            availabilityDate === option.value
                                                ? "border-ink bg-ink text-background"
                                                : "border-border bg-panel text-ink hover:border-ink/30 hover:bg-accent",
                                        )}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                                <label htmlFor="availability_date" className="sr-only">Available from</label>
                                <Input
                                    id="availability_date"
                                    name="availability_date"
                                    type="date"
                                    min={todayDate()}
                                    value={availabilityDate}
                                    onChange={(event) => { setAvailabilityDate(event.target.value); clearError("availability_date"); }}
                                    aria-invalid={Boolean(errors.availability_date)}
                                    aria-describedby={errors.availability_date ? "availability_date-error" : undefined}
                                    className="h-11 w-auto rounded-full bg-background px-4 shadow-none"
                                />
                            </div>
                            <FieldError name="availability_date" message={errorFor("availability_date")} />
                        </fieldset>
                    </div>
                </StepScreen>

                <StepScreen
                    id="costs"
                    active={step === "costs"}
                    headingRef={headingRef}
                    width="wide"
                    title={isRent ? "What will it really cost?" : "What does it cost to run?"}
                    description={isRent
                        ? "Optional, but renters compare the full monthly cost. Leave anything you don't know as Not sure."
                        : "Optional. Buyers use these to estimate monthly running costs."}
                >
                    <div className="space-y-4">
                        {isRent ? (
                            <div className="rounded-2xl border border-border bg-panel p-4 shadow-[var(--shadow-control)] sm:p-5">
                                <div className="mb-4 flex items-center gap-3">
                                    <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl bg-muted text-ink"><Wallet className="size-4" /></span>
                                    <div>
                                        <h3 className="text-sm font-semibold text-ink">Due before move-in</h3>
                                        <p className="text-xs text-muted-foreground">Shown next to the first month&apos;s rent.</p>
                                    </div>
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <MoneyField id="deposit_amount" name="deposit_amount" label="Deposit" hint="Leave blank and renters see a one-month estimate." placeholder="8500" defaultValue={defaultValues?.deposit_amount} error={errorFor("deposit_amount")} />
                                    <MoneyField id="admin_fee" name="admin_fee" label="Lease/admin fee" hint="Enter 0 if there is no admin fee." placeholder="0" defaultValue={defaultValues?.admin_fee} error={errorFor("admin_fee")} />
                                </div>
                                <ListingDepositNote payoutAccount={depositPayoutAccount} />
                            </div>
                        ) : null}

                        <CostCard icon={Zap} title="Electricity">
                            <SegmentedChoice name="electricity_included" legend="Included in the price?" options={includedOptions} defaultValue={booleanChoiceValue(defaultValues?.electricity_included)} />
                            <MoneyField id="electricity_estimate" name="electricity_estimate" label="Estimate per month" placeholder="850" defaultValue={defaultValues?.electricity_estimate} error={errorFor("electricity_estimate")} />
                        </CostCard>
                        <CostCard icon={Droplets} title="Water">
                            <SegmentedChoice name="water_included" legend="Included in the price?" options={includedOptions} defaultValue={booleanChoiceValue(defaultValues?.water_included)} />
                            <MoneyField id="water_estimate" name="water_estimate" label="Estimate per month" placeholder="300" defaultValue={defaultValues?.water_estimate} error={errorFor("water_estimate")} />
                        </CostCard>
                        <CostCard icon={Wifi} title="WiFi">
                            <SegmentedChoice name="wifi_available" legend="Is there WiFi?" options={availableOptions} defaultValue={booleanChoiceValue(defaultValues?.wifi_available)} />
                            <SegmentedChoice name="wifi_included" legend="Included in the price?" options={includedOptions} defaultValue={booleanChoiceValue(defaultValues?.wifi_included)} />
                            <MoneyField id="wifi_estimate" name="wifi_estimate" label="Estimate per month" placeholder="699" defaultValue={defaultValues?.wifi_estimate} error={errorFor("wifi_estimate")} />
                        </CostCard>
                        <CostCard icon={Car} title="Parking">
                            <SegmentedChoice name="parking_included" legend="Included in the price?" options={includedOptions} defaultValue={booleanChoiceValue(defaultValues?.parking_included)} />
                            <MoneyField id="parking_estimate" name="parking_estimate" label="Estimate per month" placeholder="500" defaultValue={defaultValues?.parking_estimate} error={errorFor("parking_estimate")} />
                        </CostCard>
                        <CostCard icon={ShieldCheck} title="Security and complex fees">
                            <MoneyField id="security_fee_estimate" name="security_fee_estimate" label="Estimate per month" placeholder="450" defaultValue={defaultValues?.security_fee_estimate} error={errorFor("security_fee_estimate")} />
                        </CostCard>
                    </div>
                </StepScreen>

                <StepScreen id="amenities" active={step === "amenities"} headingRef={headingRef} width="wide" title="What does it come with?" description="Optional. Tap everything that applies. Renters can filter by these.">
                    <AmenitiesPicker defaultValue={defaultMetadata?.amenities} onChange={markDirty} />
                </StepScreen>

                {/* ─── Photos ─── */}
                <StepScreen
                    id="photos"
                    active={step === "photos"}
                    headingRef={headingRef}
                    width="wide"
                    title="Show it off"
                    description={`Add at least ${MIN_LISTING_IMAGES} photos. Bright, wide shots of the main rooms work best. Photos save as soon as they upload.`}
                >
                    {isEdit ? (
                        <ImageUploader listingId={defaultValues!.id!} defaultImages={defaultImages}
                            getExpectedUpdatedAt={() => savedUpdatedAt.current}
                            onVersionChange={(updatedAt) => { savedUpdatedAt.current = updatedAt; }}
                            onPendingChange={setIsPhotoPending} onCountChange={setImageCount} disabled={busy} />
                    ) : (
                        <div className="flex h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-background text-center">
                            <ImagePlus className="size-6 text-muted-foreground" aria-hidden="true" />
                            <p className="mt-2 text-sm font-medium text-muted-foreground">Photos can be added once the draft is saved.</p>
                        </div>
                    )}
                    <FieldError name="gallery" message={errorFor("gallery")} />
                </StepScreen>

                {/* ─── Publish ─── */}
                <StepScreen id="contact" active={step === "contact"} headingRef={headingRef} width="wide" title="How should people reach you?" description="Guests can enquire without an account. Your number and email are only shown on this listing.">
                    <div className="space-y-6">
                        <div className={cn("rounded-2xl border bg-panel p-4 shadow-[var(--shadow-control)] sm:p-5", errors.guest_contact ? "border-destructive/60" : "border-border")}>
                            <ContactFields
                                idPrefix="property-contact"
                                value={publicContact}
                                consent={contactConsent}
                                onChange={(value) => { setPublicContact(value); markDirty(); clearError("guest_contact"); }}
                                onConsentChange={(value) => { setContactConsent(value); markDirty(); clearError("guest_contact"); }}
                            />
                            <FieldError name="guest_contact" message={errorFor("guest_contact")} />
                        </div>
                        <InstantConnectPublisher
                            availabilityMode={instantConnect?.availabilityMode ?? "auto"}
                            listingId={defaultValues?.id}
                            listingStatus={listingStatus}
                            upcomingTour={instantConnect?.upcomingTour}
                            scheduledToursEnabled={instantConnect?.scheduledToursEnabled}
                        />
                    </div>
                </StepScreen>

                <StepScreen
                    id="review"
                    active={step === "review"}
                    headingRef={headingRef}
                    eyebrow={isLive ? "Overview" : undefined}
                    width="wide"
                    title={isLive ? "Your listing" : isDraft ? "Review and publish" : "Review your draft"}
                    description={isLive
                        ? "Choose a section to change it. Saved changes appear on the live listing straight away."
                        : isDraft
                            ? reviewBlockers ? `${reviewBlockers} ${reviewBlockers === 1 ? "thing needs" : "things need"} finishing before this can go live.` : "Everything required is in. Check the details, then publish."
                            : "Check the details, then create the draft."}
                >
                    {publishIssues.length > 0 ? (
                        <div className="mb-6 rounded-2xl border border-status-warning-border bg-status-warning-surface px-5 py-5 text-sm" role="alert" aria-labelledby="publish-guidance-title">
                            <div className="flex items-start gap-3">
                                <AlertCircle className="mt-0.5 size-5 shrink-0 text-status-warning-text" aria-hidden="true" />
                                <div>
                                    <p id="publish-guidance-title" className="text-base font-semibold text-status-warning-text">Finish these details to publish</p>
                                    <p className="mt-1 text-status-warning-text/80">Your listing stays private until every required detail is complete.</p>
                                </div>
                            </div>
                            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                                {publishIssues.map((issue) => (
                                    <li key={`${issue.label}-${issue.step ?? issue.message}`}>
                                        {issue.step ? (
                                            <button
                                                type="button"
                                                onClick={() => focusPublishIssue(issue)}
                                                className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-status-warning-border bg-background/60 px-3 py-2.5 text-left text-status-warning-text transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                            >
                                                <span>
                                                    <span className="block font-semibold">{issue.label}</span>
                                                    <span className="mt-0.5 block text-xs text-status-warning-text/80">{issue.message}</span>
                                                </span>
                                                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                                            </button>
                                        ) : (
                                            <p className="rounded-xl border border-status-warning-border px-3 py-2.5 text-status-warning-text">{issue.message}</p>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : null}

                    <ul className="grid gap-3 sm:grid-cols-2">
                        {review.map((item) => (
                            <li key={item.step}>
                                <button
                                    type="button"
                                    onClick={() => goTo(item.step)}
                                    className={cn(
                                        "group flex h-full w-full items-start gap-3 rounded-2xl border bg-panel p-4 text-left shadow-[var(--shadow-control)] transition-[border-color,box-shadow,transform] duration-[var(--motion-fast)] hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 motion-reduce:transform-none",
                                        item.issue ? "border-status-warning-border" : "border-border",
                                    )}
                                >
                                    {item.issue ? (
                                        <CircleAlert className="mt-0.5 size-5 shrink-0 text-status-warning-text" aria-hidden="true" />
                                    ) : (
                                        <CircleCheck className={cn("mt-0.5 size-5 shrink-0", item.note ? "text-muted-foreground" : "text-ink")} aria-hidden="true" />
                                    )}
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{item.label}</span>
                                        <span className="mt-1 block break-words text-sm font-medium text-ink">{item.summary}</span>
                                        {item.issue ? <span className="mt-1 block text-xs font-medium text-status-warning-text">{item.issue}</span> : null}
                                        {!item.issue && item.note ? <span className="mt-1 block text-xs text-muted-foreground">{item.note}</span> : null}
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-ink">
                                        <Pencil className="size-3.5" aria-hidden="true" />
                                        {item.issue ? "Fix" : "Edit"}
                                        <span className="sr-only"> {item.label}</span>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    {isDraft ? (
                        <p className="mt-6 text-center text-xs text-muted-foreground">
                            Publishing makes the listing visible to people searching the area. You can pause or edit it any time from My listings.
                        </p>
                    ) : null}
                </StepScreen>
            </div>

            <WizardFooter
                back={
                    currentIndex === 0 ? (
                        <Button variant="ghost" size="lg" render={<Link href={PROPERTY_LISTINGS_HREF} />} nativeButton={false} className="rounded-full px-4">
                            Cancel
                        </Button>
                    ) : (
                        <Button type="button" variant="outline" size="lg" onClick={() => goTo(neighbourStep(allStepIds, step, -1))} disabled={busy} className="rounded-full pl-3 pr-4">
                            <ChevronLeft aria-hidden="true" />
                            Back
                        </Button>
                    )
                }
                status={saveStatus}
                actions={
                    <>
                        {isEdit && (step !== "review" || isDraft) ? (
                            <Button type="button" variant="ghost" size="lg" onClick={handleSave} disabled={busy || isPhotoPending} className="rounded-full px-3 sm:px-4">
                                {isDraft ? <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save draft</span></> : <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save changes</span></>}
                            </Button>
                        ) : null}
                        <Button type="submit" size="lg" disabled={busy || isPhotoPending} className="rounded-full px-5">
                            {step !== "review" && saveState === "saving" ? "Saving…" : primaryLabel}
                            {step !== "review" ? <ChevronRight aria-hidden="true" /> : null}
                        </Button>
                    </>
                }
            />
        </form>
    );
}
