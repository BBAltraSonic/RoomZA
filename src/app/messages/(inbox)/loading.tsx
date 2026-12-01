import { AppShell } from "@/components/premium/primitives";
import { Skeleton, SkeletonHeader, SkeletonStatus } from "@/components/ui/skeleton";
import { LoadingHandoff } from "@/lib/motion/provider";

/** Mirrors the inbox: the shared page header, then conversation rows with a listing thumbnail. */
export default function MessagesLoading() {
  return (
    <LoadingHandoff>
      <AppShell>
        <SkeletonStatus label="Loading conversations">
          <SkeletonHeader descriptionLines={1} />
          <ul className="max-w-3xl space-y-2">
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className="flex items-center gap-3 rounded-[var(--radius-card)] border border-border bg-panel p-3.5 shadow-[var(--shadow-card)]">
                <Skeleton className="size-14 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <Skeleton className={index % 2 ? "h-4 w-28" : "h-4 w-36"} />
                    <Skeleton className="h-3 w-8" />
                  </div>
                  <Skeleton className="mt-2 h-3 w-44 max-w-full" />
                  <Skeleton className="mt-2 h-4 w-3/4" />
                </div>
              </li>
            ))}
          </ul>
        </SkeletonStatus>
      </AppShell>
    </LoadingHandoff>
  );
}
