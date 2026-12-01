import Image from "next/image";
import Link from "next/link";
import { ChevronRight, MapPin, MessageSquare, Search, User } from "lucide-react";

import { AppShell, EmptyState, PageHeader } from "@/components/premium/primitives";
import { Button } from "@/components/ui/button";
import { getConversations } from "@/features/chat/actions";
import { requireUser } from "@/lib/auth";
import { sanitizeUserText } from "@/lib/sanitize";

import { getProfileDisplayName } from "@/lib/utils";

function formatRelativeTime(dateString: string) {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24) return `${diffHours}h`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d`;
  return new Intl.DateTimeFormat("en-ZA", { month: "short", day: "numeric" }).format(date);
}

export default async function MessagesOverviewPage() {
  const { user } = await requireUser({ redirectTo: "/messages" });
  const conversations = await getConversations();

  return (
    <AppShell>
      <PageHeader eyebrow="Inbox" title="Messages"
        description="Keep your listing enquiries, appointments, and next steps together." />
      <div className="max-w-3xl">
        {conversations.length === 0 ? (
          <EmptyState mood="hello"
            icon={MessageSquare}
            title="No messages yet"
            description="Enquire about a home or reply to someone interested in your listing. Your conversations appear here."
            action={<Button render={<Link href="/" />}><Search className="size-4" aria-hidden="true" />Explore homes</Button>}
          />
        ) : (
          <ul className="space-y-2">
            {conversations.map((convo) => {
              const isLandlord = convo.landlord_id === user.id;
              const renter = Array.isArray(convo.renter) ? convo.renter[0] : convo.renter;
              const landlord = Array.isArray(convo.landlord) ? convo.landlord[0] : convo.landlord;
              const otherPerson = isLandlord ? renter : landlord;
              const otherPersonName = otherPerson?.full_name?.trim() || getProfileDisplayName(otherPerson);
              const listing = Array.isArray(convo.listing) ? convo.listing[0] : convo.listing;
              const displayAddress = listing?.address || "Unknown property";
              const listingImage = listing?.listing_images?.[0]?.public_url;
              const latestTime = convo.latest_message ? convo.latest_message.created_at : convo.created_at;
              const latestMessageText = convo.latest_message ? sanitizeUserText(convo.latest_message.content) : null;

              return (
                <li key={convo.id}>
                  <Link
                    href={`/messages/${convo.id}`}
                    className="group flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-panel p-3.5 shadow-[var(--shadow-card)] outline-none transition-[border-color,box-shadow] duration-200 hover:border-brand-ink/30 hover:shadow-[var(--elevation-2)] focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="relative size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
                      {listingImage ? (
                        <Image src={listingImage} alt={displayAddress} fill sizes="56px" className="object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <User className="size-6" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="truncate text-sm font-bold text-ink">{otherPersonName}</h2>
                        <span className="text-[0.7rem] font-medium text-muted-foreground">{formatRelativeTime(latestTime)}</span>
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 truncate text-[0.7rem] font-bold text-forest">
                        <MapPin className="size-3 shrink-0" />
                        <span className="truncate">{displayAddress}</span>
                      </p>
                      <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                        {convo.latest_message
                          ? convo.latest_message.sender_id === user.id
                            ? `You: ${latestMessageText}`
                            : latestMessageText
                          : "Start the conversation"}
                      </p>
                    </div>

                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/50 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-forest motion-reduce:transition-none" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
