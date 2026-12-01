import { propertyPublicContact } from "@/features/guest-contact/schema";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppShell, BackLink, PageHeader } from "@/components/premium/primitives";
import { getHostUpcomingLiveTours } from "@/features/live-tours/actions";
import { getInstantConnectPhase3Flags } from "@/features/live-tours/feature-flags";
import { ListingForm } from "@/features/listings/listing-form";
import { getListingImages, getMyListing } from "@/features/listings/actions";
import { getOwnerPayoutAccount } from "@/features/payments/deposit-data";
import type { ListingPayoutAccountState } from "@/features/payments/listing-deposit-note";
import { requireAnyPersona } from "@/lib/auth";
import { PROPERTY_LISTINGS_HREF } from "@/features/marketplace/my-listings";

export const metadata: Metadata = {
  title: "Edit Listing | Pinpoints",
  description: "Edit your rental listing on Pinpoints.",
};

type EditListingPageProps = {
  params: Promise<{ id: string }>;
};

/** Whether this listing's deposit can be paid through RoomZA. Unknown when the bank details cannot be read. */
async function payoutAccountState(listingOwnerId: string, viewerId: string): Promise<ListingPayoutAccountState | undefined> {
  // Bank details belong to the listing owner, not to someone managing it for them.
  if (listingOwnerId !== viewerId) return "other_owner";
  try {
    return (await getOwnerPayoutAccount(viewerId)) ? "ready" : "missing";
  } catch {
    return undefined;
  }
}

export default async function EditListingPage({ params }: EditListingPageProps) {
  const { id } = await params;
  const { user, profile } = await requireAnyPersona(["landlord", "seller"], { redirectTo: `/dashboard/listings/${id}/edit` });
  const [listing, images, upcomingTours, instantConnectFlags] = await Promise.all([
    getMyListing(id),
    getListingImages(id),
    getHostUpcomingLiveTours(),
    getInstantConnectPhase3Flags(),
  ]);

  if (!listing.success || !listing.data) redirect(PROPERTY_LISTINGS_HREF);

  const imageData = images.success ? images.data : [];
  const depositPayoutAccount = await payoutAccountState(listing.data.landlord_id, user.id);

  return (
    <AppShell width="md" className="pt-2 md:pt-20">
      <BackLink href={PROPERTY_LISTINGS_HREF}>My listings</BackLink>
      <PageHeader
        eyebrow="Listing management"
        title={listing.data.status === "draft" ? "Finish your listing" : "Edit listing"}
        description={listing.data.status === "draft"
          ? "Pick up where you left off. Only you can see this draft until you publish it."
          : "Changes you save appear on the live listing straight away."}
      />
      <ListingForm
        mode="edit"
        mapApiKey={process.env.NEXT_PUBLIC_MAPTILER_API_KEY}
        listingStatus={listing.data.status}
        instantConnect={{
          availabilityMode:
            profile?.availability_mode === "available" ||
            profile?.availability_mode === "busy" ||
            profile?.availability_mode === "invisible"
              ? profile.availability_mode
              : "auto",
          upcomingTour: upcomingTours.find((tour) => tour.listing_id === id),
          scheduledToursEnabled: instantConnectFlags.scheduledTours,
        }}
        defaultImages={imageData}
        depositPayoutAccount={depositPayoutAccount}
        defaultMetadata={{
          publicContact: propertyPublicContact(listing.data.metadata) ?? undefined,
          contactConsent: Boolean(propertyPublicContact(listing.data.metadata)),
          amenities: (listing.data.metadata as Record<string, unknown>)?.amenities as
            | undefined
            | import("@/features/listings/schema").AmenitiesData,
        }}
        defaultValues={{
          id: listing.data.id,
          updated_at: listing.data.updated_at,
          listing_type: listing.data.listing_type === "sale" ? "sale" : "rent",
          sale_price: listing.data.sale_price,
          title: listing.data.title,
          price: listing.data.price,
          address: listing.data.address,
          latitude: Number(listing.data.latitude),
          longitude: Number(listing.data.longitude),
          bedrooms: listing.data.bedrooms === null ? null : Number(listing.data.bedrooms),
          bathrooms: listing.data.bathrooms === null ? null : Number(listing.data.bathrooms),
          parking_type: listing.data.parking_type
            ? listing.data.parking_type as "none" | "covered" | "uncovered" | "garage"
            : null,
          parking_count: listing.data.parking_count,
          electricity_type: listing.data.electricity_type
            ? listing.data.electricity_type as "prepaid" | "conventional" | "solar" | "none"
            : null,
          water_availability: listing.data.water_availability
            ? listing.data.water_availability as "municipal" | "borehole" | "both" | "none"
            : null,
          electricity_included: listing.data.electricity_included,
          electricity_estimate: listing.data.electricity_estimate,
          water_included: listing.data.water_included,
          water_estimate: listing.data.water_estimate,
          wifi_available: listing.data.wifi_available,
          wifi_included: listing.data.wifi_included,
          wifi_estimate: listing.data.wifi_estimate,
          parking_included: listing.data.parking_included,
          parking_estimate: listing.data.parking_estimate,
          security_fee_estimate: listing.data.security_fee_estimate,
          deposit_amount: listing.data.deposit_amount,
          admin_fee: listing.data.admin_fee,
          lease_duration: listing.data.lease_duration
            ? listing.data.lease_duration as "month_to_month" | "6_months" | "12_months" | "24_months"
            : null,
          availability_date: listing.data.availability_date,
          description: listing.data.description ?? undefined,
          property_type: listing.data.property_type
            ? (listing.data.property_type as
                | "apartment"
                | "house"
                | "room"
                | "studio"
                | "cottage"
                | "townhouse")
            : undefined,
        }}
      />
    </AppShell>
  );
}
