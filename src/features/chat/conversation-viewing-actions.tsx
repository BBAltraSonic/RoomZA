import { ProposeViewingModal } from "@/features/viewings/components/propose-viewing-modal";

type ConversationViewingActionsProps = {
  listingId: string;
  applicationId?: string | null;
};

/** The landlord's next step in a conversation: send viewing times the renter can book. */
export function ConversationViewingActions({ listingId, applicationId }: ConversationViewingActionsProps) {
  return (
    <section className="border-t border-border px-5 py-5" aria-labelledby="viewing-actions-title">
      <h3 id="viewing-actions-title" className="text-sm font-semibold text-ink">
        Book a viewing
      </h3>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        Send viewing times this renter can choose from.
      </p>

      <div className="mt-4 grid gap-2">
        {applicationId ? (
          <ProposeViewingModal listingId={listingId} applicantIds={[applicationId]} />
        ) : (
          <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-xs leading-5 text-muted-foreground">
            Viewing proposals unlock when this renter submits an application.
          </p>
        )}
      </div>
    </section>
  );
}
