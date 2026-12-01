"use server";

import { deriveJourney, type DerivedJourney } from "@/features/applications/journey";
import type { RenterApplicationListItem } from "@/features/applications/application-types";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

import type { ConversationJourneyFacts } from "./journey-step-plan";

const applicationIdSchema = z.string().uuid();
const conversationIdSchema = z.string().uuid();

export type ConversationJourneyState = {
  journey: DerivedJourney;
  facts: ConversationJourneyFacts;
};

type JourneyRow = RenterApplicationListItem & {
  full_name: string;
  income: number;
  employment_status: string;
  move_in_date: string;
  household_size: number;
};

function firstOf<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function factsFrom(row: JourneyRow): ConversationJourneyFacts {
  const viewings = Array.isArray(row.viewings) ? row.viewings : [];
  const booked = viewings.find((viewing) => viewing.status === "booked");
  const offers = Array.isArray(row.viewing_slot_offers) ? row.viewing_slot_offers : [];
  return {
    status: row.status as ConversationJourneyFacts["status"],
    details: {
      fullName: row.full_name,
      income: Number(row.income),
      employmentStatus: row.employment_status,
      moveInDate: row.move_in_date,
      householdSize: row.household_size,
    },
    documentTypes: (row.documents ?? []).map((document) => document.type),
    openOfferCount: offers.filter((offer) => {
      const slot = firstOf(offer.slot);
      return Boolean(slot && !slot.is_booked);
    }).length,
    bookedViewing: booked
      ? { id: booked.id, startsAt: firstOf(booked.slot)?.start_time ?? null }
      : null,
  };
}

/**
 * Loads the application attached to a conversation and derives the same
 * progress model used by the renter Journey page, plus the facts that decide
 * which steps the viewer can act on. Application RLS permits only the renter
 * and the landlord who owns the listing to read this data.
 */
export async function getConversationJourney(applicationId: string): Promise<ConversationJourneyState | null> {
  const parsedId = applicationIdSchema.safeParse(applicationId);
  if (!parsedId.success) return null;

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;

  const { data, error } = await supabase
    .from("applications")
    .select(`
      id, status, created_at, updated_at, listing_id,
      full_name, income, employment_status, move_in_date, household_size,
      listing:listings(title, address, price),
      documents(id, type),
      conversations(id),
      viewings(id, status, meeting_join_url, meeting_room_id, meeting_starts_at, meeting_ends_at, slot:viewing_slots(id, start_time, end_time, mode)),
      viewing_slot_offers(id, slot:viewing_slots(id, start_time, end_time, is_booked, mode))
    `)
    .eq("id", parsedId.data)
    .maybeSingle();

  if (error) {
    logger.error("Failed to load conversation journey", {
      applicationId: parsedId.data,
      userId: userData.user.id,
      error: error.message,
    });
    return null;
  }

  if (!data) return null;
  const row = data as unknown as JourneyRow;
  return { journey: deriveJourney(row), facts: factsFrom(row) };
}

/**
 * A chat that began as an inquiry is not told when the renter later applies,
 * which left its journey stuck on "Apply for this home". Link it to the
 * renter's active application for the same home. Only an application that
 * matches the conversation's own listing and renter can be linked, and RLS
 * limits the update to the conversation's two participants.
 */
export async function linkConversationApplication(conversationId: string): Promise<string | null> {
  const parsedId = conversationIdSchema.safeParse(conversationId);
  if (!parsedId.success) return null;

  const supabase = await createClient();
  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, listing_id, renter_id, application_id")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (!conversation) return null;
  if (conversation.application_id) return conversation.application_id;

  const { data: application } = await supabase
    .from("applications")
    .select("id")
    .eq("listing_id", conversation.listing_id)
    .eq("renter_id", conversation.renter_id)
    .in("status", ["submitted", "under_review", "shortlisted", "approved"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!application) return null;

  const { error } = await supabase
    .from("conversations")
    .update({ type: "application", application_id: application.id })
    .eq("id", conversation.id)
    .is("application_id", null);

  if (error) {
    logger.warn("Could not link conversation to application", {
      conversationId: conversation.id,
      applicationId: application.id,
      errorCode: error.code,
    });
    return null;
  }
  return application.id;
}
