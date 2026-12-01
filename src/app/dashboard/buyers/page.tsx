import type { Metadata } from "next";
import { PROPERTY_LISTINGS_HREF } from "@/features/marketplace/my-listings";
import { EmptyActions } from "@/components/ui/empty-actions";
import { AlertCircle, Users } from "lucide-react";

import { AppShell, EmptyState, MetricStrip, PageHeader } from "@/components/premium/primitives";
import { ApplicantAudienceTabs } from "@/features/dashboard/applicant-audience-tabs";
import { getSellerBuyerInterests } from "@/features/purchase/actions";
import { BUYER_INTEREST_STATUSES, buyerInterestStatusLabels } from "@/features/purchase/pipeline";
import { SellerPipeline } from "@/features/purchase/seller-pipeline";
import { requireAnyPersona } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Applicants: Buyers",
  robots: { index: false, follow: false },
};

export default async function BuyerPipelinePage() {
  await requireAnyPersona(["landlord", "seller"], { redirectTo: "/dashboard/buyers" });
  const result = await getSellerBuyerInterests();

  if (!result.success) {
    return (
      <AppShell width="xl" className="pt-2 md:pt-10">
        <PageHeader
          eyebrow="Landlord workspace"
          title="Applicants"
          description="Rental applications and purchase interest across your listings."
        />
        <ApplicantAudienceTabs active="buyers" />
        <EmptyState
          icon={AlertCircle}
          title="Unable to load buyers"
          description="Buyer interest is unchanged; this page just could not reach it. Try again, or check your sale listings in the meantime."
          action={<EmptyActions actions={[{ label: "Try again", href: "/dashboard/buyers" }, { label: "My listings", href: PROPERTY_LISTINGS_HREF }]} />}
        />
      </AppShell>
    );
  }

  const interests = result.data;
  const metrics = BUYER_INTEREST_STATUSES.map((status) => ({
    label: buyerInterestStatusLabels[status],
    value: interests.filter((interest) => interest.status === status).length,
    tone: status === "accepted" ? "forest" as const : status === "negotiating" ? "clay" as const : "default" as const,
  }));

  return (
    <AppShell width="xl" className="pt-2 md:pt-10">
      <PageHeader
        eyebrow="Landlord workspace"
        title="Applicants"
        description="Rental applications and purchase interest across your listings."
        meta={<MetricStrip metrics={metrics} className="sm:grid-cols-4" />}
      />
      <ApplicantAudienceTabs active="buyers" />

      {interests.length === 0 ? (
        <EmptyState mood="empty"
          icon={Users}
          title="No buyer interest yet"
          description="When buyers save one of your sale listings, contact you or ask for a viewing, they appear here in one pipeline. Complete, well-photographed listings get noticed first."
          action={<EmptyActions actions={[{ label: "Review your listings", href: PROPERTY_LISTINGS_HREF }, { label: "List a home for sale", href: "/dashboard/listings/new" }]} />}
        />
      ) : (
        <SellerPipeline interests={interests} />
      )}
    </AppShell>
  );
}
