"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Landmark,
  Link2,
  LockKeyhole,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { pageFrame } from "@/components/premium/primitives";
import { Input } from "@/components/ui/input";
import { PinnedDuringRouteChange } from "@/lib/motion/provider";
import { useSlidingIndicator } from "@/lib/motion/sliding-indicator";
import { cn } from "@/lib/utils";

const sections = [
  {
    id: "privacy",
    label: "Privacy & data",
    description: "Visibility, blocks, POPIA",
    icon: LockKeyhole,
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Channel and frequency",
    icon: Bell,
  },
  {
    id: "security",
    label: "Security",
    description: "Password, MFA, devices",
    icon: ShieldCheck,
  },
  {
    id: "connections",
    label: "Connected accounts",
    description: "OAuth and passkeys",
    icon: Link2,
  },
  {
    id: "payouts",
    label: "Payouts",
    description: "Bank details for deposits",
    icon: Landmark,
  },
  {
    id: "account",
    label: "Account management",
    description: "Exports and deletion",
    icon: Trash2,
  },
] as const;

export function SettingsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const nav = useRef<HTMLElement>(null);
  // Searching hides sections, so the highlight follows the query as well as the page.
  const highlight = useSlidingIndicator<HTMLElement, HTMLSpanElement>(nav, `${pathname}|${query}`);
  const visible = sections.filter((section) =>
    `${section.label} ${section.description}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <main className={pageFrame}>
      <div className="mx-auto grid w-full grid-cols-1 max-w-6xl gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
        {/* The sections stay still while the section pages change beside them. */}
        <PinnedDuringRouteChange name="settings-sections">
        <aside className="lg:sticky lg:top-8 lg:h-fit">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-ink">
            Account controls
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Settings
          </h1>
          <label className="relative mt-5 block">
            <span className="sr-only">Search settings</span>
            <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search settings"
              className="h-11 pl-10"
            />
          </label>
          <nav
            ref={nav}
            aria-label="Settings sections"
            className="relative mt-4 flex gap-1 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible"
          >
            <span ref={highlight} aria-hidden="true" className="peer/sections pointer-events-none absolute left-0 top-0 rounded-xl bg-selection opacity-0" />
            {visible.map(({ id, label, description, icon: Icon }) => {
              const active = pathname.endsWith(`/settings/${id}`);
              return (
                <Link
                  key={id}
                  href={`/settings/${id}`}
                  aria-current={active ? "page" : undefined}
                  className={cn("relative flex min-h-14 shrink-0 items-center gap-3 rounded-xl px-4 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring",
                    active ? "bg-selection text-selection-foreground peer-data-[ready=true]/sections:bg-transparent" : "text-muted-foreground hover:bg-muted hover:text-ink")}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="hidden text-xs font-normal lg:block">
                      {description}
                    </span>
                  </span>
                </Link>
              );
            })}
            {visible.length === 0 ? <p role="status" className="py-4 text-sm text-muted-foreground">No sections match. Try privacy, notifications, or security.</p> : null}
          </nav>
        </aside>
        </PinnedDuringRouteChange>
        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
