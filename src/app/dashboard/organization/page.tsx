import { BackLink, PageHeader } from "@/components/premium/primitives";
import { PROPERTY_LISTINGS_HREF } from "@/features/marketplace/my-listings";
import { getOrganizationManagementData } from "@/features/organizations/data";
import { OrganizationManagement } from "@/features/organizations/organization-management";

export default async function OrganizationPage() {
  const data = await getOrganizationManagementData();
  const organization = data.activeOrganization;
  return (
    <>
      <BackLink href={PROPERTY_LISTINGS_HREF}>My listings</BackLink>
      {organization ? (
        <PageHeader eyebrow="Organization workspace" title={organization.organizationName} description="Manage offices, agents, administrators, and seven-day invitations." />
      ) : (
        <PageHeader eyebrow="Optional" title="Create an organization" description="Only for agencies and teams that list together. Listing on your own? You don't need one: you can create, publish and manage listings as you are." />
      )}
      <div className="mt-6">
        <OrganizationManagement
          organization={organization}
          offices={data.offices as never}
          members={data.members as never}
          invitations={data.invitations as never}
        />
      </div>
    </>
  );
}
