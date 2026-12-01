import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A way forward from an empty or failed state. The first one is drawn as the main action. */
export type EmptyAction = { label: string; href: string; icon?: ReactNode };

const primaryClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-forest px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-forest/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const secondaryClass = "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-panel px-4 text-sm font-semibold text-ink transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/** One main action and the alternatives beside it, so an empty state is never a dead end. */
export function EmptyActions({ actions, className }: { actions: readonly EmptyAction[]; className?: string }) {
  return <div className={cn("flex flex-wrap items-center justify-center gap-2", className)}>
    {actions.map((action, index) => <Link key={action.href + action.label} href={action.href} prefetch={false}
      className={index === 0 ? primaryClass : secondaryClass}>{action.icon}{action.label}</Link>)}
  </div>;
}

/**
 * A small empty state inside a section: what is missing, why it matters or how it fills up,
 * and what to do next. For a whole page use EmptyState instead.
 */
export function InlineEmpty({ title, description, actions, className }: {
  title: string; description?: string; actions: readonly EmptyAction[]; className?: string;
}) {
  return <div role="status" className={cn("rounded-xl border border-dashed border-border bg-panel p-4 sm:p-5", className)}>
    <p className="font-semibold text-ink">{title}</p>
    {description ? <p className="mt-1 max-w-prose text-sm leading-6 text-muted-foreground">{description}</p> : null}
    <EmptyActions actions={actions} className="mt-3 justify-start" />
  </div>;
}
