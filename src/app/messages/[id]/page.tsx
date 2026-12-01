import { getConversation, getMessages } from "@/features/chat/actions";
import { notFound } from "next/navigation";
import { ChatHeader } from "@/features/chat/chat-header";
import { ChatBox } from "@/features/chat/chat-box";
import { ConversationJourneyPanel } from "@/features/chat/conversation-journey-panel";
import { getConversationJourney, linkConversationApplication } from "@/features/chat/conversation-journey-actions";
import { requireUser } from "@/lib/auth";

import { getProfileDisplayName } from "@/lib/utils";

export default async function MessagePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const { user } = await requireUser({ redirectTo: `/messages/${id}` });
    const currentUserId = user.id;

    const conversation = await getConversation(id);
    if (!conversation) notFound();

    const isLandlord = conversation.landlord_id === currentUserId;
    // The joined relation might return an array or single object depending on PostgREST inference
    const renter = Array.isArray(conversation.renter) ? conversation.renter[0] : conversation.renter;
    const landlord = Array.isArray(conversation.landlord) ? conversation.landlord[0] : conversation.landlord;

    const otherPerson = isLandlord ? renter : landlord;
    // The member's chosen display name, never a fragment of their email address.
    const otherPersonName = otherPerson?.full_name?.trim() || getProfileDisplayName(otherPerson);

    // A chat that started as an inquiry is linked to the renter's application
    // here if they applied elsewhere, so its journey never stays stuck at "Apply".
    const applicationId = conversation.application_id ?? (await linkConversationApplication(conversation.id));

    const [messages, journeyState] = await Promise.all([
        getMessages(id),
        applicationId ? getConversationJourney(applicationId) : Promise.resolve(null),
    ]);

    return (
        <div className="flex h-dvh flex-col bg-background">
            <ChatHeader
                conversation={conversation}
                backUrl="/messages"
                reportedUserId={isLandlord ? conversation.renter_id : conversation.landlord_id}
                otherPerson={{ name: otherPersonName, username: otherPerson?.username ?? null }}
                otherPresence={
                    otherPerson?.presence_status === "available" || otherPerson?.presence_status === "busy"
                        ? otherPerson.presence_status
                        : "offline"
                }
            />
            <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-1 xl:grid-cols-[24rem_minmax(0,1fr)]">
                <ConversationJourneyPanel
                    journey={journeyState?.journey ?? null}
                    facts={journeyState?.facts ?? null}
                    conversationId={conversation.id}
                    applicationId={applicationId}
                    listingId={conversation.listing_id}
                    listingTitle={conversation.listing.title}
                    isLandlord={isLandlord}
                />
                <div className="min-h-0 min-w-0 overflow-hidden bg-panel">
                    <ChatBox
                        initialMessages={messages}
                        conversationId={conversation.id}
                        listingId={conversation.listing_id}
                        currentUserId={currentUserId}
                        otherPersonName={otherPersonName}
                    />
                </div>
            </div>
        </div>
    );
}
