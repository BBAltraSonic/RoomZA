// @vitest-environment jsdom
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode; prefetch?: boolean }) => { void prefetch; return <a href={href} {...props}>{children}</a>; },
}));

import { describeFilters, FeedEmptyState, feedEmptyCopy } from "./feed-empty-state";

afterEach(cleanup);

const noun = { singular: "special", plural: "specials" };
const base = { noun, seenAll: false, passedCount: 0, onRestorePassed: () => {}, surface: "mobile" as const };

describe("feed empty state copy", () => {
  it("names the area when nothing is posted there", () => {
    expect(feedEmptyCopy({ noun, seenAll: false, passedCount: 0, context: { area: "Claremont" } }).title).toBe("No specials in Claremont yet");
    expect(feedEmptyCopy({ noun, seenAll: false, passedCount: 0 }).title).toBe("No specials in this area yet");
  });

  it("blames the search first, then the filters", () => {
    const withQuery = feedEmptyCopy({ noun, seenAll: false, passedCount: 0, context: { area: "Claremont", query: "pizza", filterLabels: ["Ending soon"] } });
    expect(withQuery.title).toBe("No specials match “pizza”");
    expect(withQuery.description).toContain("Nothing in Claremont mentions “pizza” with Ending soon on");
    const withFilters = feedEmptyCopy({ noun, seenAll: false, passedCount: 0, context: { filterLabels: ["Ending soon", "Food"] } });
    expect(withFilters.title).toBe("No specials match your filters");
    expect(withFilters.description).toMatch(/^Ending soon and Food are narrowing the results in this area\. Clear them/);
  });

  it("counts what was passed once the person has seen everything", () => {
    const copy = feedEmptyCopy({ noun, seenAll: true, passedCount: 3, context: { area: "Claremont" } });
    expect(copy.title).toBe("You've seen every special in Claremont");
    expect(copy.description).toContain("You passed 3 specials");
  });

  it("summarises many filters by count", () => {
    expect(describeFilters(["A"])).toBe("A");
    expect(describeFilters(["A", "B"])).toBe("A and B");
    expect(describeFilters(["A", "B", "C"])).toBe("3 filters");
  });
});

describe("FeedEmptyState", () => {
  it("keeps a plain empty feed to one way forward: the area chip changes area, plus a way to fill the gap", () => {
    const chooseArea = vi.fn();
    render(<FeedEmptyState {...base} context={{
      area: "Claremont", onChooseArea: chooseArea,
      create: { prompt: "Run a business here?", label: "Post a special", href: "/post/offers" },
    }} />);
    expect(screen.getByRole("heading", { name: "No specials in Claremont yet" })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Change area (now Claremont)" }));
    expect(chooseArea).toHaveBeenCalled();
    expect(screen.getAllByRole("link").map(link => link.textContent)).toEqual(["Post a special"]);
  });

  it("still offers the area chooser when the area is unknown", () => {
    const chooseArea = vi.fn();
    render(<FeedEmptyState {...base} context={{ onChooseArea: chooseArea }} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose an area" }));
    expect(chooseArea).toHaveBeenCalled();
  });

  it("puts the likeliest fix first and shows what is narrowing the feed", () => {
    const clearQuery = vi.fn();
    const clearFilters = vi.fn();
    render(<FeedEmptyState {...base} onClearFilters={clearFilters} context={{
      area: "Claremont", onChooseArea: () => {}, query: "pizza", onClearQuery: clearQuery, filterLabels: ["Ending soon"],
    }} />);
    const buttons = screen.getAllByRole("button").map(button => button.textContent);
    expect(buttons).toEqual(["Claremont", "Clear search", "Clear “Ending soon”"]);
    const chips = within(screen.getByRole("list", { name: "What this feed is showing" })).getAllByRole("listitem").map(chip => chip.textContent);
    expect(chips).toEqual(["Claremont", "“pizza”", "Ending soon"]);
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(clearQuery).toHaveBeenCalled();
  });

  it("offers the passed cards back at the end of the feed", () => {
    const restore = vi.fn();
    render(<FeedEmptyState {...base} seenAll passedCount={2} onRestorePassed={restore} context={{ area: "Claremont" }} />);
    expect(screen.getByRole("heading", { name: "You've seen every special in Claremont" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show passed specials" }));
    expect(restore).toHaveBeenCalled();
  });
});
