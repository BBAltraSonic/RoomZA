import Link from "next/link";
import { CalendarCog, CalendarDays, Search } from "lucide-react";
import { AppShell, EmptyState, PageHeader } from "@/components/premium/primitives";
import { LoadError, RecordTitle, recordCard } from "@/components/premium/record";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getMyApplications } from "@/features/applications/actions";
import { getMyPurchases } from "@/features/purchase/data";
import { AppointmentSummary } from "@/features/viewings/components/appointment-summary";

export const metadata = { title: "My viewings", robots: { index: false, follow: false } };

export default async function ViewingsPage() {
  await requireUser({ redirectTo: "/viewings" });
  const [applications, purchases] = await Promise.all([getMyApplications(), getMyPurchases("/viewings")]);
  const now = purchases.now;
  const rows = [
    ...(applications.success ? applications.data ?? [] : []).map(row => ({ ...row, applicationId: row.id, buyerInterestId: undefined })),
    ...(purchases.success ? purchases.data : []).map(row => ({ ...row, applicationId: undefined, buyerInterestId: row.id })),
  ].filter(row => row.viewings?.length || row.viewing_slot_offers?.length);
  const failed = !applications.success || !purchases.success;
  return <AppShell>
    <PageHeader eyebrow="Appointments" title="Viewings"
      description="Choose proposed times and review your rental and purchase appointments."
      action={<Button variant="outline" render={<Link href="/dashboard/viewings" />}><CalendarCog className="size-4" aria-hidden="true" />Viewings for your listings</Button>} />
    <div className="max-w-4xl space-y-4">
      {failed ? <LoadError href="/viewings" message="Some viewing information could not be loaded." /> : null}
      {rows.length ? <ul className="space-y-4">{rows.map(row => {
        const listing = Array.isArray(row.listing) ? row.listing[0] : row.listing;
        return <li key={`${row.applicationId ? "rental" : "purchase"}-${row.id}`} className={recordCard}>
          <RecordTitle href={`/listing/${row.listing_id}`} title={listing?.title} address={listing?.address} />
          <AppointmentSummary now={now} applicationId={row.applicationId} buyerInterestId={row.buyerInterestId} viewings={row.viewings ?? []} offers={row.viewing_slot_offers ?? []} />
        </li>;
      })}</ul> : !failed ? <EmptyState icon={CalendarDays} title="No viewing invitations yet"
        description="Apply for a rental or request a viewing on a property for sale. Proposed times show up here."
        action={<Button render={<Link href="/" />}><Search className="size-4" aria-hidden="true" />Explore properties</Button>} /> : null}
    </div>
  </AppShell>;
}
