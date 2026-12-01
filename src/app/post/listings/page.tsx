import type { Metadata } from "next";
import { ASSISTANT_ENABLED } from "@/features/assistant/availability";
import { BusinessAssistantButton } from "@/features/assistant/business/business-assistant-button";
import { getImportAccess } from "@/features/listing-imports/access";
import { PropertyListingCards } from "@/features/listings/components/property-listing-cards";
import type { ListingOrganizationParams } from "@/features/listings/listing-organization";
import { buildMyListings, listingCategoryMeta, parseListingCategory } from "@/features/marketplace/my-listings";
import { loadMyListings } from "@/features/marketplace/my-listings-data";
import { ManagedItemList, MyListingsView } from "@/features/marketplace/my-listings-view";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "My listings", robots: { index: false, follow: false } };

/** Why each list is worth filling, and how to start it. */
const emptyCopy = {
  offers: { description: "Specials you post appear on the map for shoppers nearby, with your terms and where to find you.", create: "Post a special" },
  places: { description: "List a place worth visiting and it shows up when people explore the area.", create: "List a place" },
  events: { description: "Post an event and people browsing the area can find it, see when it is on, and save it.", create: "Post an event" },
} as const;

type SearchParams = ListingOrganizationParams & { category?: string | string[] };

/** Every listing a person manages, in every category, on one page. */
export default async function MyListingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireUser({ redirectTo: "/post/listings" });
  const [params, loads, importAccess] = await Promise.all([searchParams, loadMyListings(), getImportAccess()]);
  const view = buildMyListings(loads, parseListingCategory(params.category));
  const list = (category: "offers" | "places" | "events") =>
    <ManagedItemList items={loads[category].items} hasMore={loads[category].hasMore}
      moreHref={listingCategoryMeta[category].workspaceHref}
      emptyText={`No ${listingCategoryMeta[category].label.toLowerCase()} yet`}
      emptyDescription={emptyCopy[category].description}
      create={{ label: emptyCopy[category].create, href: listingCategoryMeta[category].createHref }} />;

  return <MyListingsView
    view={view}
    importAllowed={importAccess.allowed}
    assistant={ASSISTANT_ENABLED ? <BusinessAssistantButton /> : undefined}
    sections={{
      property: <PropertyListingCards rows={loads.property.rows} params={params}
        upcomingTours={loads.property.upcomingTours} scheduledToursEnabled={loads.property.scheduledToursEnabled} />,
      offers: list("offers"),
      places: list("places"),
      events: list("events"),
    }}
  />;
}
