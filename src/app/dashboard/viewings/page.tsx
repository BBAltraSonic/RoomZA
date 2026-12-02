import type { Metadata } from "next";
import { EmptyActions } from "@/components/ui/empty-actions";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Building2, CalendarDays, Users } from "lucide-react";

import { AppShell, EmptyState, MetricStrip, PageHeader } from "@/components/premium/primitives";
import { getLandlordViewings } from "@/features/viewings/actions/get-landlord-viewings";
import { ViewingScheduler } from "@/features/viewings/components/viewing-scheduler";
import { getAllApplicants } from "@/features/applications/actions";
import { getMyListings } from "@/features/listings/actions";
import { ViewingHoursEditor } from "@/features/showings/viewing-hours-editor";
import { applicationStatuses } from "@/features/listings/insights";
import { requireAnyPersona } from "@/lib/auth";
import { PROPERTY_LISTINGS_HREF } from "@/features/marketplace/my-listings";

export const metadata: Metadata = {
  title: "Viewings",
  robots: { index: false, follow: false },
};

export default async function ViewingsPage() {
  await requireAnyPersona(["landlord", "seller"], { redirectTo: "/dashboard/viewings" });
  const [result, applicantsResult, listingsResult] = await Promise.all([
    getLandlordViewings(),
    getAllApplicants(),
    getMyListings(),
  ]);

  if (!result.success) {
    return (
      <AppShell width="xl" className="pt-2 md:pt-10">
        <PageHeader
          title="Viewings"
          description="Proposed slots and booked appointments across your listings."
          action={<CalendarDays className="size-8 text-forest" />}
        />
        <EmptyState icon={CalendarDays} title="Unable to load viewings" description="Your booked viewings are unchanged; this page just could not reach them. Try again, or open your applicants in the meantime."
          action={<EmptyActions actions={[{ label: "Try again", href: "/dashboard/viewings" }, { label: "Open applicants", href: "/dashboard/applicants" }]} />} />
      </AppShell>
    );
  }

  const data = result.data;
  const hasViewings = data.proposed.length > 0 || data.booked.length > 0;
  const applicantCount = applicantsResult.success
    ? applicationStatuses.reduce((sum, status) => sum + (applicantsResult.data[status]?.length ?? 0), 0)
    : 0;
  const hasListings = listingsResult.success && (listingsResult.data?.length ?? 0) > 0;

  return (
    <AppShell width="xl" className="pt-2 md:pt-10">
      <PageHeader
        title="Viewings"
        description="Proposed slots and booked appointments across your listings."
        action={<CalendarDays className="size-8 text-forest" />}
        meta={
          <MetricStrip
            metrics={[
              { label: "Proposed", value: data.proposed.length, tone: "forest" },
              { label: "Booked", value: data.booked.length, tone: "clay" },
              { label: "Total", value: data.proposed.length + data.booked.length },
            ]}
          />
        }
      />

      {hasViewings ? (
        <ViewingScheduler data={data} />
      ) : (
        <EmptyState mood="empty"
          icon={!hasListings ? Building2 : applicantCount > 0 ? CalendarDays : Users}
          title={!hasListings
            ? "Create a listing before scheduling viewings"
            : applicantCount > 0
              ? "Propose the first viewing times"
              : "Viewings unlock after applicants arrive"}
          description={!hasListings
            ? "Start a private draft, complete it, and publish it to the map."
            : applicantCount > 0
              ? "Open an applicant record and propose one or more times for the renter to choose from."
              : "Complete and publish a listing first. When renters apply, viewing actions will appear in their applicant records."}
          action={
            <Button render={<Link href={!hasListings ? "/dashboard/listings/new" : applicantCount > 0 ? "/dashboard/applicants" : PROPERTY_LISTINGS_HREF} />}>
              {!hasListings ? "Create listing" : applicantCount > 0 ? "Open applicants" : "Review listing readiness"}
            </Button>
          }
        />
      )}

      {hasListings ? (
        <section aria-labelledby="viewing-hours-heading" className="mt-8 rounded-2xl border border-border bg-panel px-5 py-5 shadow-[var(--elevation-1)] sm:px-6">
          <h2 id="viewing-hours-heading" className="text-lg font-bold tracking-tight text-ink">When renters can book</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            These hours apply to all your listings. Renters only see Book a viewing slots inside them.
          </p>
          <ViewingHoursEditor className="mt-4" />
        </section>
      ) : null}
    </AppShell>
  );
}
