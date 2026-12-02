import { CloudOff } from "lucide-react";

import { Button } from "@/components/ui/button";

export type FeedResultsErrorState = { message: string; onRetry: () => void };

/**
 * The search behind a feed failed and there are no cards to keep showing.
 * Takes the empty state's place so a failure never reads as "nothing here".
 */
export function FeedResultsError({ plural, message, onRetry }: FeedResultsErrorState & { plural: string }) {
  return (
    <div role="alert" data-slot="feed-results-error" className="flex h-full flex-col items-center justify-center-safe p-6 pt-32 text-center">
      <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full border border-border bg-muted text-ink">
        <CloudOff className="size-6" strokeWidth={1.9} />
      </span>
      <h2 className="mt-4 max-w-[28ch] text-lg font-semibold leading-snug text-ink">
        {plural.charAt(0).toUpperCase() + plural.slice(1)} couldn&apos;t load
      </h2>
      <p className="mt-2 max-w-[36ch] text-sm leading-6 text-muted-foreground">{message}</p>
      <Button type="button" className="mt-5 w-full max-w-xs" onClick={onRetry}>Try again</Button>
    </div>
  );
}
