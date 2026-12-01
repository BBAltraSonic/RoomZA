"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2, ChevronDown, MapPin, MapPinOff, Radius, RotateCcw, Search, SearchX, SlidersHorizontal, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * What the page knows about why the feed is empty. Each piece is optional: what is
 * given shows as context, and each handler becomes a way forward.
 */
export type FeedEmptyContext = {
  /** The area the feed covers, e.g. "Claremont". */
  area?: string | null;
  /** Opens the header's location chooser. */
  onChooseArea?: () => void;
  /** Widens a chosen place to the suburbs and towns around it. Only while it is not widened yet. */
  onIncludeNearby?: () => void;
  /** The search that is on. */
  query?: string | null;
  onClearQuery?: () => void;
  /** The filters that are on, by name ("Ending soon", "2 beds"). */
  filterLabels?: readonly string[];
  /** For people who could fill the gap themselves: "Run a business here?" → "Post a special". */
  create?: { prompt: string; label: string; href: string };
  /** Anything else the page offers here, such as alerts for this area. */
  extra?: ReactNode;
};

type Action = { key: string; label: string; icon: LucideIcon; onClick: () => void };

type FeedEmptyStateProps = {
  noun: { singular: string; plural: string };
  /** True when there were results and the person has been through all of them. */
  seenAll: boolean;
  passedCount: number;
  onRestorePassed: () => void;
  onClearFilters?: () => void;
  onClose?: () => void;
  surface: "desktop" | "mobile";
  context?: FeedEmptyContext;
};

/** "Ending soon", "Ending soon and Food", or "3 filters". */
export function describeFilters(labels: readonly string[]) {
  if (labels.length === 0) return "";
  if (labels.length <= 2) return labels.join(" and ");
  return `${labels.length} filters`;
}

/** The headline, the explanation and the icon, picked by the likeliest reason the feed is empty. */
export function feedEmptyCopy({ noun, seenAll, passedCount, context = {} }: Pick<FeedEmptyStateProps, "noun" | "seenAll" | "passedCount" | "context">) {
  const where = context.area ? `in ${context.area}` : "in this area";
  const query = context.query?.trim();
  const filters = describeFilters(context.filterLabels ?? []);
  const filtersVerb = (context.filterLabels?.length ?? 0) === 1 ? "is" : "are";

  if (seenAll) {
    return {
      icon: CheckCircle2,
      title: `You've seen every ${noun.singular} ${where}`,
      description: passedCount > 0
        ? `You passed ${passedCount === 1 ? "1" : passedCount} ${passedCount === 1 ? noun.singular : noun.plural}. Bring them back for another look, or try somewhere nearby.`
        : `New ${noun.plural} show up here as soon as they're posted. Try somewhere nearby in the meantime.`,
    };
  }
  if (query) {
    return {
      icon: SearchX,
      title: `No ${noun.plural} match “${query}”`,
      description: `Nothing ${where} mentions “${query}”${filters ? ` with ${filters} on` : ""}. Try a broader word, or clear the search to see everything here.`,
    };
  }
  if (filters) {
    return {
      icon: SearchX,
      title: `No ${noun.plural} match your filters`,
      description: `${filters} ${filtersVerb} narrowing the results ${where}. Clear ${(context.filterLabels?.length ?? 0) === 1 ? "it" : "them"} to see everything here.`,
    };
  }
  return {
    icon: MapPinOff,
    title: `No ${noun.plural} ${where} yet`,
    description: `Nothing has been posted ${where} right now. Try a nearby area, or check back: new ${noun.plural} appear as soon as they're approved.`,
  };
}

/**
 * The end of a swipe feed, empty or seen through. Says where the person is looking and what is
 * narrowing it, and always offers a way forward: the most likely fix first, then other places
 * to look. The area chip doubles as the area chooser, so changing place never needs its own button.
 */
export function FeedEmptyState({ noun, seenAll, passedCount, onRestorePassed, onClearFilters, onClose, surface, context = {} }: FeedEmptyStateProps) {
  const copy = feedEmptyCopy({ noun, seenAll, passedCount, context });
  const Icon = copy.icon;
  const query = context.query?.trim();
  const filterLabels = context.filterLabels ?? [];

  // The likeliest fix comes first: what the person turned on, then what they passed, then elsewhere.
  const actions: Action[] = [];
  if (query && context.onClearQuery) actions.push({ key: "query", label: "Clear search", icon: SearchX, onClick: context.onClearQuery });
  if (onClearFilters) actions.push({ key: "filters", label: filterLabels.length === 1 ? `Clear “${filterLabels[0]}”` : "Clear filters", icon: SlidersHorizontal, onClick: onClearFilters });
  if (context.onIncludeNearby) actions.push({ key: "nearby", label: "Include areas around", icon: Radius, onClick: context.onIncludeNearby });
  if (passedCount > 0) actions.push({ key: "passed", label: `Show passed ${noun.plural}`, icon: RotateCcw, onClick: onRestorePassed });
  if (onClose) actions.push({ key: "close", label: surface === "desktop" ? "Back to list" : "Back to map", icon: MapPin, onClick: onClose });
  const [primary, ...secondary] = actions;

  const chips = [
    context.area || context.onChooseArea ? { key: "area", icon: MapPin, text: context.area || "Choose an area" } : null,
    query ? { key: "query", icon: Search, text: `“${query}”` } : null,
    filterLabels.length ? { key: "filters", icon: SlidersHorizontal, text: describeFilters(filterLabels) } : null,
  ].filter((chip): chip is { key: string; icon: LucideIcon; text: string } => Boolean(chip));

  return (
    <div data-slot="feed-empty-state"
      className={cn("flex h-full flex-col items-center justify-center-safe overflow-y-auto p-6 text-center [&>*]:shrink-0",
        surface === "mobile"
          // The dock floats over the bottom: content fades out just above it instead of showing through.
          ? "pb-[calc(1.5rem+var(--feed-bottom-inset,0px))] pt-32 [mask-image:linear-gradient(to_bottom,black_calc(100%-var(--feed-bottom-inset,0px)-0.75rem),transparent_calc(100%-var(--feed-bottom-inset,0px)+0.5rem))]"
          : "pt-32")}>
      <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full border border-border bg-muted text-ink">
        <Icon className="size-6" strokeWidth={1.9} />
      </span>
      <h2 className="mt-4 max-w-[28ch] text-lg font-semibold leading-snug text-ink">{copy.title}</h2>
      <p className="mt-2 max-w-[36ch] text-sm leading-6 text-muted-foreground">{copy.description}</p>

      {chips.length ? (
        <ul aria-label="What this feed is showing" className="mt-4 flex max-w-sm flex-wrap justify-center gap-1.5">
          {chips.map(chip => chip.key === "area" && context.onChooseArea ? (
            <li key={chip.key} className="max-w-full">
              <button type="button" onClick={context.onChooseArea} aria-label={context.area ? `Change area (now ${chip.text})` : "Choose an area"}
                className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-border bg-panel px-3.5 text-xs font-medium text-ink hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <chip.icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{chip.text}</span>
                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </li>
          ) : (
            <li key={chip.key} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-border bg-panel px-3 text-xs font-medium text-ink">
              <chip.icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">{chip.text}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {actions.length ? <div className="mt-5 flex w-full max-w-xs flex-col gap-2">
        {primary ? (
          <Button className="min-h-11 w-full" onClick={primary.onClick}>
            <primary.icon className="size-4" aria-hidden="true" />
            {primary.label}
          </Button>
        ) : null}
        {secondary.map(action => (
          <Button key={action.key} variant="outline" className="min-h-11 w-full" onClick={action.onClick}>
            <action.icon className="size-4" aria-hidden="true" />
            {action.label}
          </Button>
        ))}
      </div> : null}

      {context.create ? (
        <p className="mt-5 max-w-[36ch] border-t border-border pt-4 text-sm text-muted-foreground">
          {context.create.prompt}{" "}
          <Link prefetch={false} href={context.create.href} className="font-semibold text-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {context.create.label}
          </Link>
        </p>
      ) : null}
      {context.extra ? <div className="mt-4 w-full max-w-sm text-left">{context.extra}</div> : null}
    </div>
  );
}
