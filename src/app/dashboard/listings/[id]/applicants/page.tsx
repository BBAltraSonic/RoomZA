import { notFound } from "next/navigation";
import { isDraftListing } from "@/features/listings/listing-status";
import { EmptyActions } from "@/components/ui/empty-actions";
import { Users } from "lucide-react";

import { AppShell, BackLink, EmptyState, PageHeader, StatusBadge } from "@/components/premium/primitives";
import { getListingApplicants } from "@/features/applications/actions";
import { ApplicantCard } from "@/features/applications/applicant-card";
import { bucketApplicantsForReview } from "@/features/applications/applicant-grouping";
import { getMyListing } from "@/features/listings/actions";
import { requireAnyPersona } from "@/lib/auth";
import { PROPERTY_LISTINGS_HREF } from "@/features/marketplace/my-listings";

export default async function ListingApplicantsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAnyPersona(["landlord", "seller"], { redirectTo: `/dashboard/listings/${id}/applicants` });

  const listingResult = await getMyListing(id);
  if (!listingResult.success || !listingResult.data) notFound();
  const listing = listingResult.data;

  const applicantsResult = await getListingApplicants(id);

  if (!applicantsResult.success) {
    return (
      <AppShell width="xl" className="pt-2 md:pt-20">
        <BackLink href={PROPERTY_LISTINGS_HREF}>My listings</BackLink>
        <PageHeader eyebrow="Applicant queue" title={listing.title} description={listing.address} />
        <EmptyState icon={Users} title="Unable to load applicants" description="Applications for this home are unchanged; this page just could not reach them. Try again, or go back to your listings."
          action={<EmptyActions actions={[{ label: "Try again", href: `/dashboard/listings/${id}/applicants` }, { label: "My listings", href: PROPERTY_LISTINGS_HREF }]} />} />
      </AppShell>
    );
  }

  const applicants = applicantsResult.data;
  const { activeApplicants, approvedApplicants, inactiveApplicants } = bucketApplicantsForReview(applicants);

  return (
    <AppShell width="xl" className="pt-2 md:pt-20">
      <BackLink href={PROPERTY_LISTINGS_HREF}>My listings</BackLink>

      <PageHeader
        eyebrow="Applicant queue"
        title={listing.title}
        description={listing.address}
        action={
          <div className="flex items-center gap-2 rounded-lg border border-border bg-panel px-4 py-2 text-sm font-medium shadow-[var(--elevation-1)]">
            <Users className="size-4 text-forest" />
            {applicants.length} total
          </div>
        }
      />

      {applicants.length === 0 ? (
        <EmptyState mood="empty"
          icon={Users}
          title={isDraftListing(listing.status) ? "Publish this home to get applicants" : "No applicants yet"}
          description={isDraftListing(listing.status)
            ? "It is still a private draft, so renters cannot find it. Finish the details and photos, then publish it to the map."
            : "Renters apply from the listing page. Each application, its documents and viewing actions will appear here. Check how your listing looks to renters in the meantime."}
          action={<EmptyActions actions={isDraftListing(listing.status)
            ? [{ label: "Finish and publish", href: `/dashboard/listings/${id}/edit` }]
            : [{ label: "View your listing", href: `/listing/${id}` }, { label: "Edit details", href: `/dashboard/listings/${id}/edit` }]} />}
        />
      ) : (
        <div className="space-y-10">
          {approvedApplicants.length > 0 ? (
            <section>
              <div className="mb-4 flex items-center gap-2">
                <StatusBadge tone="success">{approvedApplicants.length}</StatusBadge>
                <h2 className="text-sm font-semibold uppercase text-forest">Approved</h2>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {approvedApplicants.map((app) => (
                  <ApplicantCard key={app.id} application={app} />
                ))}
              </div>
            </section>
          ) : null}

          {activeApplicants.length > 0 ? (
            <section>
              <div className="mb-4 flex items-center gap-2">
                <StatusBadge tone="forest">{activeApplicants.length}</StatusBadge>
                <h2 className="text-sm font-semibold uppercase text-ink">In review</h2>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {activeApplicants.map((app) => (
                  <ApplicantCard key={app.id} application={app} />
                ))}
              </div>
            </section>
          ) : null}

          {inactiveApplicants.length > 0 ? (
            <section>
              <div className="mb-4 flex items-center gap-2">
                <StatusBadge tone="neutral">{inactiveApplicants.length}</StatusBadge>
                <h2 className="text-sm font-semibold uppercase text-muted-foreground">Closed</h2>
              </div>
              <div className="grid gap-4 opacity-85 lg:grid-cols-2">
                {inactiveApplicants.map((app) => (
                  <ApplicantCard key={app.id} application={app} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
