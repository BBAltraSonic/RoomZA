/**
 * The journey panel and the chat composer live in separate parts of the page.
 * A drafted message travels between them as a window event, so the person
 * can read and edit it in the composer before choosing to send it.
 */
export const CHAT_DRAFT_EVENT = "roomza:chat-draft";

export type ChatDraftDetail = { conversationId: string; text: string };

export function draftChatMessage(conversationId: string, text: string) {
  window.dispatchEvent(new CustomEvent<ChatDraftDetail>(CHAT_DRAFT_EVENT, { detail: { conversationId, text } }));
}
