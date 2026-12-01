// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FeedMapRow, type FeedMapRowItem } from "./feed-map-row";
import { FeedViewSwitch } from "./feed-view-switch";

vi.mock("motion/react", () => ({ useReducedMotion: () => true }));
vi.mock("next/image", () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt?: string }) => <img alt={alt ?? ""} />,
}));

const CARD_STRIDE = 300;
const items: FeedMapRowItem[] = [
  { id: "a", title: "Garden cottage", price: "R 9 500", priceSuffix: "/month", facts: "Parkhurst · 1 bed" },
  { id: "b", title: "City loft", price: "R 12 000", priceSuffix: "/month", facts: "Rosebank · 2 bed" },
  { id: "c", title: "Beach flat", price: null, facts: "Muizenberg" },
];

function renderRow(props: Partial<Parameters<typeof FeedMapRow>[0]> = {}) {
  const handlers = { onCurrentChange: vi.fn(), onOpenInFeed: vi.fn(), onToggleSave: vi.fn() };
  const view = render(<FeedMapRow items={items} currentId="a" noun="homes" isSaved={(id) => id === "b"} {...handlers} {...props} />);
  // jsdom has no layout: give each card its place in the row.
  document.querySelectorAll<HTMLElement>("[data-row-id]").forEach((card, index) => {
    Object.defineProperty(card, "offsetLeft", { configurable: true, value: index * CARD_STRIDE });
  });
  return { ...handlers, ...view };
}
const list = () => screen.getByRole("list", { name: "Homes on the map" });
/** A swipe that comes to rest: `scrollend` where the browser has it, else a pause after `scroll`. */
function swipeTo(left: number) {
  list().scrollLeft = left;
  fireEvent.scroll(list());
  fireEvent(list(), new Event("scrollend"));
  act(() => { vi.advanceTimersByTime(150); });
}

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has no smooth scrolling; the row only needs the call to land.
  Element.prototype.scrollTo = vi.fn(function scrollTo(this: Element, options?: ScrollToOptions | number) {
    if (typeof options === "object" && options.left !== undefined) this.scrollLeft = options.left;
  }) as Element["scrollTo"];
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("FeedMapRow", () => {
  it("should say where the chosen card sits among the homes in this area", () => {
    renderRow({ currentId: "b" });
    expect(screen.getByText("2 of 3 homes in this area")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "City loft" }).closest("li")).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("article", { name: "Garden cottage" }).closest("li")).not.toHaveAttribute("aria-current");
  });

  it("should choose the card a swipe settles on", () => {
    const { onCurrentChange } = renderRow();
    swipeTo(CARD_STRIDE + 20);
    expect(onCurrentChange).toHaveBeenCalledExactlyOnceWith("b");
  });

  it("should not report a swipe that settles back on the chosen card", () => {
    const { onCurrentChange } = renderRow();
    swipeTo(30);
    expect(onCurrentChange).not.toHaveBeenCalled();
  });

  it("should open a card in the feed and toggle its save", () => {
    const { onOpenInFeed, onToggleSave } = renderRow();
    const loft = screen.getByRole("article", { name: "City loft" });
    fireEvent.click(within(loft).getByRole("button", { name: "Open in feed" }));
    expect(onOpenInFeed).toHaveBeenCalledWith("b");
    const save = within(loft).getByRole("button", { name: "Save City loft" });
    expect(save).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(save);
    expect(onToggleSave).toHaveBeenCalledWith("b");
    expect(within(screen.getByRole("article", { name: "Garden cottage" })).getByRole("button", { name: "Save Garden cottage" })).toHaveAttribute("aria-pressed", "false");
  });

  it("should leave out a price a card does not have", () => {
    renderRow();
    const flat = screen.getByRole("article", { name: "Beach flat" });
    expect(within(flat).queryByText(/R /)).not.toBeInTheDocument();
    expect(within(flat).getByText("Muizenberg")).toBeInTheDocument();
  });

  it("should say what to do when the area has nothing", () => {
    renderRow({ items: [], currentId: null });
    expect(screen.getByText("No homes in this area")).toBeInTheDocument();
    expect(screen.getByText(/Move the map and press/)).toHaveTextContent("Move the map and press Search this area, or loosen your filters.");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

describe("FeedViewSwitch", () => {
  it("should mark the view on screen and switch only to the other one", () => {
    const onChange = vi.fn();
    render(<FeedViewSwitch value="feed" onChange={onChange} />);
    const group = screen.getByRole("group", { name: "View" });
    expect(within(group).getByRole("button", { name: "Feed" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "Feed" }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(within(group).getByRole("button", { name: "Map" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("map");
  });
});
