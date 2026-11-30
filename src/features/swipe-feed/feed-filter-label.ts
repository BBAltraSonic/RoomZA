/** What narrows the feed right now, and how to undo it (requirement 2.4). */
export type FeedFilterSummary = { label: string; onClear: () => void };

/** "Tonight", or "2 filters" when more than one is on. */
export function feedFilterLabel(labels: readonly string[]) {
  return labels.length === 1 ? labels[0]! : `${labels.length} filters`;
}
