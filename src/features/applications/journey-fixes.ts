"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { authorizeManagedListing } from "@/features/listings/authorization";
import { getListingManagementScope } from "@/features/listings/management-scope";
import {
  actionFailure,
  actionSuccess,
  fieldErrorFailure,
  type ActionResult,
} from "@/lib/action-result";
import { requirePersona } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

import { validateApplicationDocuments } from "./document-bounds";
import { applicationSchema } from "./schema";

/** Renters can change what they sent until the landlord makes a final decision. */
const EDITABLE_STATUSES = ["submitted", "under_review", "shortlisted"] as const;

const detailsSchema = applicationSchema.omit({ listingId: true }).extend({
  applicationId: z.string().uuid("Invalid application id."),
  moveInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a move-in date."),
});

const applicationIdSchema = z.string().uuid("Invalid application id.");

function revalidateJourney(listingId?: string) {
  revalidatePath("/messages/[id]", "page");
  revalidatePath("/applications");
  if (listingId) revalidatePath(`/dashboard/listings/${listingId}/applicants`);
  revalidatePath("/dashboard/applicants");
}

/** Lets a renter correct the details on an application that is still open. */
export async function updateApplicationDetails(formData: FormData): Promise<ActionResult> {
  const parsed = detailsSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return fieldErrorFailure(parsed.error.flatten().fieldErrors, "Check the highlighted fields.");
  }

  const { user } = await requirePersona("renter");
  const supabase = await createClient();
  const { applicationId, fullName, income, employmentStatus, moveInDate, householdSize } = parsed.data;

  const { data, error } = await supabase
    .from("applications")
    .update({
      full_name: fullName,
      income,
      employment_status: employmentStatus,
      move_in_date: moveInDate,
      household_size: householdSize,
      updated_at: new Date().toISOString(),
    })
    .eq("id", applicationId)
    .eq("renter_id", user.id)
    .in("status", [...EDITABLE_STATUSES])
    .select("id, listing_id")
    .maybeSingle();

  if (error) {
    logger.error("Failed to update application details", { userId: user.id, applicationId, error });
    return actionFailure("Your changes were not saved. Try again.");
  }
  if (!data) {
    return actionFailure("This application can no longer be edited because the landlord has made a decision.");
  }

  revalidateJourney(data.listing_id);
  return actionSuccess(undefined);
}

/**
 * Adds an ID and/or payslip to an application after it was submitted. A new
 * file replaces the earlier file of the same type, so the landlord always
 * sees the latest one.
 */
export async function addApplicationDocuments(formData: FormData): Promise<ActionResult> {
  const parsedId = applicationIdSchema.safeParse(formData.get("applicationId"));
  if (!parsedId.success) return actionFailure("Invalid application id.");
  const applicationId = parsedId.data;

  const provided = [
    { type: "id" as const, field: "idDocument", file: formData.get("idDocument") },
    { type: "payslip" as const, field: "payslipDocument", file: formData.get("payslipDocument") },
  ].filter((document): document is { type: "id" | "payslip"; field: string; file: File } =>
    document.file instanceof File && document.file.size > 0,
  );

  if (provided.length === 0) {
    return fieldErrorFailure({ _form: ["Choose at least one document to upload."] }, "Choose at least one document to upload.");
  }
  const validation = validateApplicationDocuments(provided.map(({ field, file }) => ({ field, file })));
  if (!validation.valid) return fieldErrorFailure(validation.fieldErrors, "Check the highlighted documents.");

  const { user } = await requirePersona("renter");
  const supabase = await createClient();

  const { data: application } = await supabase
    .from("applications")
    .select("id, listing_id, documents(id, type, path)")
    .eq("id", applicationId)
    .eq("renter_id", user.id)
    .in("status", [...EDITABLE_STATUSES])
    .maybeSingle();
  if (!application) {
    return actionFailure("Documents can no longer be added because the landlord has made a decision.");
  }

  const uploadedPaths: string[] = [];
  const rows = [];
  for (const document of provided) {
    const ext = document.file.type === "application/pdf" ? "pdf" : document.file.type === "image/png" ? "png" : "jpg";
    const path = `${user.id}/${applicationId}/${document.type}-${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("application-documents")
      .upload(path, document.file, { contentType: document.file.type });
    if (uploadError) {
      if (uploadedPaths.length) await supabase.storage.from("application-documents").remove(uploadedPaths);
      logger.error("Failed to upload added application document", { userId: user.id, applicationId, error: uploadError });
      return actionFailure("Your document could not be uploaded. Check your connection and try again.");
    }
    uploadedPaths.push(path);
    rows.push({
      application_id: applicationId,
      type: document.type,
      bucket: "application-documents",
      path,
      file_url: path,
      mime_type: document.file.type,
      byte_size: document.file.size,
      uploaded_by: user.id,
    });
  }

  const { error: insertError } = await supabase.from("documents").insert(rows);
  if (insertError) {
    await supabase.storage.from("application-documents").remove(uploadedPaths);
    logger.error("Failed to record added application documents", { userId: user.id, applicationId, error: insertError });
    return actionFailure("Your document could not be saved. Try again.");
  }

  // Retire the files these uploads replace. A failure here leaves both
  // versions visible, which is safe, so it is logged rather than reported.
  const replacedTypes = new Set(provided.map((document) => document.type));
  const previous = ((application.documents ?? []) as { id: string; type: string; path: string | null }[])
    .filter((document) => replacedTypes.has(document.type as "id" | "payslip"));
  if (previous.length) {
    const { error: deleteError } = await supabase
      .from("documents")
      .delete()
      .in("id", previous.map((document) => document.id));
    if (deleteError) {
      logger.warn("Could not retire replaced application documents", { userId: user.id, applicationId, error: deleteError });
    } else {
      const paths = previous.map((document) => document.path).filter((path): path is string => Boolean(path));
      if (paths.length) await supabase.storage.from("application-documents").remove(paths);
    }
  }

  revalidateJourney(application.listing_id);
  return actionSuccess(undefined);
}

/** Lets the landlord record that a booked viewing took place, once its start time has passed. */
export async function markViewingCompleted(applicationId: string, viewingId: string): Promise<ActionResult> {
  const parsed = z.object({ applicationId: applicationIdSchema, viewingId: z.string().uuid() })
    .safeParse({ applicationId, viewingId });
  if (!parsed.success) return actionFailure("Invalid viewing.");

  const { user } = await requirePersona("landlord");
  const [supabase, scope] = await Promise.all([createClient(), getListingManagementScope()]);

  const { data: application } = await supabase
    .from("applications")
    .select("id, listing_id, listing:listings!inner(landlord_id, organization_id)")
    .eq("id", parsed.data.applicationId)
    .maybeSingle();
  const listing = application?.listing as unknown as { landlord_id: string; organization_id: string | null } | null;
  const management = authorizeManagedListing({
    ownerId: listing?.landlord_id,
    organizationId: listing?.organization_id,
    userId: user.id,
    managedOrganizationId: scope.managedOrganizationId,
  });
  if (!application || !management.allowed) return actionFailure("Access denied");

  const { data: viewing } = await supabase
    .from("viewings")
    .select("id, status, slot:viewing_slots(start_time)")
    .eq("id", parsed.data.viewingId)
    .eq("application_id", parsed.data.applicationId)
    .maybeSingle();
  const slot = Array.isArray(viewing?.slot) ? viewing?.slot[0] : viewing?.slot;
  if (!viewing || viewing.status !== "booked") {
    return actionFailure("This viewing is no longer booked.");
  }
  if (!slot?.start_time || new Date(slot.start_time).getTime() > Date.now()) {
    return actionFailure("You can mark the viewing as done once it has started.");
  }

  const { data: updated, error } = await supabase
    .from("viewings")
    .update({ status: "completed" })
    .eq("id", viewing.id)
    .eq("status", "booked")
    .select("id")
    .maybeSingle();
  if (error || !updated) {
    logger.error("Failed to mark viewing completed", { userId: user.id, viewingId: viewing.id, error });
    return actionFailure("The viewing could not be updated. Try again.");
  }

  revalidateJourney(application.listing_id);
  return actionSuccess(undefined);
}
