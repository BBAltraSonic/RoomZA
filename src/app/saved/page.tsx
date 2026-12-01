import { readSavedSpecials } from "@/features/discovery/saved-specials-api";
import { SavedSpecialsGrid } from "@/features/discovery/saved-specials-grid";
import { Heart, Search, Tag } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell, EmptyState, PageHeader } from "@/components/premium/primitives";
import { SegmentedLinks } from "@/components/premium/segmented-links";
import { Button } from "@/components/ui/button";
import { SavedGrid } from "@/features/listings/components/saved-grid";
import { getSavedListingCards } from "@/features/listings/saved-listings";
import { authPathForRedirect } from "@/lib/redirects";

export const metadata = {
  title: "Saved Properties",
};

const collections = [
  { id: "homes", label: "Homes", href: "/saved" },
  { id: "specials", label: "Specials", href: "/saved?tab=specials" },
] as const;

/** Both collections share one header and switch, so changing tabs only changes the list. */
function SavedHeader({ active }: { active: "homes" | "specials" }) {
  return (
    <PageHeader
      eyebrow="Your shortlist"
      title="Saved"
      description={active === "homes"
        ? "Homes you marked to compare before applying."
        : "Shopping, places and events you want to come back to."}
      meta={<SegmentedLinks label="Saved collection" items={collections} active={active} />}
    />
  );
}

export default async function SavedPropertiesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const specials = (await searchParams).tab === "specials";
  if (specials) {
    const saved = await readSavedSpecials();
    if (!saved.authenticated) redirect(authPathForRedirect("/saved?tab=specials"));
    return (
      <AppShell>
        <SavedHeader active="specials" />
        {saved.items.length ? <SavedSpecialsGrid items={saved.items} serverNow={saved.serverNow} /> : (
          <EmptyState mood="empty"
            icon={Tag}
            title="No saved specials yet"
            description="Tap the heart on a special, place or event and it stays here until you need it."
            action={<Button render={<Link href="/offers" />}><Search className="size-4" aria-hidden="true" />Explore specials</Button>}
          />
        )}
      </AppShell>
    );
  }
  const result = await getSavedListingCards();

  if (!result.authenticated) {
    redirect(authPathForRedirect("/saved"));
  }

  return (
    <AppShell>
      <SavedHeader active="homes" />

      {"error" in result ? (
        <div role="alert" className="rounded-[var(--radius-card)] border border-status-error-border bg-status-error-surface p-4 text-sm font-medium text-status-error-text">
          Saved homes could not be loaded. <Link href="/saved" className="underline underline-offset-4">Try again</Link>
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState mood="empty"
          icon={Heart}
          title="Save your first home"
          description="Open a home on the map and tap Save. Your shortlist stays here for easy comparison."
          action={<Button render={<Link href="/" />}><Search className="size-4" aria-hidden="true" />Explore homes</Button>}
        />
      ) : (
        <SavedGrid items={result.items} />
      )}
    </AppShell>
  );
}
