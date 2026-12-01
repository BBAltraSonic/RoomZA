"use client";
import { SpecialLinkFields, SpecialLinkPreview } from "@/features/discovery/special-links";
import { MediaFields, DealPriceFields, MediaReviewPreview, type CardDraftPresentation } from "@/features/discovery/media-fields";
import { formatDealPrice } from "@/features/discovery/deal-format";

import Link from "next/link";
import { ChevronLeft, ChevronRight, CloudCheck, Eye } from "lucide-react";
import { ContactFields } from "@/features/guest-contact/contact-fields";
import { ContactActions } from "@/features/guest-contact/contact-actions";
import { requirePublicContact } from "@/features/guest-contact/schema";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { LocationSelector } from "@/features/map-discovery/location-selector";
import { FieldError } from "@/features/listings/wizard/controls";
import { StepScreen, WizardFooter, WizardProgress, type WizardJourney } from "@/features/listings/wizard/wizard-chrome";
import {
  QuickLines, ReviewCards, ScheduleAnswer, SpotAnswer, TextAnswer, describeSast, offerLengths, scheduleIssue, spotIssue, useSpecialWizard, type SpecialReviewItem,
} from "@/features/discovery/special-wizard";
import { parseOfferSubmission, type OfferDraft } from "./schema";
import { draftFormValues, formOfferDraft, offerFormError, type OfferFormValues } from "./offer-draft-form";
import { privateOfferStatus, type OfferWorkspaceDetail, type OfferWriteRequest } from "./workspace-contract";
import { requestOfferWorkspace } from "./workspace-request";
import { useWorkspaceReady } from "./use-workspace-ready";
import { OFFER_PERMISSION_STATEMENT, OFFER_PERMISSION_VERSION } from "./permission-contract";

const labels: Record<keyof OfferFormValues, string> = {
  visitUrl: "Visit link", bookingUrl: "Booking link", title: "Offer title", benefit: "What shoppers get", terms: "Exact terms", shopName: "Shop name", address: "Public shop address",
  latitude: "Shop latitude", longitude: "Shop longitude", startsAt: "Starts at (South Africa)", endsAt: "Ends at (South Africa)",
};

const offerJourney = {
  label: "Offer progress",
  phases: [
    { id: "offer", label: "Offer" },
    { id: "shop", label: "Shop" },
    { id: "photos", label: "Photos" },
    { id: "submit", label: "Submit" },
  ],
  steps: [
    { id: "offer", phase: "offer", label: "The offer" },
    { id: "terms", phase: "offer", label: "Conditions" },
    { id: "dates", phase: "offer", label: "Dates" },
    { id: "price", phase: "offer", label: "Price" },
    { id: "shop", phase: "shop", label: "Shop" },
    { id: "spot", phase: "shop", label: "Exact spot" },
    { id: "photos", phase: "photos", label: "Photos" },
    { id: "contact", phase: "submit", label: "Contact" },
    { id: "review", phase: "submit", label: "Review" },
  ],
} as const satisfies WizardJourney;
type OfferStep = (typeof offerJourney.steps)[number]["id"];
const offerSteps: readonly OfferStep[] = offerJourney.steps.map((step) => step.id);

const commonTerms = ["While stocks last", "One per customer", "Not valid with other offers", "In store only", "Selected items only"] as const;

type StepCheck = { values: OfferFormValues; areaId: string | null; presentation: CardDraftPresentation };
/** What stops someone leaving a screen. Photos and contact are flagged on the review instead. */
function stepIssues(step: OfferStep, { values, areaId, presentation }: StepCheck): Record<string, string> {
  const issues: Record<string, string> = {};
  if (step === "offer") {
    if (!values.title.trim()) issues["offer-title"] = "Give the offer a short title.";
    if (!values.benefit.trim()) issues["offer-benefit"] = "Say what shoppers get.";
  }
  if (step === "terms" && !values.terms.trim()) issues["offer-terms"] = "Add the conditions, or tap the ones that apply.";
  if (step === "dates") { const issue = scheduleIssue(values.startsAt, values.endsAt); if (issue) issues[issue.field] = issue.message; }
  if (step === "price" && Number.isNaN(presentation.priceCents)) issues.price = "Check the price, or clear both boxes.";
  if (step === "shop") {
    if (!values.shopName.trim()) issues["offer-shopName"] = "Add the shop's name.";
    if (!areaId) issues.area = "Choose the town or suburb the shop is in.";
  }
  if (step === "spot") { const issue = spotIssue(values); if (issue) issues.spot = issue; }
  return issues;
}

function OfferPreview({ draft }: { draft: OfferDraft }) {
  return <><SpecialLinkPreview value={draft} /><dl className="grid gap-3 text-sm sm:grid-cols-2">
    <div className="sm:col-span-2"><dt>Guest enquiries</dt><dd><ContactActions contact={draft.contactConsent ? draft.publicContact : null} title={draft.title ?? "this listing"} /></dd></div>
    {(["title", "benefit", "terms", "shopName", "address", "latitude", "longitude", "startsAt", "endsAt"] as const).map((key) => <div key={key} className={key === "terms" ? "sm:col-span-2" : ""}>
      <dt className="text-muted-foreground">{labels[key]}</dt>
      <dd className="whitespace-pre-wrap break-words font-medium text-ink">{draft[key] === undefined ? "Not added" : key === "startsAt" || key === "endsAt" ? new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Johannesburg" }).format(new Date(draft[key]!)) : String(draft[key])}</dd>
    </div>)}
  </dl></>;
}

export function OfferDraftEditor({ detail, mapApiKey }: { detail: OfferWorkspaceDetail; mapApiKey?: string }) {
  const router = useRouter();
  const ready = useWorkspaceReady();
  const [offer, setOffer] = useState(detail.offer);
  const [presentation, setPresentation] = useState<CardDraftPresentation>(() => ({ mediaIds: detail.offer.draft.mediaIds, mediaRightsConfirmed: detail.offer.draft.mediaRightsConfirmed, priceCents: detail.offer.draft.priceCents, originalPriceCents: detail.offer.draft.originalPriceCents }));
  const [photoBusy, setPhotoBusy] = useState(false);
  const [contact, setContact] = useState(detail.offer.draft.publicContact ?? {});
  const [contactConsent, setContactConsent] = useState(detail.offer.draft.contactConsent ?? false);
  const [areaId, setAreaId] = useState<string | null>(detail.offer.draft.areaId ?? null);
  const [placeLabel, setPlaceLabel] = useState(detail.placeLabel);
  const [savedThisVisit, setSavedThisVisit] = useState(false);
  const [pending, setPending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [nextPath, setNextPath] = useState<string>();
  const [preview, setPreview] = useState<OfferDraft | null>(null);
  const [confirmWithdrawal, setConfirmWithdrawal] = useState(false);
  const [permissionConfirmed, setPermissionConfirmed] = useState(false);
  const busy = useRef(false);
  // Keep the same revision ID after an uncertain HTTP outcome; DB retries deduplicate it.
  const submissionId = useRef<string | null>(null);
  const versionChanged = detail.offer.version > offer.version;
  const statusOffer = detail.offer.version >= offer.version ? detail.offer : offer;
  const locked = photoBusy || !ready || pending || blocked || versionChanged;
  const needsContact = !offer.guestContactExempt || Object.keys(contact).length > 0;

  // Drafts reopen where they were left. Submitted or live offers open on the overview.
  const [initialStep] = useState<OfferStep>(() => {
    const draft = detail.offer;
    if (draft.pendingRevisionId || draft.publication || draft.withdrawnAt) return "review";
    const check = { values: draftFormValues(draft.draft), areaId: draft.draft.areaId ?? null, presentation: { priceCents: draft.draft.priceCents } };
    const unfinished = offerSteps.find((step) => Object.keys(stepIssues(step, check)).length > 0);
    if (unfinished) return unfinished;
    if (!draft.draft.mediaIds?.length) return "photos";
    if ((!draft.guestContactExempt || Object.keys(draft.draft.publicContact ?? {}).length) && !(draft.draft.contactConsent && draft.draft.publicContact?.whatsapp)) return "contact";
    return "review";
  });
  const { step, index: stepNumber, reachable, isFirst, goTo, advance, containerRef, headingRef, values, change, dirty, setDirty, showProblems } =
    useSpecialWizard(offerSteps, initialStep, () => draftFormValues(detail.offer.draft), () => setError(""));
  const issues = showProblems ? stepIssues(step, { values, areaId, presentation }) : {};

  async function mutate(command: "save" | "submit" | "withdraw"): Promise<boolean> {
    if (busy.current || blocked || versionChanged) return false;
    busy.current = true; setPending(true); setMessage(""); setError(""); setNextPath(undefined);
    try {
      let request: OfferWriteRequest;
      let draft = offer.draft;
      if (command === "save") {
        draft = formOfferDraft(values, areaId, contact, contactConsent, presentation);
        request = { command, offerId: offer.id, expectedVersion: offer.version, draft };
      } else if (command === "submit") {
        if (dirty) throw new Error("Save your changes before submitting.");
        if (!permissionConfirmed) throw new Error("Confirm your shop authorization before submitting.");
        if (!offer.guestContactExempt || Object.keys(offer.draft.publicContact ?? {}).length) requirePublicContact(offer.draft.publicContact, offer.draft.contactConsent);
        parseOfferSubmission(offer.draft, Date.now());
        submissionId.current ??= crypto.randomUUID();
        request = { command, offerId: offer.id, expectedVersion: offer.version, revisionId: submissionId.current, permissionConfirmed: true, permissionVersion: OFFER_PERMISSION_VERSION };
      } else request = { command, offerId: offer.id, expectedVersion: offer.version };
      const result = await requestOfferWorkspace(request);
      if (!result.ok) {
        setError(result.message); setNextPath(result.nextPath);
        if (result.status === 409 || result.status === 401 || result.status === 403) setBlocked(true);
        return false;
      }
      setOffer((previous) => ({ ...previous, version: result.data.version, pendingRevisionId: result.data.pendingRevisionId,
        draft, withdrawnAt: command === "withdraw" ? new Date().toISOString() : command === "submit" ? null : previous.withdrawnAt }));
      if (command === "save") { setDirty(false); setSavedThisVisit(true); submissionId.current = null; }
      setPermissionConfirmed(false);
      if (command === "withdraw") setConfirmWithdrawal(false);
      setMessage(command === "save" ? "Private draft saved." : command === "submit" ? "Submitted for admin confirmation. This offer is not public." : "Offer withdrawn. Pending review has been cancelled.");
      // Refresh the server-observed snapshot/history while retaining this form's text.
      router.refresh();
      return true;
    } catch (caught) { setError(offerFormError(caught)); return false; }
    finally { busy.current = false; setPending(false); }
  }

  // The review reads the answers on screen, so it never disagrees with what people just typed.
  const formDraft = (() => { try { return formOfferDraft(values, areaId, contact, contactConsent, presentation); } catch { return null; } })();
  const photoCount = presentation.mediaIds?.length ?? 0;
  const contactIssue = !needsContact ? null : !contact.whatsapp?.trim() ? "Add a WhatsApp number shoppers can message." : !contactConsent ? "Confirm you may publish this number." : null;
  const reviewItems: SpecialReviewItem<OfferStep>[] = [
    { step: "offer", label: "Offer", summary: values.title.trim() ? `${values.title.trim()}${values.benefit.trim() ? `\n${values.benefit.trim()}` : ""}` : "Not added", issue: !values.title.trim() || !values.benefit.trim() ? "Add the title and what shoppers get." : null },
    { step: "terms", label: "Conditions", summary: values.terms.trim() || "Not added", issue: values.terms.trim() ? null : "Add the conditions." },
    { step: "dates", label: "Dates", summary: values.startsAt && values.endsAt ? `${describeSast(values.startsAt)} until ${describeSast(values.endsAt)}` : "Not set", issue: scheduleIssue(values.startsAt, values.endsAt)?.message ?? null },
    { step: "price", label: "Price", summary: presentation.priceCents !== undefined && !Number.isNaN(presentation.priceCents) ? `${formatDealPrice(presentation.priceCents)}${presentation.originalPriceCents !== undefined ? ` (was ${formatDealPrice(presentation.originalPriceCents)})` : ""}` : "No price shown", note: presentation.priceCents === undefined ? "Optional" : null, issue: Number.isNaN(presentation.priceCents) ? "Check the price." : null },
    { step: "shop", label: "Shop", summary: [values.shopName.trim(), placeLabel].filter(Boolean).join(" · ") || "Not added", issue: !values.shopName.trim() || !areaId ? "Add the shop name and its town or suburb." : null },
    { step: "spot", label: "Exact spot", summary: values.address.trim() || "Not added", issue: spotIssue(values) },
    { step: "photos", label: "Photos", summary: photoCount ? `${photoCount} ${photoCount === 1 ? "photo" : "photos"}` : "No photos yet", issue: !photoCount ? "Add at least one photo." : !presentation.mediaRightsConfirmed ? "Confirm you may publish these photos." : null },
    { step: "contact", label: "Contact", summary: contact.whatsapp?.trim() ? `WhatsApp ${contact.whatsapp.trim()}` : needsContact ? "Not added" : "Not needed", issue: contactIssue, note: values.visitUrl?.trim() || values.bookingUrl?.trim() ? "Links added" : null },
  ];
  const blockers = reviewItems.filter((item) => item.issue).length;
  const submitted = Boolean(offer.pendingRevisionId);
  const overview = submitted || Boolean(statusOffer.publication);
  const canSubmit = !locked && !dirty && permissionConfirmed && !submitted;

  const saveStatus = pending ? "Saving…" : dirty ? null : savedThisVisit ? (
    <span className="inline-flex items-center gap-1.5"><CloudCheck className="size-3.5" aria-hidden="true" />All changes saved</span>
  ) : null;

  const screen = { journey: offerJourney, headingRef: headingRef } as const;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="rounded-full border border-border bg-muted px-3 py-1 font-medium">{privateOfferStatus(statusOffer)}</span>
      {dirty ? <span className="text-muted-foreground">Unsaved changes</span> : null}
    </div>
    {versionChanged ? <div role="alert" className="space-y-2 rounded-lg border border-status-warning-border bg-status-warning-surface p-3 text-sm text-status-warning-text"><p>This offer changed. Your draft text is still here. Load the current version before saving or submitting.</p><Button type="button" variant="outline" className="min-h-11" onClick={() => window.location.reload()}>Load latest version</Button></div> : null}
    {detail.history.find((event) => event.action === "reject")?.reason ? <p className="rounded-xl border border-border bg-muted p-4 text-sm">Previous admin correction: {detail.history.find((event) => event.action === "reject")?.reason}</p> : null}

    <div ref={containerRef} className="workspace-editor scroll-mt-20 overflow-clip rounded-[var(--radius-panel)] border border-border bg-panel shadow-[var(--elevation-1)]">
      <form noValidate onSubmit={(event) => { event.preventDefault(); if (step !== "review") void advance(stepIssues(step, { values, areaId, presentation }), () => dirty && !blocked && !versionChanged ? mutate("save") : Promise.resolve(true)); }}>
        <div className="border-b border-border px-3 py-4 sm:px-7 sm:py-5">
          <WizardProgress journey={offerJourney} current={step} reachable={reachable} onSelectStep={goTo} />
        </div>

        <div className="px-4 py-8 sm:px-7 sm:py-10">
          <div aria-live="polite" role="status" className={message && !message.startsWith("Private draft saved") ? "mx-auto mb-6 max-w-2xl rounded-xl border border-border bg-muted px-4 py-3 text-sm font-medium text-forest" : "sr-only"}>{message}</div>
          {error ? <div role="alert" className="mx-auto mb-6 max-w-2xl space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive"><p>{error}</p>{nextPath ? <Link href={nextPath} className="underline">Continue to your account</Link> : null}</div> : null}
          {blocked ? <div className="mx-auto mb-6 max-w-2xl space-y-3 rounded-xl border border-border bg-muted p-4 text-sm"><p>Copy any unsaved text you need to keep. Loading the latest version replaces these answers; it never saves your current text over another edit.</p><Button type="button" variant="outline" className="min-h-11" onClick={() => window.location.reload()}>Load latest version</Button></div> : null}

          <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
            {/* ─── Offer ─── */}
            <StepScreen {...screen} id="offer" active={step === "offer"} title="What's the offer?" description="Shoppers see the title first, then what they get.">
              <div className="space-y-6">
                <TextAnswer id="offer-title" label={labels.title} size="lg" value={values.title} maxLength={160} placeholder="e.g. 2-for-1 on all coffees" hint="Short and specific. Lead with the deal." onChange={(title) => change({ title })} error={issues["offer-title"]} />
                <TextAnswer id="offer-benefit" label={labels.benefit} multiline value={values.benefit} maxLength={500} placeholder="e.g. Buy any large coffee and get a second one free." hint="One or two sentences in plain words." onChange={(benefit) => change({ benefit })} error={issues["offer-benefit"]} />
              </div>
            </StepScreen>

            <StepScreen {...screen} id="terms" active={step === "terms"} title="Any conditions?" description="Tap the ones that apply, then add anything else. Shoppers see these exactly as written.">
              <div className="space-y-6">
                <QuickLines legend="Common conditions" lines={commonTerms} value={values.terms} onChange={(terms) => change({ terms })} />
                <TextAnswer id="offer-terms" label={labels.terms} multiline value={values.terms} maxLength={4000} placeholder="e.g. Valid at the Rosebank branch only." onChange={(terms) => change({ terms })} error={issues["offer-terms"]} />
              </div>
            </StepScreen>

            <StepScreen {...screen} id="dates" active={step === "dates"} title="When does it run?" description="Pick a start and how long it lasts, or set exact times.">
              <ScheduleAnswer idPrefix="offer" startsAt={values.startsAt} endsAt={values.endsAt} lengths={offerLengths} startLabel="Starts" lengthLegend="Runs for" endLabel="Or pick when it ends" onChange={(schedule) => change(schedule)}
                error={issues.startsAt ? { field: "startsAt", message: issues.startsAt } : issues.endsAt ? { field: "endsAt", message: issues.endsAt } : null} />
            </StepScreen>

            <StepScreen {...screen} id="price" active={step === "price"} eyebrow="Offer · Optional" title="Show a price?" description="Add the special price, and the usual price to show the saving. Leave both blank to skip.">
              <DealPriceFields hideLegend value={presentation} disabled={locked} onChange={value => { setPresentation(value); setDirty(true); }} />
              <FieldError name="price" message={issues.price} />
            </StepScreen>

            {/* ─── Shop ─── */}
            <StepScreen {...screen} id="shop" active={step === "shop"} title="Which shop is it at?" description="The name shoppers will look for, and the area it's in.">
              <div className="space-y-6">
                <TextAnswer id="offer-shopName" label={labels.shopName} value={values.shopName} maxLength={160} placeholder="e.g. Bean There Coffee, Rosebank" onChange={(shopName) => change({ shopName })} error={issues["offer-shopName"]} />
                <div>
                  <p className="text-sm font-semibold text-ink">Town or suburb</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">Shoppers browsing this area will see the offer.</p>
                  <LocationSelector className="mt-2" idPrefix="offer-place" searchUrl="/api/private/offers/places" selectedLocation={placeLabel} onSelect={(place) => { setAreaId(place.id); setPlaceLabel(`${place.label}, ${place.secondaryLabel}`); setDirty(true); }} />
                  <FieldError name="area" message={issues.area} />
                </div>
              </div>
            </StepScreen>

            <StepScreen {...screen} id="spot" active={step === "spot"} width="wide" title="Where exactly is the shop?" description="Search the street address, then drag the pin onto the shop's entrance.">
              <SpotAnswer idPrefix="offer" mapApiKey={mapApiKey} value={values} onChange={(spot) => change(spot)} error={issues.spot} />
            </StepScreen>

            {/* ─── Photos ─── */}
            <StepScreen {...screen} id="photos" active={step === "photos"} width="wide" title="Add photos" description="Add 1 to 10 photos. The first one is the cover shoppers see on cards.">
              <MediaFields hideLegend category={"shopping"} target={offer.id} version={offer.version} value={presentation} disabled={locked} onBusyChange={setPhotoBusy} onChange={value => { setPresentation(value); setDirty(true); }} />
            </StepScreen>

            {/* ─── Submit ─── */}
            <StepScreen {...screen} id="contact" active={step === "contact"} title="How can shoppers reach you?" description="Shoppers can message you on WhatsApp without an account.">
              <div className="space-y-8">
                <ContactFields hideLegend idPrefix="offer-contact" value={contact} consent={contactConsent} disabled={locked} onChange={value => { setContact(value); setDirty(true); }} onConsentChange={value => { setContactConsent(value); setDirty(true); }} />
                <SpecialLinkFields value={values} disabled={locked} onChange={links => change(links)} />
              </div>
            </StepScreen>
          </fieldset>

          <StepScreen {...screen} id="review" active={step === "review"} width="wide" eyebrow={overview ? "Overview" : undefined}
            title={overview ? "Your offer" : "Review and submit"}
            description={overview
              ? "Choose a section to change it. Changes need a fresh admin confirmation before they appear publicly."
              : blockers ? `${blockers} ${blockers === 1 ? "thing needs" : "things need"} finishing before you can submit.` : "Everything is in. Confirm you may list this offer, then submit it for admin confirmation."}>
            <div className="space-y-6">
              <ReviewCards items={reviewItems} onEdit={goTo} disabled={pending} />

              {!submitted ? <label className="flex items-start gap-3 rounded-2xl border border-border bg-panel p-4 text-sm shadow-[var(--shadow-control)]">
                <input type="checkbox" className="mt-1 size-5 shrink-0 accent-selection" checked={permissionConfirmed} disabled={locked || dirty} onChange={(event) => setPermissionConfirmed(event.target.checked)} />
                <span>{OFFER_PERMISSION_STATEMENT}<span className="mt-1 block text-xs text-muted-foreground">{dirty ? "Save your changes first, then confirm for the saved version." : "Confirm for this saved version. An admin will check separate permission evidence before publication."}</span></span>
              </label> : <p className="rounded-2xl border border-border bg-muted/40 p-4 text-sm">Submitted for admin confirmation. You’ll get a notification once it’s checked. This offer is not public yet.</p>}

              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={!ready || pending} onClick={() => { if (preview) { setPreview(null); return; } if (formDraft) { setPreview(formDraft); setError(""); } else { try { formOfferDraft(values, areaId, contact, contactConsent, presentation); } catch (caught) { setError(offerFormError(caught)); } } }}>
                  <Eye className="size-4" aria-hidden="true" />{preview ? "Hide preview" : "Preview draft"}
                </Button>
              </div>
              {preview ? <section aria-label="Private draft preview" className="space-y-4 rounded-2xl border border-border p-4 sm:p-5"><h3 className="text-lg font-semibold">Private draft preview</h3><p className="text-sm text-muted-foreground">{placeLabel || "No place selected"}. This preview does not publish the offer.</p><MediaReviewPreview category={"shopping"} target={offer.id} content={preview} /><OfferPreview draft={preview} /></section> : null}

              {!offer.withdrawnAt && (submitted || statusOffer.publication) ? <section className="space-y-3 border-t border-border pt-5">
                <h3 className="text-base font-semibold">Withdraw offer</h3>
                <p className="text-sm text-muted-foreground">Cancel the pending review. Your draft stays here for a fresh submission.</p>
                {confirmWithdrawal
                  ? <div className="flex flex-wrap gap-3"><Button type="button" variant="destructive" className="min-h-11" disabled={locked} onClick={() => void mutate("withdraw")}>Confirm withdrawal</Button><Button type="button" variant="outline" className="min-h-11" disabled={pending} onClick={() => setConfirmWithdrawal(false)}>Keep offer</Button></div>
                  : <Button type="button" variant="outline" className="min-h-11" disabled={locked} onClick={() => setConfirmWithdrawal(true)}>Withdraw offer</Button>}
              </section> : null}
            </div>
          </StepScreen>
        </div>

        <WizardFooter
          back={isFirst
            ? <Button variant="ghost" size="lg" render={<Link href="/post/offers" />} nativeButton={false} className="rounded-full px-4">Your offers</Button>
            : <Button type="button" variant="outline" size="lg" onClick={() => goTo(offerSteps[stepNumber - 1] ?? step)} disabled={pending} className="rounded-full pl-3 pr-4"><ChevronLeft aria-hidden="true" />Back</Button>}
          status={saveStatus}
          actions={<>
            {step !== "review" || dirty ? <Button type="button" variant="ghost" size="lg" onClick={() => void mutate("save")} disabled={locked} className="rounded-full px-3 sm:px-4">Save draft</Button> : null}
            {step === "review"
              ? <Button type="button" size="lg" disabled={!canSubmit} onClick={() => void mutate("submit")} className="rounded-full px-5">{pending ? "Please wait…" : "Submit for confirmation"}</Button>
              : <Button type="submit" size="lg" disabled={pending || photoBusy || !ready} className="rounded-full px-5">
                {pending ? "Saving…" : step === "price" && presentation.priceCents === undefined && presentation.originalPriceCents === undefined ? "Skip" : "Continue"}<ChevronRight aria-hidden="true" />
              </Button>}
          </>}
        />
      </form>
    </div>
  </div>;
}
