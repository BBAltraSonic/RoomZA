import { describe, expect, it } from "vitest";

import type { RenterApplicationListItem } from "@/features/applications/application-types";
import { deriveJourney } from "@/features/applications/journey";

import { planStepActions, type ConversationJourneyFacts } from "./journey-step-plan";

const now = new Date("2026-11-20T10:00:00Z");

function application(overrides: Partial<RenterApplicationListItem> = {}): RenterApplicationListItem {
  return {
    id: "10000000-0000-4000-8000-000000000010",
    status: "submitted",
    created_at: "2026-11-01T08:00:00Z",
    updated_at: "2026-11-10T08:00:00Z",
    listing_id: "10000000-0000-4000-8000-000000000030",
    listing: { title: "Garden flat", address: "1 Test Street", price: 8_000 },
    documents: [],
    conversations: [{ id: "conversation-1" }],
    viewings: [],
    viewing_slot_offers: [],
    ...overrides,
  };
}

function facts(overrides: Partial<ConversationJourneyFacts> = {}): ConversationJourneyFacts {
  return {
    status: "submitted",
    details: { fullName: "Thandi Renter", income: 25_000, employmentStatus: "employed", moveInDate: "2027-01-01", householdSize: 2 },
    documentTypes: [],
    openOfferCount: 0,
    bookedViewing: null,
    ...overrides,
  };
}

function plan(app: RenterApplicationListItem, signals: ConversationJourneyFacts, isLandlord: boolean) {
  return planStepActions({ journey: deriveJourney(app), facts: signals, isLandlord, hasApplication: true, now });
}

describe("planStepActions", () => {
  it("lets a renter apply from an inquiry and a landlord invite them to", () => {
    expect(planStepActions({ journey: null, facts: null, isLandlord: false, hasApplication: false }))
      .toEqual({ application: [{ kind: "apply" }] });
    expect(planStepActions({ journey: null, facts: null, isLandlord: true, hasApplication: false }).application)
      .toEqual([expect.objectContaining({ kind: "draft", draft: "invite_apply" })]);
  });

  it("lets a renter edit what they sent and finish the missing documents step", () => {
    const result = plan(application(), facts(), false);
    expect(result.submitted).toEqual([{ kind: "edit_details" }]);
    expect(result.documents).toEqual([{ kind: "documents", replacing: false }]);
  });

  it("offers a reminder once the renter is waiting on the landlord's review", () => {
    const app = application({ documents: [{ id: "doc", type: "id" }] });
    const result = plan(app, facts({ documentTypes: ["id"] }), false);
    expect(result.documents).toEqual([{ kind: "documents", replacing: true }]);
    expect(result.reviewing).toEqual([expect.objectContaining({ kind: "draft", draft: "remind_review" })]);
  });

  it("sends the renter to pick a viewing when times were offered", () => {
    const app = application({
      status: "shortlisted",
      documents: [{ id: "doc", type: "id" }],
      viewing_slot_offers: [{ id: "offer", slot: { id: "slot", start_time: "2026-11-25T10:00:00Z", end_time: "2026-11-25T11:00:00Z", is_booked: false } }],
    });
    const result = plan(app, facts({ status: "shortlisted", documentTypes: ["id"], openOfferCount: 1 }), false);
    expect(result.viewing_scheduled).toEqual([{ kind: "pick_viewing" }]);
  });

  it("gives the landlord the next status step and asks for missing documents", () => {
    const result = plan(application(), facts(), true);
    expect(result.documents).toEqual([expect.objectContaining({ draft: "request_documents" })]);
    expect(result.reviewing).toEqual([expect.objectContaining({ kind: "set_status", status: "under_review" })]);
    expect(result.shortlisted).toEqual([expect.objectContaining({ kind: "set_status", status: "shortlisted" })]);
    expect(result.approved).toEqual([{ kind: "decide", canApprove: false }]);
  });

  it("lets the landlord approve only a shortlisted application", () => {
    const app = application({ status: "shortlisted", documents: [{ id: "doc", type: "id" }] });
    const result = plan(app, facts({ status: "shortlisted", documentTypes: ["id"] }), true);
    expect(result.approved).toEqual([{ kind: "decide", canApprove: true }]);
    expect(result.reviewing).toBeUndefined();
  });

  it("lets the landlord mark a viewing done only after it started", () => {
    const booked = (start: string) => application({
      status: "shortlisted",
      documents: [{ id: "doc", type: "id" }],
      viewings: [{ id: "viewing-1", status: "booked", meeting_join_url: null, meeting_room_id: null, meeting_starts_at: null, meeting_ends_at: null, slot: { id: "slot", start_time: start, end_time: start } }],
    });
    const past = plan(booked("2026-11-19T10:00:00Z"), facts({ status: "shortlisted", bookedViewing: { id: "viewing-1", startsAt: "2026-11-19T10:00:00Z" } }), true);
    expect(past.viewing_completed).toEqual([{ kind: "mark_viewed", viewingId: "viewing-1" }]);
    const future = plan(booked("2026-11-25T10:00:00Z"), facts({ status: "shortlisted", bookedViewing: { id: "viewing-1", startsAt: "2026-11-25T10:00:00Z" } }), true);
    expect(future.viewing_completed).toBeUndefined();
  });

  it("offers nothing on a closed application", () => {
    const result = plan(application({ status: "rejected" }), facts({ status: "rejected" }), false);
    expect(result).toEqual({});
  });
});
