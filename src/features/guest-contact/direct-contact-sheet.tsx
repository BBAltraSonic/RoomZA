import { MessageCircle } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { directContactLinks, type DirectContactChannel } from "./contact-actions";
import type { PublicContact } from "./schema";

const ICONS: Record<DirectContactChannel, ReactNode> = {
  whatsapp: <MessageCircle className="size-4 shrink-0 text-forest" aria-hidden="true" />,
};

const triggerClassName = "h-11 w-full min-w-0 rounded-lg px-2 text-sm font-semibold";

export type DirectContactSheetProps = {
  contact?: PublicContact | null;
  /** What the enquiry is about, used for the prefilled message. */
  title: string;
  /** Who is being contacted: the provider or venue. */
  name: string;
  disabled?: boolean;
  className?: string;
};

/**
 * Contact for listers who publish their own channel (specials). Guests message rather than call
 * or email, so this is one WhatsApp button, or a plain note when the lister published none.
 */
export function DirectContactSheet({ contact, title, name, disabled = false, className }: DirectContactSheetProps) {
  const [link] = directContactLinks(contact, title);
  if (!link) return <p className={cn("flex min-h-11 items-center text-xs text-muted-foreground", className)}>Contact details not provided</p>;
  const label = `WhatsApp ${name}`;
  if (disabled) return <Button type="button" variant="outline" disabled className={cn(triggerClassName, className)}>{ICONS[link.channel]}<span className="truncate">{label}</span></Button>;
  return <Button render={<a href={link.href} target="_blank" rel="noopener noreferrer" />} variant="outline" data-emphasis="secondary" className={cn(triggerClassName, className)}>
    {ICONS[link.channel]}<span className="truncate">{label}</span>
  </Button>;
}
