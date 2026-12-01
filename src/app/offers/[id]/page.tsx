import Link from "next/link";
import { Link as LinkIcon } from "lucide-react";

import { AppShell, EmptyState } from "@/components/premium/primitives";
import { Button } from "@/components/ui/button";
import type { Metadata } from "next";
import { z } from "zod";
import { readPublicOffer } from "@/features/offers/public-data";
import { PublicOfferDetailScreen } from "@/features/offers/public-detail-screen";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Shopping Offer",
  description: "Read the confirmed offer terms and get directions to the shop.",
  robots: { index: false, follow: false },
};

export default async function OfferDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return <AppShell width="sm">
      <EmptyState icon={LinkIcon} title="This offer link doesn't work"
        description="The link may be incomplete or mistyped. Open Specials to find the offer on the map."
        action={<Button render={<Link prefetch={false} href="/offers" />}>Explore specials</Button>} />
    </AppShell>;
  }
  const initial = await readPublicOffer(id);
  return <PublicOfferDetailScreen key={id} offerId={id} initial={initial} />;
}

