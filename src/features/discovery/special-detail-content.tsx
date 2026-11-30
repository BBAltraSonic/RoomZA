"use client";
import { useState, type ReactNode } from "react";
import { Heart, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DirectContactSheet } from "@/features/guest-contact/direct-contact-sheet";
import { ReportPanel } from "@/features/admin/components/report-panel";
import { formatEntryTimeSast } from "@/features/entries/schema";
import { PublishedMedia } from "./published-media";
import { useSavedSpecial } from "./saved-specials-client";
import { useSpecialDetail } from "./use-special-detail";
import type { SpecialDetailData, SpecialDetailState, SpecialDetailTarget } from "./special-detail-data";
import { cn } from "@/lib/utils";

type Props = { target: SpecialDetailTarget; initial?: SpecialDetailState; onClose?: () => void; contained?: boolean };
export function SpecialDetailContent(props: Props) {
  return <SpecialDetailContentBody key={props.target.category + props.target.id} {...props} />;
}
function SpecialDetailContentBody({ target, initial, onClose, contained }: Props) {
  const controller = useSpecialDetail(target, initial), { detail, checking, acting, error, directions } = controller, item = detail?.item;
  const save = useSavedSpecial({ id: target.id, category: item?.category ?? (target.category === "entry" ? "event" : target.category) }, item?.savedCount ?? 0);
  const label = specialLabel(item?.category ?? target.category);
  const title = item?.title ?? (error ? "Could not check this special" : !detail ? "Checking special…" : detail.status === "expired" ? target.category === "shopping" ? "This offer has ended" : "This special has ended" : detail.status === "scheduled" ? "This offer has not started" : target.category === "shopping" ? "This offer is unavailable" : "This special is unavailable");
  const disabled = checking || acting;
  return <section data-slot="special-detail-content" data-detail-category={item?.category ?? target.category} aria-label={label + " details"} className={cn("flex min-h-0 flex-col bg-panel text-ink", contained && "h-full")}>
    {onClose ? <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2"><span className="text-sm font-semibold">{label} details</span><Button autoFocus variant="ghost" aria-label="Close Special details" onClick={onClose} className="min-h-11 min-w-11"><X size={18} aria-hidden="true" />Close</Button></div> : null}
    <div className={cn("space-y-5 p-5", contained && "min-h-0 flex-1 overflow-y-auto overscroll-contain")}>
      <header className="space-y-2"><p className="text-sm font-medium text-muted-foreground">{label}</p><h1 tabIndex={-1} className="break-words text-2xl font-semibold">{title}</h1>
        {item && save.count > 0 ? <p className="text-xs text-muted-foreground">{save.count} {save.count === 1 ? "person" : "people"} saved this</p> : null}<p role="status" className="text-sm text-muted-foreground">{checking ? "Checking current availability…" : item ? detail?.status === "upcoming" ? "Upcoming" : "Available now" : detail?.status === "scheduled" && detail.startsAt ? "Starts " + formatEntryTimeSast(detail.startsAt) : detail?.status === "expired" && detail.endsAt ? "Ended " + formatEntryTimeSast(detail.endsAt) : error ? "Availability could not be checked." : "It may have ended, been withdrawn or be awaiting approval."}</p>
      </header>
      {item ? <>
        <PublishedMedia media={item.media} title={item.title} priceCents={item.priceCents} originalPriceCents={item.originalPriceCents} />
        <SpecialDetailSections item={item} label={label} />
      </> : null}
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button variant="outline" disabled={checking} onClick={controller.refresh}>Check again</Button>
    </div>
    {item ? <SpecialActions item={item} disabled={disabled} acting={acting} contained={contained} onDirections={() => void directions()} save={save} /> : null}
  </section>;
}

type SpecialLabel = "Shopping" | "Places" | "Events";
export const specialLabel = (category: string): SpecialLabel => category === "shopping" ? "Shopping" : category === "tourism" ? "Places" : "Events";

/** What a special says about itself, below its photos: shared by the detail view and the swipe feed. */
export function SpecialDetailSections({ item, label = specialLabel(item.category) }: { item: SpecialDetailData; label?: SpecialLabel }) {
  return <>
    <section className="space-y-2"><h2 className="text-lg font-semibold">{label === "Shopping" ? "Offer details" : label === "Events" ? "About this event" : "About this experience"}</h2><p className="whitespace-pre-wrap break-words leading-relaxed">{item.description}</p></section>
    <section className="space-y-3 border-y border-border py-4"><h2 className="break-words text-lg font-semibold">{item.identity}</h2><p className="break-words">{item.address}</p>
      <dl className="grid gap-2 text-sm"><div><dt className="text-muted-foreground">{item.category === "shopping" ? "Starts" : "From"}</dt><dd><time dateTime={item.startsAt}>{formatEntryTimeSast(item.startsAt)}</time></dd></div><div><dt className="text-muted-foreground">{item.category === "shopping" ? "Ends" : "Until"}</dt><dd><time dateTime={item.endsAt}>{formatEntryTimeSast(item.endsAt)}</time></dd></div></dl>
    </section>
    {item.terms ? <section className="space-y-2"><h2 className="text-lg font-semibold">Offer terms</h2><p className="whitespace-pre-wrap break-words leading-relaxed">{item.terms}</p></section> : null}
    {item.category === "shopping" ? <><ReportPanel shoppingOfferId={item.id} label="Report this offer" /><p className="text-xs text-muted-foreground">Confirmed {formatEntryTimeSast(item.confirmedAt!)}</p>{item.poster ? <p className="break-words text-sm text-muted-foreground">Posted by {item.poster.displayName} (@{item.poster.username})</p> : null}</> : null}
  </>;
}

type SaveControl = { saved: boolean; pending: boolean; toggle: () => unknown };
/**
 * Book, Visit and Directions, then contact, save and share. The swipe feed docks only the
 * first row ("primary") on the photo and shows the rest in its details ("secondary"),
 * and leaves out save: its ♡ is in the decision bar.
 */
export function SpecialActions({ item, disabled, acting, contained, onDirections, save, part = "all", split = false, middle, className }: {
  item: SpecialDetailData; disabled: boolean; acting: boolean; contained?: boolean; onDirections: () => void; save?: SaveControl;
  part?: "all" | "primary" | "secondary";
  /**
   * One row of two actions with `middle` between them, as the swipe feed shows ✕ ↶ ♡: Book (or
   * Visit) on the left and Directions on the right. A second link (Visit) moves to "secondary".
   */
  split?: boolean;
  middle?: ReactNode;
  className?: string;
}) {
  const [shareMessage, setShareMessage] = useState("");
  async function share() {
    const url = new URL(item.href, window.location.origin).href;
    if (navigator.share) { try { await navigator.share({ title: item.title, url }); return; } catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); setShareMessage("Link copied"); } catch { setShareMessage("Sharing unavailable. Copy the details page link."); }
  }
  const external = (name: string, url: string, primary: boolean) => disabled ? <span aria-disabled="true" className="flex min-h-11 flex-1 items-center justify-center rounded-full border border-border px-3 text-sm text-muted-foreground">{name}</span>
    : <a href={url} target="_blank" rel="noopener noreferrer" title={name + " (opens in a new tab)"} data-emphasis={primary ? "primary" : undefined} className={cn("flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full border border-border px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring", primary ? "bg-forest text-primary-foreground" : "text-forest")}><span className="truncate">{name}</span></a>;
  const directionsButton = <Button disabled={disabled} variant={item.bookingUrl || item.visitUrl ? "outline" : "default"} onClick={onDirections} className="min-h-11 min-w-0 flex-1 rounded-full px-3">{acting ? "Checking…" : contained ? "Directions" : item.category === "shopping" ? "Get directions" : "Get venue directions"}</Button>;
  const lead = item.bookingUrl ? external("Book", item.bookingUrl, true) : item.visitUrl ? external("Visit", item.visitUrl, true) : null;
  // In the split row a second link has no room; it waits in the details.
  const extraVisit = split && item.bookingUrl && item.visitUrl ? <div className="flex">{external("Visit", item.visitUrl, false)}</div> : null;
  const primary = split ? <div role="group" aria-label="Special actions" className="flex items-center gap-2" data-split>
        {/* Two equal sides keep the middle centred, even with one action. */}
        <div className="flex min-w-0 flex-1">{lead}</div>
        {middle}
        <div className="flex min-w-0 flex-1">{directionsButton}</div>
      </div> : <div role="group" aria-label="Special actions" className="flex items-center gap-2">
        {item.bookingUrl ? external("Book", item.bookingUrl, true) : null}
        {item.visitUrl ? external("Visit", item.visitUrl, !item.bookingUrl) : null}
        <Button disabled={disabled} variant={item.bookingUrl || item.visitUrl ? "outline" : "default"} onClick={onDirections} className="min-h-11 min-w-0 flex-1 rounded-full px-3">{acting ? "Checking…" : contained ? "Directions" : item.category === "shopping" ? "Get directions" : "Get venue directions"}</Button>
      </div>;
  const secondary = <>
      <div className="flex items-center justify-between gap-2"><DirectContactSheet contact={item.contact} title={item.title} name={item.identity} disabled={disabled} className="w-auto flex-1 justify-start rounded-full px-4" /><div className="flex shrink-0 gap-1">{save ? <Button variant="ghost" className="min-h-11 min-w-11" aria-label={save.saved ? "Remove Special from saved" : "Save Special"} aria-pressed={save.saved} disabled={disabled || save.pending} onClick={() => void save.toggle()}><Heart size={18} className={save.saved ? "fill-current" : ""} aria-hidden="true" /></Button> : null}<Button variant="ghost" className="min-h-11 min-w-11" aria-label="Share Special" disabled={disabled} onClick={() => void share()}><Share2 size={18} aria-hidden="true" /></Button></div></div>
      {shareMessage ? <p aria-live="polite" className="text-xs">{shareMessage}</p> : null}
    </>;
  if (part === "secondary") return <div className="space-y-2">{extraVisit}{secondary}</div>;
  return <footer className={cn("shrink-0 space-y-2 border-t border-border bg-panel px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]", className)}>
      {primary}
      {part === "all" ? secondary : null}
    </footer>;
}
