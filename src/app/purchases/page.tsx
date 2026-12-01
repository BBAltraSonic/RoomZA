import Link from "next/link";
import { KeyRound, Search } from "lucide-react";
import { AppShell, EmptyState, PageHeader, StatusBadge } from "@/components/premium/primitives";
import { LoadError, RecordTitle, recordCard } from "@/components/premium/record";
import { Button } from "@/components/ui/button";
import { getMyPurchases } from "@/features/purchase/data";
import { buyerInterestStatusLabels } from "@/features/purchase/pipeline";
import { purchaseStageLabels } from "@/features/purchase/progress";
import { AppointmentSummary } from "@/features/viewings/components/appointment-summary";

export const metadata = { title: "My purchases", robots: { index: false, follow: false } };

export default async function PurchasesPage() {
  const result = await getMyPurchases();
  const now = result.now;
  return <AppShell>
    <PageHeader eyebrow="Buying" title="Purchases" description="Your property enquiries, purchase progress, and viewing times." />
    <div className="max-w-4xl space-y-4">
      {!result.success ? <LoadError href="/purchases" message={result.error} />
        : !result.data.length ? <EmptyState icon={KeyRound} title="No purchases in progress"
          description="Contact a seller or request a viewing to start your purchase journey."
          action={<Button render={<Link href="/?mode=buy" />}><Search className="size-4" aria-hidden="true" />Explore properties for sale</Button>} />
        : <ul className="space-y-4">{result.data.map(purchase => <li key={purchase.id} className={recordCard}>
          <RecordTitle href={`/listing/${purchase.listing_id}`} title={purchase.listing?.title} address={purchase.listing?.address} />
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="info">{buyerInterestStatusLabels[purchase.status]}</StatusBadge>
            {purchase.progress ? <StatusBadge tone="neutral">Milestone: {purchaseStageLabels[purchase.progress.current_stage]}</StatusBadge> : null}
          </div>
          <AppointmentSummary now={now} buyerInterestId={purchase.id} viewings={purchase.viewings ?? []} offers={purchase.viewing_slot_offers ?? []} />
        </li>)}</ul>}
    </div>
  </AppShell>;
}
