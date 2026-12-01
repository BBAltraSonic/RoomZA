// @vitest-environment jsdom
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NavigationContext } from "./navigation-account-context";
import { discoveryCategoryHref, PinpointHeader } from "./pinpoint-header";
import { BrandLogo } from "@/components/brand-logo";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode; prefetch?: boolean }) => { void prefetch; return <a href={href} {...props}>{children}</a>; },
}));
afterEach(cleanup);

describe("shared Pinpoint discovery chrome", () => {
  it.each(["property", "specials"] as const)("generates category links for %s with no view switch", category => {
    const url = new URL(discoveryCategoryHref(category, "place-id", "Cape Town"), "http://localhost");
    expect(url.searchParams.has("view")).toBe(false);
    expect(url.searchParams.get("areaId")).toBe("place-id");
    expect(url.searchParams.get("area")).toBe("Cape Town");
    render(<PinpointHeader category={category} location={<button>Location</button>} />);
    expect(screen.queryByRole("button", { name: "Feed" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Map" })).not.toBeInTheDocument();
  });
  it("keeps Property query state, place links, counts and account context through extraction", () => {
    const propertyHref = "/?mode=buy&beds=2&listingId=home-id&areaId=place-id&view=map";
    render(<NavigationContext.Provider value={{ audience: "renter", isAuthenticated: true, profileMenu: <button>Account</button> }}>
      <PinpointHeader category="property" areaId="place-id" area="Cape Town" count={12} propertyHref={propertyHref}
        location={<button>Choose location</button>} />
    </NavigationContext.Provider>);
    expect(document.querySelectorAll('[data-slot="pinpoint-header"]')).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Pinpoint home" })).toHaveTextContent("Pinpoint");
    expect(screen.getByRole("link", { name: /^Property\s*12$/ })).toHaveAttribute("href", propertyHref);
    const specials = new URL(screen.getByRole("link", { name: "Specials" }).getAttribute("href")!, "http://localhost");
    expect(specials.pathname).toBe("/offers");
    expect(specials.searchParams.get("areaId")).toBe("place-id");
    expect(specials.searchParams.get("area")).toBe("Cape Town");
    expect(specials.searchParams.has("view")).toBe(false);
    expect(screen.getAllByRole("button", { name: "Account" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Map" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Feed" })).not.toBeInTheDocument();
  });

  it("never expands: there is no Refine disclosure, and search and controls stay rendered", () => {
    render(<PinpointHeader category="property" location={<button>Location</button>}
      search={<form role="search"><input aria-label="Search properties" /></form>} toolbar={<button>Filters</button>} />);
    expect(screen.queryByRole("button", { name: /Refine|Show search, sorting and filters|Show sorting and filters/ })).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="pinpoint-header"]')).not.toHaveAttribute("data-controls-open");
    expect(screen.getByRole("search")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();
  });

  it("puts the filter button in the top bar, apart from the docked controls", () => {
    render(<PinpointHeader category="property" location={<button>Location</button>}
      filters={<button>Filters</button>} toolbar={<button>Sort</button>} />);
    const bar = document.querySelector('[data-slot="pinpoint-header-bar"]') as HTMLElement;
    expect(within(bar).getByRole("button", { name: "Filters" })).toBeInTheDocument();
    expect(within(bar).queryByRole("button", { name: "Sort" })).not.toBeInTheDocument();
  });

  it("keeps brand, categories, location, search and account in one bar", () => {
    render(<NavigationContext.Provider value={{ audience: "renter", isAuthenticated: true, profileMenu: <button>Account</button> }}>
      <PinpointHeader category="property" location={<button>Location</button>}
        search={<form role="search"><input aria-label="Search properties" /></form>} />
    </NavigationContext.Provider>);
    const bar = document.querySelector<HTMLElement>('[data-slot="pinpoint-header-bar"]')!;
    expect(bar).toContainElement(screen.getByRole("link", { name: "Pinpoint home" }));
    expect(bar).toContainElement(screen.getByRole("navigation", { name: "Discovery categories" }));
    expect(bar).toContainElement(screen.getByRole("button", { name: "Location" }));
    expect(bar).toContainElement(screen.getByRole("search"));
    expect(bar).toContainElement(screen.getByRole("button", { name: "Account" }));
    const finder = document.querySelector<HTMLElement>('[data-slot="pinpoint-header-finder"]')!;
    expect(finder).toContainElement(screen.getByRole("button", { name: "Location" }));
    expect(finder).toContainElement(screen.getByRole("search"));
  });

  it("marks the current category without inventing a count", () => {
    render(<PinpointHeader category="specials" location={<button>Location</button>} />);
    expect(screen.getByRole("link", { name: "Specials" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Services" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Map" })).not.toBeInTheDocument();
  });

  it("shares a sized, singular brand with focused and admin surfaces", () => {
    const { container } = render(<BrandLogo size={16} />);
    expect(screen.getByText("Pinpoint")).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).toHaveStyle({ width: "16px" });
    expect(screen.queryByText("Pinpoints")).not.toBeInTheDocument();
  });
});

describe("discovery header leaves destinations to the dock", () => {
  it("keeps only the profile beside the finder; Create, Saved, Messages and Notifications live in the dock", () => {
    render(<NavigationContext.Provider value={{ audience: "renter", isAuthenticated: true, profileMenu: <button type="button" aria-label="Account">N</button>, unreadMessages: 4 }}>
      <PinpointHeader category="property" location={<span>Choose location</span>} />
    </NavigationContext.Provider>);
    const labels = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="pinpoint-header-bar"] a[aria-label], [data-slot="pinpoint-header-bar"] button[aria-label]'))
      .map(element => element.getAttribute("aria-label"));
    expect(labels).toEqual(["Pinpoint home", "Account"]);
  });
});


describe("search opened from the dock", () => {
  it("shows and focuses the search field when the dock's Search opens it, and tucks an empty one away on Escape", async () => {
    const { act, fireEvent } = await import("@testing-library/react");
    const { openDockSearch } = await import("@/features/discovery/dock-search");
    render(<PinpointHeader category="specials" location={<button>Location</button>}
      search={<form role="search"><input type="search" aria-label="Search specials" /></form>} />);
    const header = document.querySelector('[data-slot="pinpoint-header"]')!;
    expect(header).not.toHaveAttribute("data-search-open");
    act(() => openDockSearch());
    expect(header).toHaveAttribute("data-search-open", "true");
    const input = screen.getByRole("searchbox", { name: "Search specials" });
    expect(input).toHaveFocus();
    act(() => { fireEvent.keyDown(input, { key: "Escape" }); });
    expect(header).not.toHaveAttribute("data-search-open");
  });

  it("opens on arrival from another page's Search", () => {
    sessionStorage.setItem("pinpoint:open-search", "1");
    render(<PinpointHeader category="property" location={<button>Location</button>}
      search={<form role="search"><input type="search" aria-label="Search listings" /></form>} />);
    expect(document.querySelector('[data-slot="pinpoint-header"]')).toHaveAttribute("data-search-open", "true");
    expect(sessionStorage.getItem("pinpoint:open-search")).toBeNull();
  });
});
