"use client";

import { useState, useTransition, type FormEvent, type MouseEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarIcon, Check, MessageSquareText, Pencil, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { updateApplicationStatus } from "@/features/applications/actions";
import {
  addApplicationDocuments,
  markViewingCompleted,
  updateApplicationDetails,
} from "@/features/applications/journey-fixes";
import type { ActionResult } from "@/lib/action-result";
import { PendingGlyph } from "@/lib/motion/primitives";

import { draftChatMessage } from "./chat-draft";
import { CHAT_DRAFTS, type ConversationJourneyFacts, type StepAction } from "./journey-step-plan";

// The application and viewing forms are loaded only on chats whose step offers them, so every
// chat does not ship them up front. Until a form arrives its button holds its place, disabled.
const ApplicationModal = dynamic(
  () => import("@/features/applications/application-modal").then((module) => module.ApplicationModal),
  { loading: () => <Button size="sm" disabled>Apply now</Button> },
);
const ProposeViewingModal = dynamic(
  () => import("@/features/viewings/components/propose-viewing-modal").then((module) => module.ProposeViewingModal),
  {
    loading: () => (
      <Button variant="outline" disabled className="h-10 w-full border-forest/30 text-forest sm:h-9 sm:w-auto">
        <CalendarIcon className="size-4" />
        Propose viewings
      </Button>
    ),
  },
);

export type StepActionContext = {
  conversationId: string;
  listingId: string;
  applicationId: string | null;
  facts: ConversationJourneyFacts | null;
};

export function JourneyStepActions({ actions, context }: { actions: StepAction[]; context: StepActionContext }) {
  if (!actions.length) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2">
      {actions.map((action) => (
        <StepActionControl key={actionKey(action)} action={action} context={context} />
      ))}
    </div>
  );
}

function actionKey(action: StepAction) {
  if (action.kind === "draft") return `draft-${action.draft}`;
  if (action.kind === "set_status") return `status-${action.status}`;
  return action.kind;
}

function StepActionControl({ action, context }: { action: StepAction; context: StepActionContext }) {
  const { conversationId, listingId, applicationId, facts } = context;

  switch (action.kind) {
    case "apply":
      return <ApplicationModal listingId={listingId} trigger={<Button size="sm">Apply now</Button>} />;
    case "draft":
      return <DraftAction conversationId={conversationId} text={CHAT_DRAFTS[action.draft]} label={action.label} />;
    case "pick_viewing":
      return (
        <Button size="sm" render={<Link href="/applications" />}>
          Pick a viewing time
        </Button>
      );
    case "propose_viewing":
      return applicationId ? <ProposeViewingModal listingId={listingId} applicantIds={[applicationId]} /> : null;
    case "edit_details":
      return applicationId && facts ? <EditDetailsAction applicationId={applicationId} details={facts.details} /> : null;
    case "documents":
      return applicationId && facts ? (
        <DocumentsAction applicationId={applicationId} replacing={action.replacing} documentTypes={facts.documentTypes} />
      ) : null;
    case "mark_viewed":
      return applicationId ? (
        <ConfirmAction
          trigger="Mark viewing as done"
          title="Mark the viewing as done?"
          description="This records that the viewing took place so the application can move to a decision. You can't undo this."
          confirm="Mark as done"
          success="Viewing marked as done."
          run={() => markViewingCompleted(applicationId, action.viewingId)}
        />
      ) : null;
    case "set_status":
      return applicationId ? (
        <StatusAction applicationId={applicationId} status={action.status} label={action.label} />
      ) : null;
    case "decide":
      return applicationId ? (
        <>
          {action.canApprove ? (
            <ConfirmAction
              trigger="Approve"
              title="Approve this application?"
              description="The renter is told straight away and can move on to the lease and deposit. You can't undo an approval."
              confirm="Approve application"
              success="Application approved. The renter has been told."
              run={() => updateApplicationStatus(applicationId, "approved")}
            />
          ) : null}
          <ConfirmAction
            trigger="Decline"
            variant="destructive"
            title="Decline this application?"
            description="The renter is told straight away and the application closes. You can't undo this."
            confirm="Decline application"
            success="Application declined. The renter has been told."
            run={() => updateApplicationStatus(applicationId, "rejected")}
          />
        </>
      ) : null;
  }
}

function DraftAction({ conversationId, text, label }: { conversationId: string; text: string; label: string }) {
  const [drafted, setDrafted] = useState(false);

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    // On phones the journey sits in a collapsible panel above the chat; close
    // it so the composer with the draft is in view.
    const details = event.currentTarget.closest("details");
    if (details) details.open = false;
    draftChatMessage(conversationId, text);
    setDrafted(true);
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={handleClick}>
        <MessageSquareText data-icon="inline-start" />
        {label}
      </Button>
      <p role="status" className="basis-full text-xs leading-5 text-muted-foreground">
        {drafted
          ? "Added to your message box. Edit it and send when you're ready."
          : "We'll write it in your message box so you can edit it before sending."}
      </p>
    </>
  );
}

function StatusAction({
  applicationId,
  status,
  label,
}: {
  applicationId: string;
  status: "under_review" | "shortlisted";
  label: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    setError(null);
    startTransition(async () => {
      const result = await updateApplicationStatus(applicationId, status);
      if (!result.success) {
        setError(result.error);
        return;
      }
      toast.success(status === "shortlisted" ? "Renter shortlisted. They have been told." : "Review started. The renter has been told.");
      router.refresh();
    });
  };

  return (
    <>
      <Button size="sm" onClick={run} disabled={pending}>
        {pending ? <PendingGlyph label={`${label} in progress`} /> : null}
        {label}
      </Button>
      {error ? <ActionError message={error} /> : null}
    </>
  );
}

function ConfirmAction({
  trigger,
  title,
  description,
  confirm,
  success,
  run,
  variant = "default",
}: {
  trigger: string;
  title: string;
  description: string;
  confirm: string;
  success: string;
  run: () => Promise<ActionResult>;
  variant?: "default" | "destructive";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = () => {
    setError(null);
    startTransition(async () => {
      const result = await run();
      if (!result.success) {
        setError(result.error);
        return;
      }
      setOpen(false);
      toast.success(success);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) { setOpen(next); setError(null); } }}>
      <Button size="sm" variant={variant === "destructive" ? "outline" : "default"} onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <DialogContent className="border-border bg-panel sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-ink">{title}</DialogTitle>
          <DialogDescription className="text-sm leading-6 text-muted-foreground">{description}</DialogDescription>
        </DialogHeader>
        {error ? <ActionError message={error} /> : null}
        <DialogFooter className="mx-0 mb-0 p-0 pt-2">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant={variant} onClick={handleConfirm} disabled={pending}>
            {pending ? <PendingGlyph label="Saving" /> : null}
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDetailsAction({
  applicationId,
  details,
}: {
  applicationId: string;
  details: ConversationJourneyFacts["details"];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("applicationId", applicationId);
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await updateApplicationDetails(formData);
      if (!result.success) {
        setError(result.error);
        setFieldErrors(fieldErrorsOf(result.details));
        return;
      }
      setOpen(false);
      toast.success("Application details updated. The landlord sees the new details straight away.");
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) { setOpen(next); setError(null); setFieldErrors({}); } }}>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil data-icon="inline-start" />
        Edit details
      </Button>
      <DialogContent className="overflow-hidden border-border bg-panel p-0 sm:max-w-[440px]">
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-ink">Edit application details</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Fix anything that changed. The landlord sees the updated details straight away.
            </DialogDescription>
          </DialogHeader>
        </div>
        <form onSubmit={handleSubmit} className="max-h-[70vh] overflow-y-auto p-5 sm:p-6">
          {error ? <ActionError message={error} className="mb-4" /> : null}
          <fieldset disabled={pending} className="min-w-0 space-y-4">
            <Field label="Full legal name" htmlFor="edit-fullName" errors={fieldErrors.fullName}>
              <Input id="edit-fullName" name="fullName" required minLength={2} defaultValue={details.fullName} className="h-11 bg-warm-surface" />
            </Field>
            <Field label="Monthly income (ZAR)" htmlFor="edit-income" errors={fieldErrors.income}>
              <Input id="edit-income" name="income" type="number" min="0" required defaultValue={details.income} className="h-11 bg-warm-surface" />
            </Field>
            <Field label="Employment status" htmlFor="edit-employmentStatus" errors={fieldErrors.employmentStatus}>
              <Select name="employmentStatus" required defaultValue={details.employmentStatus}>
                <SelectTrigger id="edit-employmentStatus" className="h-11 w-full bg-warm-surface">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="employed">Employed</SelectItem>
                  <SelectItem value="self-employed">Self-employed</SelectItem>
                  <SelectItem value="student">Student</SelectItem>
                  <SelectItem value="unemployed">Unemployed</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Move-in date" htmlFor="edit-moveInDate" errors={fieldErrors.moveInDate}>
              <Input id="edit-moveInDate" name="moveInDate" type="date" required defaultValue={details.moveInDate} className="h-11 bg-warm-surface" />
            </Field>
            <Field label="Household size" htmlFor="edit-householdSize" errors={fieldErrors.householdSize}>
              <Input id="edit-householdSize" name="householdSize" type="number" min="1" max="10" required defaultValue={details.householdSize} className="h-11 bg-warm-surface" />
            </Field>
          </fieldset>
          <Button type="submit" disabled={pending} className="mt-6 h-11 w-full">
            {pending ? <PendingGlyph label="Saving changes" /> : null}
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DocumentsAction({
  applicationId,
  replacing,
  documentTypes,
}: {
  applicationId: string;
  replacing: boolean;
  documentTypes: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const hasId = documentTypes.includes("id");
  const hasPayslip = documentTypes.includes("payslip");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    formData.set("applicationId", applicationId);
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await addApplicationDocuments(formData);
      if (!result.success) {
        setError(result.error);
        setFieldErrors(fieldErrorsOf(result.details));
        return;
      }
      setOpen(false);
      toast.success("Documents added. Only the landlord reviewing this application can see them.");
      router.refresh();
    });
  };

  const label = replacing ? "Update documents" : "Add documents";

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!pending) { setOpen(next); setError(null); setFieldErrors({}); } }}>
      <Button size="sm" variant={replacing ? "outline" : "default"} onClick={() => setOpen(true)}>
        <Upload data-icon="inline-start" />
        {label}
      </Button>
      <DialogContent className="overflow-hidden border-border bg-panel p-0 sm:max-w-[440px]">
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-ink">{label}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {hasId || hasPayslip
                ? "Add your ID, your latest payslip, or both. A new file replaces the one of the same type already on your application."
                : "Add your ID, your latest payslip, or both. Applications with documents get reviewed faster."}
            </DialogDescription>
          </DialogHeader>
        </div>
        <form onSubmit={handleSubmit} className="p-5 sm:p-6">
          {error ? <ActionError message={error} className="mb-4" /> : null}
          <fieldset disabled={pending} className="min-w-0 space-y-4">
            <Field label="Government ID" htmlFor="add-idDocument" errors={fieldErrors.idDocument} hint={hasId ? "On file. Choose a new file only to replace it." : "Not added yet."}>
              <Input id="add-idDocument" name="idDocument" type="file" accept=".pdf,.jpg,.jpeg,.png" className="h-12 cursor-pointer bg-warm-surface file:mr-4 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-forest" />
            </Field>
            <Field label="Latest payslip" htmlFor="add-payslipDocument" errors={fieldErrors.payslipDocument} hint={hasPayslip ? "On file. Choose a new file only to replace it." : "Not added yet."}>
              <Input id="add-payslipDocument" name="payslipDocument" type="file" accept=".pdf,.jpg,.jpeg,.png" className="h-12 cursor-pointer bg-warm-surface file:mr-4 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-forest" />
            </Field>
            <p className="text-xs leading-5 text-muted-foreground">PDF, JPEG or PNG, up to 10 MB each.</p>
          </fieldset>
          <Button type="submit" disabled={pending} className="mt-6 h-11 w-full">
            {pending ? <PendingGlyph label="Uploading documents" /> : null}
            {pending ? "Uploading…" : "Upload documents"}
          </Button>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Your documents are only visible to the landlord reviewing this application.
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  htmlFor,
  errors,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  errors?: string[];
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={htmlFor} className="text-sm font-semibold">{label}</Label>
      {children}
      {errors?.length ? (
        <p className="text-xs font-medium text-status-error-text">{errors[0]}</p>
      ) : hint ? (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {hint.startsWith("On file") ? <Check className="size-3 text-brand-ink" aria-hidden /> : null}
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function ActionError({ message, className }: { message: string; className?: string }) {
  return (
    <p
      role="alert"
      className={`basis-full rounded-md border border-status-error-border bg-status-error-surface px-3 py-2 text-xs font-medium text-status-error-text ${className ?? ""}`}
    >
      {message}
    </p>
  );
}

function fieldErrorsOf(details: unknown): Record<string, string[]> {
  if (details && typeof details === "object" && "fieldErrors" in details) {
    const fieldErrors = (details as { fieldErrors: unknown }).fieldErrors;
    if (fieldErrors && typeof fieldErrors === "object") return fieldErrors as Record<string, string[]>;
  }
  return {};
}
