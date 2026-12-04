"use client";

import { useEffect, useRef, useSyncExternalStore, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { DiscoverySearch, useDiscoveryToolbarDock } from "./discovery-search-dock";
import { useDiscoveryAccount } from "./navigation-account-context";
import { closeDockSearch, useDockSearch, useRegisterDockSearch } from "@/features/discovery/dock-search";
import { useBrowserDiscoverySearchParams } from "@/features/discovery/use-discovery-search-params";
import { verticalHref, type DiscoveryVertical } from "@/features/discovery/verticals";
import { useWorkspaceNavigation } from "@/features/discovery/workspace-navigation";
import styles from "./pinpoint-header.module.css";
import chrome from "./pinpoint-chrome.module.css";
import { PinpointBrandLink, PinpointChrome, PinpointHeaderActions } from "./pinpoint-chrome";

export type DiscoveryCategory = "specials" | "property";

export function discoveryCategoryHref(category: DiscoveryCategory, areaId?: string | null, area?: string | null) {
  const params = new URLSearchParams();
  if (areaId) params.set("areaId", areaId);
  if (area) params.set("area", area);
  const path = category === "property" ? "/" : "/offers";
  return `${path}${params.size ? `?${params}` : ""}`;
}

const categoryVertical: Record<DiscoveryCategory, DiscoveryVertical> = { specials: "shopping", property: "property" };

export function DiscoveryCategories({ category, areaId, area, count, propertyHref }: {
  category: DiscoveryCategory; areaId?: string | null; area?: string | null; count?: number; propertyHref?: string;
}) {
  const params = useBrowserDiscoverySearchParams();
  const navigation = useWorkspaceNavigation();
  function href(item: DiscoveryCategory) {
    if (navigation) return verticalHref(categoryVertical[item], params.toString(), navigation.propertySearch());
    const url = new URL(discoveryCategoryHref(item, areaId, area), "https://pinpoint.invalid");
    if (item !== "property") for (const key of ["bbox", "q", "sort"]) {
      if (params.has(key)) url.searchParams.set(key, params.get(key)!);
    }
    return url.pathname + url.search;
  }
  return <nav aria-label="Discovery categories" className={`${chrome.palette} ${styles.categories}`}>
    {(["specials", "property"] as const).map((item) => {
      const target = item === "property" && propertyHref ? propertyHref : href(item);
      return <Link
        key={item} href={target}
        onNavigate={navigation ? (event) => { event.preventDefault(); navigation.go(target, categoryVertical[item]); } : undefined}
        prefetch={false} aria-current={category === item ? "page" : undefined} className={styles.category}
      >{item === "specials" ? "Specials" : "Property"}
        {category === item && count !== undefined && count > 0 ? <span className={styles.count}>{count}</span> : null}
      </Link>;
    })}
  </nav>;
}

/**
 * One bar for the whole discovery workspace: brand, what to look for, where and
 * account. Sorting belongs with the results, so it docks into the results panel on
 * desktop and the bottom sheet on mobile; the bar never expands. Create, Saved,
 * Notifications, Messages and Search live in the floating dock over the map. On phones the
 * search field stays tucked away until the dock's Search opens it, or while it holds a query.
 */
export function PinpointHeader({ category, areaId, area, count, location, search, filters, viewSwitch, toolbar, propertyHref, searchHint, searchActive = false }: {
  /** Filters stays in the bar: beside search on desktop, beside the categories on phones. */
  filters?: ReactNode;
  /** Phones only: the Feed / Map switch. Sits at the left end of the tabs row in the feed and its map view. */
  viewSwitch?: ReactNode;
  category: DiscoveryCategory; areaId?: string | null; area?: string | null; count?: number;
  location: ReactNode; search?: ReactNode;
  toolbar?: ReactNode; propertyHref?: string; searchHint?: string; searchActive?: boolean;
}) {
  const { profileMenu } = useDiscoveryAccount();
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  const dock = useDiscoveryToolbarDock();
  // Inside a discovery shell the results panel or sheet owns search and controls on mobile.
  const managed = dock.place !== "header" || dock.managed;
  useRegisterDockSearch(Boolean(search));
  const searchOpen = useDockSearch().open;
  const finder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!searchOpen) return;
    // Wherever the field is docked right now (the header, or the phone's results sheet), focus it.
    const input = finder.current?.querySelector<HTMLInputElement>('input[type="search"]')
      ?? document.querySelector<HTMLInputElement>('[data-slot="discovery-search-dock"] input[type="search"]');
    input?.focus({ preventScroll: true });
  }, [searchOpen]);
  // An empty field tucks itself away again once the person moves on; Escape closes it too.
  const closeIfEmpty = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Element | null;
    // The dock's Search toggles the field itself; closing here first would reopen it.
    if (event.currentTarget.contains(next) || next?.closest("[data-mobile-search]")) return;
    if (!event.currentTarget.querySelector<HTMLInputElement>('input[type="search"]')?.value) closeDockSearch();
  };
  const closeOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && !event.defaultPrevented) closeDockSearch();
  };
  return <PinpointChrome variant="discovery" className={styles.header} data-slot="pinpoint-header" data-ready={ready} data-managed={managed} data-search-active={searchActive} data-search-open={searchOpen || undefined}>
    <div className={`${chrome.topRow} ${styles.bar}`} data-slot="pinpoint-header-bar" data-view-switch={viewSwitch ? true : undefined}>
      <PinpointBrandLink nameClassName={viewSwitch ? styles.brandName : undefined} />
      <DiscoveryCategories category={category} areaId={areaId} area={area} count={count} propertyHref={propertyHref} />
      <div ref={finder} className={styles.finder} data-slot="pinpoint-header-finder" data-search={Boolean(search)} onBlur={closeIfEmpty} onKeyDown={closeOnEscape}>
        <div className={styles.location}>{location}</div>
        {search ? <DiscoverySearch view="map" hint={searchHint}>{search}</DiscoverySearch> : null}
      </div>
      {filters ? <div className={styles.filters}>{filters}</div> : null}
      {viewSwitch ? <div className={styles.viewSwitch}>{viewSwitch}</div> : null}
      <PinpointHeaderActions profileMenu={profileMenu} showSaved={false} showMessages={false} showNotifications={false} />
    </div>
    {!toolbar || dock.place === "pending" ? null : dock.place === "docked" ? createPortal(toolbar, dock.target)
      : <div className={`${chrome.onChrome} ${styles.controls}`} data-managed={dock.managed}><div className={styles.toolbar}>{toolbar}</div></div>}
  </PinpointChrome>;
}

export function DiscoverySortPills({ options, value, onChange }: { options: readonly string[]; value: string; onChange: (value: string) => void }) {
  return <div className={styles.sorts} aria-label="Sort results">{options.map((option) => <button type="button" key={option}
    className={styles.sort} aria-pressed={value === option} onClick={() => onChange(option)}>{option}</button>)}</div>;
}

export function DiscoverySortSelect({ options, value, onChange }: { options: readonly string[]; value: string; onChange: (value: string) => void }) {
  return <label className={styles.sortSelect}><span>Sort</span><select aria-label="Sort listings" value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option} value={option}>{option === "Closest" ? "Nearest" : option}</option>)}</select></label>;
}
