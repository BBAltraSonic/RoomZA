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
  ReviewCards, ScheduleAnswer, SpotAnswer, TextAnswer, describeSast, eventLengths, placeLengths, scheduleIssue, spotIssue, useSpecialWizard, type SpecialReviewItem,
} from "@/features/discovery/special-wizard";
import { useWorkspaceReady } from "@/features/offers/use-workspace-ready";
import { formatEntryTimeSast, parseEntrySubmission, type EntryCategory, type EntryDraft } from "./schema";
import { entryDraftFormValues, entryFormError, formEntryDraft, type EntryFormValues } from "./entry-draft-form";
import type { EntryWorkspaceDetail } from "./workspace-data";
import { requestEntryWorkspace } from "./workspace-request";
import type { EntryIntakeCommand } from "./intake-contract";
import { EntryPermissionConfirmation } from "./entry-permission-confirmation";

const labels: Record<keyof EntryFormValues, string> = {
  visitUrl: "Visit link", bookingUrl: "Booking link", title: "Entry title", description: "Description", venueName: "Venue name", address: "Street address",
  latitude: "Venue latitude", longitude: "Venue longitude", startsAt: "Starts at (SAST)", endsAt: "Ends at (SAST)",
};

const entryJourney = {
  label: "Listing progress",
  phases: [
    { id: "about", label: "About" },
    { id: "venue", label: "Venue" },
    { id: "photos", label: "Photos" },
    { id: "submit", label: "Submit" },
  ],
  steps: [
    { id: "about", phase: "about", label: "About" },
    { id: "dates", phase: "about", label: "Dates" },
    { id: "price", phase: "about", label: "Price" },
    { id: "venue", phase: "venue", label: "Venue" },
    { id: "spot", phase: "venue", label: "Exact spot" },
    { id: "photos", phase: "photos", label: "Photos" },
    { id: "contact", phase: "submit", label: "Contact" },
    { id: "review", phase: "submit", label: "Review" },
  ],
} as const satisfies WizardJourney;
type EntryStep = (typeof entryJourney.steps)[number]["id"];
const entrySteps: readonly EntryStep[] = entryJourney.steps.map((step) => step.id);

const copy = {
  tourism: {
    noun: "place", about: "What's the place or experience?", aboutHint: "What people will see, do or get there.", titleExample: "Sunset walk on Lion's Head",
    descriptionExample: "A guided two-hour walk to the summit for sunset, with a stop for photos on the way down.",
    dates: "When can people visit?", datesHint: "Pick when it opens to visitors and how long it stays listed.", lengthLegend: "Listed for", lengths: placeLengths,
    venue: "Where is it?", venueHint: "The venue's name and the area it's in.", venueExample: "Lion's Head trailhead",
  },
  event: {
    noun: "event", about: "What's the event?", aboutHint: "What happens, and who it's for.", titleExample: "Saturday night jazz at the market",
    descriptionExample: "Live local jazz on the terrace from 7pm. Food stalls open, family friendly.",
    dates: "When is it on?", datesHint: "Pick when it starts and how long it runs.", lengthLegend: "Runs for", lengths: eventLengths,
    venue: "Where is it held?", venueHint: "The venue's name and the area it's in.", venueExample: "Neighbourgoods Market",
  },
} as const;

type StepCheck = { values: EntryFormValues; areaId: string | null; presentation: CardDraftPresentation };
/** What stops someone leaving a screen. Photos and contact are flagged on the review instead. */
function stepIssues(step: EntryStep, { values, areaId, presentation }: StepCheck): Record<string, string> {
  const issues: Record<string, string> = {};
  if (step === "about") {
    if (!values.title.trim()) issues["entry-title"] = "Give it a short title.";
    if (!values.description.trim()) issues["entry-description"] = "Describe it in a sentence or two.";
  }
  if (step === "dates") { const issue = scheduleIssue(values.startsAt, values.endsAt); if (issue) issues[issue.field] = issue.message; }
  if (step === "price" && Number.isNaN(presentation.priceCents)) issues.price = "Check the price, or clear both boxes.";
  if (step === "venue") {
    if (!values.venueName.trim()) issues["entry-venueName"] = "Add the venue's name.";
    if (!areaId) issues.area = "Choose the town or suburb it's in.";
  }
  if (step === "spot") { const issue = spotIssue(values); if (issue) issues.spot = issue; }
  return issues;
}

function EntryPreview({ draft }: { draft: EntryDraft }) {
  return <><SpecialLinkPreview value={draft} /><dl className="grid gap-3 text-sm sm:grid-cols-2">
    <div className="sm:col-span-2"><dt>Guest enquiries</dt><dd><ContactActions contact={draft.contactConsent ? draft.publicContact : null} title={draft.title ?? "this listing"} /></dd></div>
    {(["title", "description", "venueName", "address", "latitude", "longitude", "startsAt", "endsAt"] as const).map((key) => <div key={key} className={key === "description" || key === "address" ? "sm:col-span-2" : ""}>
      <dt className="text-muted-foreground">{labels[key]}</dt>
      <dd className="whitespace-pre-wrap break-words font-medium text-ink">{draft[key] === undefined ? "Not added" : key === "startsAt" || key === "endsAt" ? formatEntryTimeSast(draft[key]!) : String(draft[key])}</dd>
    </div>)}
  </dl></>;
}

export function EntryDraftEditor({ detail, category, mapApiKey }: { detail: EntryWorkspaceDetail; category: EntryCategory; mapApiKey?: string }) {
  const router = useRouter();
  const ready = useWorkspaceReady();
  const text = copy[category];
  const [entry, setEntry] = useState(detail.entry);
  const [presentation, setPresentation] = useState<CardDraftPresentation>(() => ({ mediaIds: detail.entry.draft.mediaIds, mediaRightsConfirmed: detail.entry.draft.mediaRightsConfirmed, priceCents: detail.entry.draft.priceCents, originalPriceCents: detail.entry.draft.originalPriceCents }));
  const [photoBusy, setPhotoBusy] = useState(false);
  const [contact, setContact] = useState(detail.entry.draft.publicContact ?? {});
  const [contactConsent, setContactConsent] = useState(detail.entry.draft.contactConsent ?? false);
  const [areaId, setAreaId] = useState<string | null>(detail.entry.draft.areaId ?? null);
  const [placeLabel, setPlaceLabel] = useState(detail.placeLabel);
  const [savedThisVisit, setSavedThisVisit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [nextPath, setNextPath] = useState<string>();
  const [preview, setPreview] = useState<EntryDraft | null>(null);
  const [confirmWithdrawal, setConfirmWithdrawal] = useState(false);
  const busyRef = useRef(false);
  const submissionId = useRef<string | null>(null);
  const versionChanged = detail.entry.version > entry.version;
  const locked = photoBusy || !ready || busy || blocked || versionChanged;
  const needsContact = !entry.guestContactExempt || Object.keys(contact).length > 0;

  // Drafts reopen where they were left. Submitted or published entries open on the overview.
  const [initialStep] = useState<EntryStep>(() => {
    const current = detail.entry;
    if (current.pendingRevisionId || current.withdrawnAt || (detail.publication && detail.publication.state !== "private")) return "review";
    const check = { values: entryDraftFormValues(current.draft), areaId: current.draft.areaId ?? null, presentation: { priceCents: current.draft.priceCents } };
    const unfinished = entrySteps.find((step) => Object.keys(stepIssues(step, check)).length > 0);
    if (unfinished) return unfinished;
    if (!current.draft.mediaIds?.length) return "photos";
    if ((!current.guestContactExempt || Object.keys(current.draft.publicContact ?? {}).length) && !(current.draft.contactConsent && current.draft.publicContact?.whatsapp)) return "contact";
    return "review";
  });
  const { step, index: stepNumber, reachable, isFirst, goTo, advance, containerRef, headingRef, values, change, dirty, setDirty, showProblems } =
    useSpecialWizard(entrySteps, initialStep, () => entryDraftFormValues(detail.entry.draft), () => setError(""));
  const issues = showProblems ? stepIssues(step, { values, areaId, presentation }) : {};

  async function mutate(kind: "save" | "submit" | "withdraw"): Promise<boolean> {
    if (busyRef.current || blocked || versionChanged) return false;
    busyRef.current = true; setBusy(true); setError(""); setMessage(""); setNextPath(undefined);
    try {
      let draft = entry.draft;
      let command: EntryIntakeCommand;
      if (kind === "save") {
        draft = formEntryDraft(values, areaId, contact, contactConsent, presentation);
        command = { command: "save", entryId: entry.id, category, expectedVersion: entry.version, draft };
      } else if (kind === "submit") {
        if (dirty) throw new Error("Save your changes before submitting.");
        if (!entry.guestContactExempt || Object.keys(entry.draft.publicContact ?? {}).length) requirePublicContact(entry.draft.publicContact, entry.draft.contactConsent);
        parseEntrySubmission(entry.draft, Date.now());
        submissionId.current ??= crypto.randomUUID();
        command = { command: "submit", entryId: entry.id, category, expectedVersion: entry.version, revisionId: submissionId.current };
      } else command = { command: "withdraw", entryId: entry.id, category, expectedVersion: entry.version };
      const result = await requestEntryWorkspace(command);
      if (!result.ok) {
        setError(result.message); setNextPath(result.nextPath);
        if (result.status === 409 || result.status === 401 || result.status === 403) setBlocked(true);
        return false;
      }
      setEntry((previous) => ({ ...previous, version: result.data.version, pendingRevisionId: result.data.pendingRevisionId,
        draft, withdrawnAt: kind === "withdraw" ? new Date().toISOString() : kind === "submit" ? null : previous.withdrawnAt }));
      if (kind === "save") { setDirty(false); setSavedThisVisit(true); submissionId.current = null; }
      if (kind === "withdraw") setConfirmWithdrawal(false);
      setMessage(kind === "save" ? "Private draft saved." : kind === "submit" ? "Submitted for admin review. This entry is not public." : "Entry withdrawn. The pending review was cancelled.");
      router.refresh();
      return true;
    } catch (caught) { setError(entryFormError(caught)); return false; }
    finally { busyRef.current = false; setBusy(false); }
  }

  const photoCount = presentation.mediaIds?.length ?? 0;
  const contactIssue = !needsContact ? null : !contact.whatsapp?.trim() ? "Add a WhatsApp number guests can message." : !contactConsent ? "Confirm you may publish this number." : null;
  const reviewItems: SpecialReviewItem<EntryStep>[] = [
    { step: "about", label: category === "event" ? "Event" : "Place", summary: values.title.trim() ? `${values.title.trim()}${values.description.trim() ? `\n${values.description.trim()}` : ""}` : "Not added", issue: !values.title.trim() || !values.description.trim() ? "Add the title and description." : null },
    { step: "dates", label: "Dates", summary: values.startsAt && values.endsAt ? `${describeSast(values.startsAt)} until ${describeSast(values.endsAt)}` : "Not set", issue: scheduleIssue(values.startsAt, values.endsAt)?.message ?? null },
    { step: "price", label: "Price", summary: presentation.priceCents !== undefined && !Number.isNaN(presentation.priceCents) ? `${formatDealPrice(presentation.priceCents)}${presentation.originalPriceCents !== undefined ? ` (was ${formatDealPrice(presentation.originalPriceCents)})` : ""}` : "No price shown", note: presentation.priceCents === undefined ? "Optional" : null, issue: Number.isNaN(presentation.priceCents) ? "Check the price." : null },
    { step: "venue", label: "Venue", summary: [values.venueName.trim(), placeLabel].filter(Boolean).join(" · ") || "Not added", issue: !values.venueName.trim() || !areaId ? "Add the venue name and its town or suburb." : null },
    { step: "spot", label: "Exact spot", summary: values.address.trim() || "Not added", issue: spotIssue(values) },
    { step: "photos", label: "Photos", summary: photoCount ? `${photoCount} ${photoCount === 1 ? "photo" : "photos"}` : "No photos yet", issue: !photoCount ? "Add at least one photo." : !presentation.mediaRightsConfirmed ? "Confirm you may publish these photos." : null },
    { step: "contact", label: "Contact", summary: contact.whatsapp?.trim() ? `WhatsApp ${contact.whatsapp.trim()}` : needsContact ? "Not added" : "Not needed", issue: contactIssue, note: values.visitUrl?.trim() || values.bookingUrl?.trim() ? "Links added" : null },
  ];
  const blockers = reviewItems.filter((item) => item.issue).length;
  const submitted = Boolean(entry.pendingRevisionId);
  const overview = submitted || Boolean(detail.publication && detail.publication.state !== "private");
  const canSubmit = !locked && !dirty && !submitted;

  const saveStatus = busy ? "Saving…" : dirty ? null : savedThisVisit ? (
    <span className="inline-flex items-center gap-1.5"><CloudCheck className="size-3.5" aria-hidden="true" />All changes saved</span>
  ) : null;
  const screen = { journey: entryJourney, headingRef: headingRef } as const;
  const listHref = `/post/entries/${category}`;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center gap-3 text-sm"><span className="rounded-full border border-border bg-muted px-3 py-1 font-medium">{entry.withdrawnAt ? "Withdrawn" : entry.pendingRevisionId ? "Awaiting admin review" : "Private draft"}</span>{dirty ? <span className="text-muted-foreground">Unsaved changes</span> : null}</div>
    {versionChanged ? <div role="alert" className="space-y-2 rounded-lg border border-status-warning-border bg-status-warning-surface p-3 text-sm text-status-warning-text"><p>This entry changed. Your draft text is still here. Load the current version before saving or submitting.</p><Button type="button" variant="outline" className="min-h-11" onClick={() => window.location.reload()}>Load latest version</Button></div> : null}

    <div ref={containerRef} className="workspace-editor scroll-mt-20 overflow-clip rounded-[var(--radius-panel)] border border-border bg-panel shadow-[var(--elevation-1)]">
      <form noValidate onSubmit={(event) => { event.preventDefault(); if (step !== "review") void advance(stepIssues(step, { values, areaId, presentation }), () => dirty && !blocked && !versionChanged ? mutate("save") : Promise.resolve(true)); }}>
        <div className="border-b border-border px-3 py-4 sm:px-7 sm:py-5">
          <WizardProgress journey={entryJourney} current={step} reachable={reachable} onSelectStep={goTo} />
        </div>

        <div className="px-4 py-8 sm:px-7 sm:py-10">
          <div aria-live="polite" role="status" className={message && !message.startsWith("Private draft saved") ? "mx-auto mb-6 max-w-2xl rounded-xl border border-border bg-muted px-4 py-3 text-sm font-medium text-forest" : "sr-only"}>{message}</div>
          {error ? <div role="alert" className="mx-auto mb-6 max-w-2xl space-y-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive"><p>{error}</p>{nextPath ? <Link className="underline" href={nextPath}>Continue to your account</Link> : null}</div> : null}
          {blocked ? <div className="mx-auto mb-6 max-w-2xl space-y-3 rounded-xl border border-border bg-muted p-4 text-sm"><p>Your text is still here. Load the latest version to continue; it will replace these unsaved answers.</p><Button type="button" variant="outline" className="min-h-11" onClick={() => window.location.reload()}>Load latest version</Button></div> : null}

          <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
            {/* ─── About ─── */}
            <StepScreen {...screen} id="about" active={step === "about"} title={text.about} description={text.aboutHint}>
              <div className="space-y-6">
                <TextAnswer id="entry-title" label={labels.title} size="lg" value={values.title} maxLength={160} placeholder={`e.g. ${text.titleExample}`} hint="Short and specific. This is what people see first." onChange={(title) => change({ title })} error={issues["entry-title"]} />
                <TextAnswer id="entry-description" label={labels.description} multiline value={values.description} maxLength={4000} placeholder={`e.g. ${text.descriptionExample}`} onChange={(description) => change({ description })} error={issues["entry-description"]} />
              </div>
            </StepScreen>

            <StepScreen {...screen} id="dates" active={step === "dates"} title={text.dates} description={text.datesHint}>
              <ScheduleAnswer idPrefix={`entry-${category}`} startsAt={values.startsAt} endsAt={values.endsAt} lengths={text.lengths} startLabel="Starts" lengthLegend={text.lengthLegend} endLabel="Or pick when it ends" onChange={(schedule) => change(schedule)}
                error={issues.startsAt ? { field: "startsAt", message: issues.startsAt } : issues.endsAt ? { field: "endsAt", message: issues.endsAt } : null} />
            </StepScreen>

            <StepScreen {...screen} id="price" active={step === "price"} eyebrow="About · Optional" title="Is there a price?" description="Add the ticket or entry price, and the usual price to show a saving. Enter 0 for free, or leave both blank to skip.">
              <DealPriceFields hideLegend value={presentation} disabled={locked} onChange={value => { setPresentation(value); setDirty(true); }} />
              <FieldError name="price" message={issues.price} />
            </StepScreen>

            {/* ─── Venue ─── */}
            <StepScreen {...screen} id="venue" active={step === "venue"} title={text.venue} description={text.venueHint}>
              <div className="space-y-6">
                <TextAnswer id="entry-venueName" label={labels.venueName} value={values.venueName} maxLength={160} placeholder={`e.g. ${text.venueExample}`} onChange={(venueName) => change({ venueName })} error={issues["entry-venueName"]} />
                <div>
                  <p className="text-sm font-semibold text-ink">Town or suburb</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">People browsing this area will see it.</p>
                  <LocationSelector className="mt-2" idPrefix={`entry-place-${category}`} searchUrl="/api/private/offers/places" selectedLocation={placeLabel} onSelect={(place) => { setAreaId(place.id); setPlaceLabel(`${place.label}, ${place.secondaryLabel}`); setDirty(true); }} />
                  <FieldError name="area" message={issues.area} />
                </div>
              </div>
            </StepScreen>

            <StepScreen {...screen} id="spot" active={step === "spot"} width="wide" title="Where exactly?" description="Search the street address, then drag the pin onto the entrance.">
              <SpotAnswer idPrefix={`entry-${category}`} mapApiKey={mapApiKey} value={values} onChange={(spot) => change(spot)} error={issues.spot} />
            </StepScreen>

            {/* ─── Photos ─── */}
            <StepScreen {...screen} id="photos" active={step === "photos"} width="wide" title="Add photos" description="Add 1 to 10 photos. The first one is the cover people see on cards.">
              <MediaFields hideLegend category={category} target={entry.id} version={entry.version} value={presentation} disabled={locked} onBusyChange={setPhotoBusy} onChange={value => { setPresentation(value); setDirty(true); }} />
            </StepScreen>

            {/* ─── Submit ─── */}
            <StepScreen {...screen} id="contact" active={step === "contact"} title="How can guests reach you?" description="Guests can message you on WhatsApp without an account.">
              <div className="space-y-8">
                <ContactFields hideLegend idPrefix="entry-contact" value={contact} consent={contactConsent} disabled={locked} onChange={value => { setContact(value); setDirty(true); }} onConsentChange={value => { setContactConsent(value); setDirty(true); }} />
                <SpecialLinkFields value={values} disabled={locked} onChange={links => change(links)} />
              </div>
            </StepScreen>
          </fieldset>

          <StepScreen {...screen} id="review" active={step === "review"} width="wide" eyebrow={overview ? "Overview" : undefined}
            title={overview ? `Your ${text.noun}` : "Review and submit"}
            description={overview
              ? "Choose a section to change it. Changes are reviewed again before they appear publicly."
              : blockers ? `${blockers} ${blockers === 1 ? "thing needs" : "things need"} finishing before you can submit.` : "Everything is in. Submit it for review; it stays private until it's approved."}>
            <div className="space-y-6">
              <ReviewCards items={reviewItems} onEdit={goTo} disabled={busy} />

              {detail.publication ? <section aria-label="Publication status" className="space-y-2 rounded-2xl border border-border bg-muted/40 p-4"><h3 className="text-base font-semibold">Publication status</h3><p className="text-sm">{detail.publication.state === "available" ? "Approved and available." : detail.publication.state === "scheduled" ? category === "event" ? "Approved Upcoming event; visible until its end time." : "Approved; it will appear when its availability starts." : detail.publication.state === "ended" ? "Ended; hidden from discovery." : detail.publication.state === "unpublished" ? "Unpublished by an administrator." : detail.publication.state === "awaiting_review" ? "Awaiting approval; this revision is private." : detail.publication.state === "withdrawn" ? "Withdrawn; hidden from discovery." : "Private draft."}</p>{detail.publication.correction ? <p className="whitespace-pre-wrap text-sm">Last reviewer feedback: {detail.publication.correction}</p> : null}</section> : null}
              {entry.pendingRevisionId && detail.submission?.id === entry.pendingRevisionId && !blocked && !versionChanged ? <EntryPermissionConfirmation key={entry.pendingRevisionId} entryId={entry.id} category={category} revisionId={entry.pendingRevisionId} version={entry.version} confirmed={detail.publication?.permissionConfirmed ?? false} /> : null}

              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={!ready || busy} onClick={() => { if (preview) { setPreview(null); return; } try { setPreview(formEntryDraft(values, areaId, contact, contactConsent, presentation)); setError(""); } catch (caught) { setError(entryFormError(caught)); } }}>
                  <Eye className="size-4" aria-hidden="true" />{preview ? "Hide preview" : "Preview draft"}
                </Button>
              </div>
              {preview ? <section aria-label="Private entry preview" className="space-y-4 rounded-2xl border border-border p-4 sm:p-5"><h3 className="text-lg font-semibold">Private draft preview</h3><p className="text-sm text-muted-foreground">{placeLabel || "No catalogue place selected"}. Preview does not publish this entry.</p><MediaReviewPreview category={category} target={entry.id} content={preview} /><EntryPreview draft={preview} /></section> : null}

              {!entry.withdrawnAt && overview ? <section className="space-y-3 border-t border-border pt-5">
                <h3 className="text-base font-semibold">Withdraw entry</h3>
                <p className="text-sm text-muted-foreground">Cancel any pending review. Your private draft stays here.</p>
                {confirmWithdrawal
                  ? <div className="flex flex-wrap gap-3"><Button type="button" variant="destructive" className="min-h-11" disabled={locked} onClick={() => void mutate("withdraw")}>Confirm withdrawal</Button><Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmWithdrawal(false)}>Keep entry</Button></div>
                  : <Button type="button" variant="outline" className="min-h-11" disabled={locked} onClick={() => setConfirmWithdrawal(true)}>Withdraw entry</Button>}
              </section> : null}
            </div>
          </StepScreen>
        </div>

        <WizardFooter
          back={isFirst
            ? <Button variant="ghost" size="lg" render={<Link href={listHref} />} nativeButton={false} className="rounded-full px-4">{category === "event" ? "Your events" : "Your places"}</Button>
            : <Button type="button" variant="outline" size="lg" onClick={() => goTo(entrySteps[stepNumber - 1] ?? step)} disabled={busy} className="rounded-full pl-3 pr-4"><ChevronLeft aria-hidden="true" />Back</Button>}
          status={saveStatus}
          actions={<>
            {step !== "review" || dirty ? <Button type="button" variant="ghost" size="lg" onClick={() => void mutate("save")} disabled={locked} className="rounded-full px-3 sm:px-4">Save draft</Button> : null}
            {step === "review"
              ? <Button type="button" size="lg" disabled={!canSubmit} onClick={() => void mutate("submit")} className="rounded-full px-5">{busy ? "Please wait…" : "Submit for review"}</Button>
              : <Button type="submit" size="lg" disabled={busy || photoBusy || !ready} className="rounded-full px-5">
                {busy ? "Saving…" : step === "price" && presentation.priceCents === undefined && presentation.originalPriceCents === undefined ? "Skip" : "Continue"}<ChevronRight aria-hidden="true" />
              </Button>}
          </>}
        />
      </form>
    </div>
  </div>;
}
