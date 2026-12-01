"use client";

import { useState, useTransition, type MouseEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarIcon, MessageSquareText, Pencil, Upload } from "lucide-react";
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
import { updateApplicationStatus } from "@/features/applications/actions";
import { markViewingCompleted } from "@/features/applications/journey-fixes";
import type { ActionResult } from "@/lib/action-result";
import { PendingGlyph } from "@/lib/motion/primitives";

import { draftChatMessage } from "./chat-draft";
import { ActionError } from "./journey-action-error";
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

// The edit-details and documents forms load only when a step offers them; their buttons hold their places.
const EditDetailsAction = dynamic(() => import("./journey-step-forms").then((module) => module.EditDetailsAction), {
  loading: () => (
    <Button size="sm" variant="outline" disabled>
      <Pencil data-icon="inline-start" />
      Edit details
    </Button>
  ),
});
const loadDocumentsAction = () => import("./journey-step-forms").then((module) => module.DocumentsAction);
const AddDocumentsAction = dynamic(loadDocumentsAction, {
  loading: () => (
    <Button size="sm" disabled>
      <Upload data-icon="inline-start" />
      Add documents
    </Button>
  ),
});
const UpdateDocumentsAction = dynamic(loadDocumentsAction, {
  loading: () => (
    <Button size="sm" variant="outline" disabled>
      <Upload data-icon="inline-start" />
      Update documents
    </Button>
  ),
});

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
        action.replacing ? (
          <UpdateDocumentsAction applicationId={applicationId} replacing documentTypes={facts.documentTypes} />
        ) : (
          <AddDocumentsAction applicationId={applicationId} replacing={false} documentTypes={facts.documentTypes} />
        )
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
