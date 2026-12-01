"use client";

import Link from "next/link";
import { useRef } from "react";
import { authPathForRedirect } from "@/lib/redirects";
import { isNavigationItemActive, pageOwnsCreateAction, primaryNavigationFor, showsMobilePrimaryNavigation, type NavigationAudience } from "./navigation-config";
import { useDiscoveryAccount } from "./navigation-account-context";
import { PinpointBrandLink, PinpointChrome, PinpointHeaderActions } from "./pinpoint-chrome";
import { useSlidingIndicator } from "@/lib/motion/sliding-indicator";
import { cn } from "@/lib/utils";
import styles from "./pinpoint-chrome.module.css";

/** Guests see the same destinations; anything past Explore needs an account, so it goes through sign-in first. */
const hrefFor = (href: string, audience: NavigationAudience) => audience !== "guest" || href === "/" ? href : authPathForRedirect(href);

export function WorkspaceNavigation({ audience, pathname, ariaLabel, className }: {
  audience: NavigationAudience; pathname: string; ariaLabel: string; className?: string;
}) {
  const nav = useRef<HTMLElement>(null);
  // One highlight slides between destinations instead of blinking from one to the next.
  const highlight = useSlidingIndicator<HTMLElement, HTMLSpanElement>(nav, pathname);
  return <nav ref={nav} aria-label={ariaLabel} data-audience={audience} className={cn(styles.workspaceNavigation, className)}>
    <span ref={highlight} aria-hidden="true" className={styles.workspaceIndicator} />
    {primaryNavigationFor(audience).map(item => {
      const Icon = item.icon;
      return <Link prefetch={false} key={item.id} href={hrefFor(item.href, audience)}
        aria-current={isNavigationItemActive(item, pathname) ? "page" : undefined}
        className={styles.workspaceLink}>
        <Icon className={styles.workspaceIcon} aria-hidden="true" /><span>{item.label}</span>
      </Link>;
    })}
  </nav>;
}

export function WorkspaceHeader({ pathname }: { pathname: string }) {
  const { audience, isAuthenticated, profileMenu } = useDiscoveryAccount();
  // Saved and Messages are already in the navigation row beside these actions.
  const add = pageOwnsCreateAction(pathname) ? undefined
    : { href: isAuthenticated ? "/post" : authPathForRedirect("/post"), label: "Create listing" };
  // The bottom dock carries the destinations on every screen that has it, phones and desktop;
  // a second row of the same links in the header only competes with it.
  const dock = showsMobilePrimaryNavigation(pathname);
  return <PinpointChrome variant="workspace" data-slot="workspace-header"
    data-mobile-dock={dock ? "visible" : "hidden"}>
    <div className={styles.workspaceRow}>
      <PinpointBrandLink />
      {dock ? null : <WorkspaceNavigation audience={audience} pathname={pathname} ariaLabel="Main navigation" />}
      <PinpointHeaderActions profileMenu={profileMenu} showSaved={false} showMessages={false} add={add} />
    </div>
  </PinpointChrome>;
}
