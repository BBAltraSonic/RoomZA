import type { DerivedJourney, JourneyStepId } from "@/features/applications/journey";
import type { Database } from "@/lib/supabase/types";

type ApplicationStatus = Database["public"]["Enums"]["application_status"];

/**
 * Real signals behind a conversation's journey that decide which steps a
 * person can still act on. Everything here comes from the application row,
 * its documents and its viewings.
 */
export type ConversationJourneyFacts = {
  status: ApplicationStatus;
  details: {
    fullName: string;
    income: number;
    employmentStatus: string;
    moveInDate: string;
    householdSize: number;
  };
  documentTypes: string[];
  openOfferCount: number;
  /** The booked viewing, when one exists, so a landlord can mark it done afterwards. */
  bookedViewing: { id: string; startsAt: string | null } | null;
};

export type ChatDraftKind =
  | "remind_review"
  | "remind_decision"
  | "ask_viewing_times"
  | "remind_viewing_done"
  | "invite_apply"
  | "request_documents";

export type StepAction =
  | { kind: "apply" }
  | { kind: "edit_details" }
  | { kind: "documents"; replacing: boolean }
  | { kind: "pick_viewing" }
  | { kind: "propose_viewing"; more: boolean }
  | { kind: "mark_viewed"; viewingId: string }
  | { kind: "set_status"; status: "under_review" | "shortlisted"; label: string }
  | { kind: "decide"; canApprove: boolean }
  | { kind: "draft"; draft: ChatDraftKind; label: string };

/** Step ids used by the inquiry journey, before an application exists. */
export type InquiryStepId = "conversation" | "application" | "review" | "viewing" | "decision";

export type StepActionPlan = Partial<Record<JourneyStepId | InquiryStepId, StepAction[]>>;

/** The drafted messages the journey can place in the composer. People edit them before sending. */
export const CHAT_DRAFTS: Record<ChatDraftKind, string> = {
  remind_review:
    "Hi, just checking in on my application for this home. Is there anything else you need from me?",
  remind_decision:
    "Hi, just checking in. Have you had a chance to decide on my application?",
  ask_viewing_times:
    "Hi, I'd love to view this home. Could you send me a few viewing times?",
  remind_viewing_done:
    "Hi, thanks for the viewing. Could you mark it as done so my application can move forward?",
  invite_apply:
    "Hi, if you're interested in this home you can apply right here. Open Rental journey at the top of this chat and tap Apply now.",
  request_documents:
    "Hi, could you add your ID and latest payslip to your application? Open Rental journey in this chat and tap Add documents.",
};

const EDITABLE_STATUSES = new Set<ApplicationStatus>(["submitted", "under_review", "shortlisted"]);

function viewingHasStarted(startsAt: string | null, now: Date) {
  if (!startsAt) return false;
  const start = new Date(startsAt).getTime();
  return Number.isFinite(start) && start <= now.getTime();
}

/**
 * Decide what each step lets the viewer do next. Renters can edit what they
 * already sent and finish steps that are waiting on them; landlords can move
 * the application along. Steps waiting on the other person offer a drafted
 * reminder instead of leaving the person stuck.
 */
export function planStepActions(input: {
  journey: DerivedJourney | null;
  facts: ConversationJourneyFacts | null;
  isLandlord: boolean;
  hasApplication: boolean;
  now?: Date;
}): StepActionPlan {
  const { journey, facts, isLandlord } = input;
  const now = input.now ?? new Date();

  if (!input.hasApplication) {
    return isLandlord
      ? { application: [{ kind: "draft", draft: "invite_apply", label: "Invite to apply" }] }
      : { application: [{ kind: "apply" }] };
  }

  if (!journey || !facts || journey.outcome === "rejected" || journey.outcome === "withdrawn") return {};

  const plan: StepActionPlan = {};
  const add = (id: JourneyStepId, action: StepAction) => {
    (plan[id] ??= []).push(action);
  };
  const state = (id: JourneyStepId) => journey.steps.find((step) => step.id === id)?.state;
  const done = (id: JourneyStepId) => state(id) === "complete";
  const current = journey.steps[journey.currentStepIndex]?.id;
  const active = EDITABLE_STATUSES.has(facts.status);
  const viewingStarted = Boolean(facts.bookedViewing && viewingHasStarted(facts.bookedViewing.startsAt, now));

  if (isLandlord) {
    if (active && !done("documents")) {
      add("documents", { kind: "draft", draft: "request_documents", label: "Ask for documents" });
    }
    if (facts.status === "submitted") {
      add("reviewing", { kind: "set_status", status: "under_review", label: "Start review" });
    }
    if (facts.status === "submitted" || facts.status === "under_review") {
      add("shortlisted", { kind: "set_status", status: "shortlisted", label: "Shortlist" });
    }
    if (active) {
      add("viewing_scheduled", { kind: "propose_viewing", more: done("viewing_scheduled") || facts.openOfferCount > 0 });
    }
    if (facts.bookedViewing && !done("viewing_completed") && viewingStarted) {
      add("viewing_completed", { kind: "mark_viewed", viewingId: facts.bookedViewing.id });
    }
    if (active) add("approved", { kind: "decide", canApprove: facts.status === "shortlisted" });
    return plan;
  }

  if (active) {
    add("submitted", { kind: "edit_details" });
    add("documents", { kind: "documents", replacing: done("documents") });
  }
  if (active && !done("viewing_scheduled") && facts.openOfferCount > 0) {
    add("viewing_scheduled", { kind: "pick_viewing" });
  }

  // Waiting on the landlord: offer a reminder the renter can edit before sending.
  if (journey.outcome === "active" && current) {
    if (current === "reviewing" || current === "shortlisted") {
      add(current, { kind: "draft", draft: "remind_review", label: "Draft a reminder" });
    } else if (current === "viewing_scheduled" && facts.openOfferCount === 0) {
      add(current, { kind: "draft", draft: "ask_viewing_times", label: "Ask for viewing times" });
    } else if (current === "viewing_completed" && viewingStarted) {
      add(current, { kind: "draft", draft: "remind_viewing_done", label: "Draft a reminder" });
    } else if (current === "approved") {
      add(current, { kind: "draft", draft: "remind_decision", label: "Draft a reminder" });
    }
  }

  return plan;
}
