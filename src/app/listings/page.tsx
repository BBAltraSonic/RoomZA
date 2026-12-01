import type { Metadata } from "next";
import { Map as MapIcon, Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AppShell, EmptyState, PageHeader } from "@/components/premium/primitives";
import { SegmentedLinks } from "@/components/premium/segmented-links";
import { Button } from "@/components/ui/button";
import { PropertyCard } from "@/components/premium/property-card";
import { LoadError } from "@/components/premium/record";
import { LoadingSkeleton } from "@/components/ui/route-state";
import { getPublishedListingCards } from "@/features/listings/api";

export const metadata: Metadata = {
  title: "Browse Listings",
  description:
    "Browse all published rental listings on Pinpoints in a simple list view, or switch to the interactive map.",
};

export default async function ListingsPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const params = await searchParams;
  const mode = params.mode === "buy" ? "buy" : "rent";
  const isBuy = mode === "buy";

  return (
    <AppShell>
      <PageHeader
        eyebrow="Browse"
        title={isBuy ? "Properties for sale" : "All listings"}
        description={isBuy ? "Every published sale property in a simple list. Prefer the map?" : "Every published rental home in a simple list. Prefer the map?"}
        meta={<SegmentedLinks label="Listing type" active={mode} items={[
          { id: "rent", label: "Rent", href: "/listings" },
          { id: "buy", label: "Buy", href: "/listings?mode=buy" },
        ]} />}
        action={<Button variant="outline" render={<Link href={isBuy ? "/?mode=buy" : "/"} />}><MapIcon className="size-4" aria-hidden="true" />View map</Button>}
      />

      <Suspense fallback={<LoadingSkeleton title="Loading listings" rows={8} />}>
        <ListingsGrid mode={mode} />
      </Suspense>
    </AppShell>
  );
}

async function ListingsGrid({ mode }: { mode: "rent" | "buy" }) {
  const result = await getPublishedListingCards(mode);
  const rows = "error" in result ? [] : result.listings;
  const isBuy = mode === "buy";

  return (
    <>
      {"error" in result ? (
        <LoadError href={isBuy ? "/listings?mode=buy" : "/listings"} message="Listings could not be loaded." />
      ) : rows.length === 0 ? (
        <EmptyState mood="noResults"
          icon={Search}
          title="No listings available yet"
          description={isBuy ? "There are no published sale properties right now. Check back soon or explore the map." : "There are no published homes right now. Check back soon or explore the map."}
          action={
            <Button render={<Link href={isBuy ? "/?mode=buy" : "/"} />}>
              <MapIcon className="size-4" />
              Explore the map
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((listing) => (
            <PropertyCard
              key={listing.id}
              href={`/?listingId=${listing.id}`}
              property={{
                id: listing.id,
                title: listing.title,
                address: listing.address,
                price: listing.price,
                salePrice: listing.salePrice,
                displayPrice: listing.displayPrice,
                listingType: listing.listingType,
                bedrooms: listing.bedrooms,
                bathrooms: listing.bathrooms,
                parkingCount: listing.parkingCount,
                imageUrl: listing.imageUrl,
                availabilityDate: listing.availabilityDate,
                createdAt: listing.createdAt,
                landlordTrust: listing.landlordTrust,
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
