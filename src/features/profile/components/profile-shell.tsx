"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import {
  Activity,
  BadgeCheck,
  FileText,
  LayoutDashboard,
  PencilLine,
  Star,
} from "lucide-react";

import { pageFrame } from "@/components/premium/primitives";
import { PinnedDuringRouteChange } from "@/lib/motion/provider";
import { useSlidingIndicator } from "@/lib/motion/sliding-indicator";
import { cn } from "@/lib/utils";

const links = [
  { href: "/profile", label: "Overview", icon: LayoutDashboard },
  { href: "/profile/edit", label: "Edit profile", icon: PencilLine },
  { href: "/profile/verification", label: "Verification", icon: BadgeCheck },
  { href: "/profile/documents", label: "Documents", icon: FileText },
  { href: "/profile/reviews", label: "Reviews", icon: Star },
  { href: "/profile/activity", label: "Activity", icon: Activity },
] as const;

/** Pages reached from the bottom nav rather than the profile, so they skip the profile header and tabs. */
const bareRoutes = new Set(["/profile/notifications"]);

/**
 * The profile's section tabs stay still while its pages change under them, and the
 * selection slides from tab to tab. The header already links back to the map.
 */
function ProfileSections({ pathname }: { pathname: string }) {
  const nav = useRef<HTMLElement>(null);
  const highlight = useSlidingIndicator<HTMLElement, HTMLSpanElement>(nav, pathname);
  return (
    <PinnedDuringRouteChange name="profile-sections">
      <aside className="lg:sticky lg:top-8 lg:h-fit">
        <nav
          ref={nav}
          aria-label="Profile sections"
          className="relative -mx-4 scrollbar-hide flex gap-1 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0"
        >
          <span ref={highlight} aria-hidden="true" className="peer/sections pointer-events-none absolute left-0 top-0 rounded-full bg-selection opacity-0" />
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-selection text-selection-foreground peer-data-[ready=true]/sections:bg-transparent"
                    : "text-muted-foreground hover:bg-muted hover:text-ink",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
    </PinnedDuringRouteChange>
  );
}

export function ProfileShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const bare = bareRoutes.has(pathname);
  return (
    <main className={pageFrame}>
      {bare ? <div className="mx-auto w-full max-w-6xl">{children}</div> :
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <ProfileSections pathname={pathname} />
        <div className="min-w-0">{children}</div>
      </div>}
    </main>
  );
}
