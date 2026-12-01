import Link from "next/link";
import { AlertCircle, ChevronRight, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

/** A record in a list of the person's own things (a viewing, a purchase): one card style everywhere. */
export const recordCard = "space-y-4 rounded-[var(--radius-card)] border border-border bg-panel p-4 shadow-[var(--shadow-card)] sm:p-5";

/** The record's property: its name links to the listing, its address sits under it. */
export function RecordTitle({ href, title, address }: { href: string; title?: string | null; address?: string | null }) {
  return (
    <div className="min-w-0">
      <h2 className="text-base font-semibold leading-snug text-ink sm:text-lg">
        <Link href={href} className="group inline-flex max-w-full items-center gap-1 rounded-sm outline-none hover:text-forest focus-visible:ring-2 focus-visible:ring-ring">
          <span className="truncate">{title ?? "Property unavailable"}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-forest motion-reduce:transition-none" aria-hidden="true" />
        </Link>
      </h2>
      {address ? <p className="mt-0.5 truncate text-sm text-muted-foreground">{address}</p> : null}
    </div>
  );
}

/** Says what failed and offers the retry right there. */
export function LoadError({ message, href }: { message: string; href: string }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-status-error-border bg-status-error-surface p-4 text-sm text-status-error-text sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 font-medium"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{message}</p>
      <Button variant="outline" size="sm" className="self-start sm:self-auto" render={<Link href={href} />}><RotateCcw className="size-3.5" aria-hidden="true" />Try again</Button>
    </div>
  );
}
