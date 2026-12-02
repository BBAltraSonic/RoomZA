// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({
  value: null as null | { saved: Set<string>; mutate: ReturnType<typeof vi.fn>; isAuthenticated: () => Promise<boolean> },
}));
const toastMock = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt, fill, ...props }: { src: string; alt: string; fill?: boolean }) => <img src={src} alt={alt} data-fill={fill ? "" : undefined} {...props} />,
}));
vi.mock("sonner", () => ({ toast: toastMock }));
vi.mock("@/features/admin/components/report-panel", () => ({ ReportPanel: () => null }));
vi.mock("@/features/discovery/saved-specials-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/discovery/saved-specials-client")>()),
  useSavedSpecials: () => account.value,
}));

import type { PublicEntry } from "@/features/entries/public-contract";

import { GUEST_SPECIAL_SAVES_KEY } from "./guest-special-saves";
import { SESSION_PASSES_KEY, SPECIAL_SESSION_PASSES_KEY } from "./session-passes";
import { SpecialFeedView, type SpecialFeedViewProps } from "./special-feed-view";

const now = "2026-10-09T10:00:00Z";
const ids = {
  a: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  b: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  c: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  gone: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
};
const titles: Record<string, string> = { [ids.a]: "Jazz on the lawn", [ids.b]: "Night market", [ids.c]: "Harbour cruise", [ids.gone]: "Ended festival" };

function event(id: string): PublicEntry {
  return {
    entryId: id, category: "event", approvedAt: now, state: "live", savedCount: 0, media: [],
    content: {
      title: titles[id]!, description: `About ${titles[id]}`, venueName: "Company's Garden", address: "Queen Victoria St",
      areaId: ids.a, latitude: -33.9, longitude: 18.4, startsAt: now, endsAt: "2026-10-09T22:00:00Z",
      publicContact: { email: "venue@example.com" }, contactConsent: true, bookingUrl: "https://example.com/book",
    },
  } as unknown as PublicEntry;
}
const items = [event(ids.a), event(ids.b), event(ids.c)];

function renderFeed(props: Partial<SpecialFeedViewProps> = {}) {
  const onCursorChange = vi.fn();
  const onClose = vi.fn();
  render(
    <SpecialFeedView items={items} serverNow={now} noun={{ singular: "event", plural: "events" }} surface="mobile"
      onCursorChange={onCursorChange} onClose={onClose} onOpenOnMap={vi.fn()} {...props} />,
  );
  return { onCursorChange, onClose };
}

const currentCard = () => screen.getByRole("article");
const press = (name: string) => fireEvent.click(within(currentCard()).getByRole("button", { name }));

beforeEach(() => {
  account.value = null;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const id = String(url).split("/").pop()!;
    if (id === ids.gone) return Response.json({ item: null, serverNow: now }, { status: 404 });
    return Response.json({ item: event(id), serverNow: now });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
  toastMock.mockReset();
});

describe("SpecialFeedView", () => {
  it("should_start_at_the_opened_special_and_show_its_details_and_actions", async () => {
    renderFeed({ openId: ids.b });
    expect(within(currentCard()).getByRole("heading", { name: "Night market" })).toBeVisible();
    expect(screen.getByText("2 / 3")).toBeVisible();
    expect(within(currentCard()).getByText("About Night market")).toBeInTheDocument();
    expect(await within(currentCard()).findByRole("link", { name: "Book" })).toHaveAttribute("href", "https://example.com/book");
  });

  it("should_pass_for_the_session_under_its_own_key_and_undo_it", async () => {
    const { onCursorChange } = renderFeed();
    press("Pass");
    await waitFor(() => expect(within(currentCard()).getByRole("heading", { name: "Night market" })).toBeVisible());
    expect(onCursorChange).toHaveBeenLastCalledWith(ids.b);
    expect(JSON.parse(window.sessionStorage.getItem(SPECIAL_SESSION_PASSES_KEY)!)).toEqual([ids.a]);
    expect(window.sessionStorage.getItem(SESSION_PASSES_KEY)).toBeNull();
    press("Undo");
    await waitFor(() => expect(within(currentCard()).getByRole("heading", { name: "Jazz on the lawn" })).toBeVisible());
  });

  it("should_save_a_guest_on_this_device_without_redirecting", async () => {
    renderFeed();
    press("Save");
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(GUEST_SPECIAL_SAVES_KEY)!)).toEqual([{ id: ids.a, category: "event" }]));
    expect(toastMock).toHaveBeenCalledWith("Saved on this device", expect.anything());
    press("Undo");
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(GUEST_SPECIAL_SAVES_KEY)!)).toEqual([]));
  });

  it("should_save_to_the_account_when_signed_in", async () => {
    const mutate = vi.fn().mockResolvedValue(true);
    account.value = { saved: new Set(), mutate, isAuthenticated: async () => true };
    renderFeed();
    press("Save");
    await waitFor(() => expect(mutate).toHaveBeenCalledWith({ category: "event", id: ids.a }, 0, true));
    expect(window.localStorage.getItem(GUEST_SPECIAL_SAVES_KEY)).toBeNull();
  });

  it("should_drop_a_linked_special_that_has_ended_and_say_so", async () => {
    renderFeed({ items: [event(ids.gone), ...items], openId: ids.gone });
    expect(await screen.findByText("That event is no longer available.")).toBeVisible();
    await waitFor(() => expect(within(currentCard()).getByRole("heading", { name: "Jazz on the lawn" })).toBeVisible());
    expect(screen.getByText("1 / 3")).toBeVisible();
  });

  it("should_offer_passed_specials_again_at_the_end", async () => {
    renderFeed({ items: [event(ids.a)] });
    press("Pass");
    expect(await screen.findByRole("heading", { name: "You've seen every event in this area" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Show passed events" }));
    await waitFor(() => expect(within(currentCard()).getByRole("heading", { name: "Jazz on the lawn" })).toBeVisible());
  });

  it("should_decide_with_arrow_keys_and_return_to_the_map_with_m", async () => {
    const { onClose } = renderFeed();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    await waitFor(() => expect(within(currentCard()).getByRole("heading", { name: "Night market" })).toBeVisible());
    fireEvent.keyDown(window, { key: "m" });
    expect(onClose).toHaveBeenCalled();
  });

  it("should_say_the_search_failed_instead_of_calling_the_area_empty", () => {
    const onRetry = vi.fn();
    renderFeed({ items: [], resultsError: { message: "Events could not be loaded.", onRetry } });
    expect(screen.getByRole("alert")).toHaveTextContent("Events couldn't load");
    expect(screen.getByRole("alert")).toHaveTextContent("Events could not be loaded.");
    expect(screen.queryByText(/in this area yet/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
