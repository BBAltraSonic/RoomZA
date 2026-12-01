// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isFeedMapEnabled } from "./feature-flag";
import { FEED_MAP_KEY_HIDDEN, feedPinLabel, feedPinState, isInsideView, useAreaSearchRestart, useFeedMapKeyHidden } from "./feed-map";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("feedPinState", () => {
  const queue = { current: "a", upcoming: ["b", "c", "d", "e"], passed: new Set(["p", "b"]), saved: new Set(["c", "p"]) };

  it("should mark the card on screen", () => {
    expect(feedPinState("a", queue)).toEqual({ role: "current", saved: false });
  });

  it("should number only the next three, even one passed earlier and brought back", () => {
    expect(feedPinState("b", queue)).toEqual({ role: "next", next: 1, saved: false });
    expect(feedPinState("c", queue)).toEqual({ role: "next", next: 2, saved: true });
    expect(feedPinState("d", queue)).toEqual({ role: "next", next: 3, saved: false });
    expect(feedPinState("e", queue)).toEqual({ role: "plain", saved: false });
  });

  it("should mark passed and saved pins", () => {
    expect(feedPinState("p", queue)).toEqual({ role: "passed", saved: true });
    expect(feedPinState("z", queue)).toEqual({ role: "plain", saved: false });
  });

  it("should treat an empty queue as all plain", () => {
    expect(feedPinState("a", {})).toEqual({ role: "plain", saved: false });
  });
});

describe("feedPinLabel", () => {
  it("should describe each state in words", () => {
    expect(feedPinLabel({ role: "current", saved: false })).toBe(", on screen in the feed");
    expect(feedPinLabel({ role: "next", next: 4, saved: true })).toBe(", up next 4, saved");
    expect(feedPinLabel({ role: "passed", saved: false })).toBe(", passed");
    expect(feedPinLabel({ role: "plain", saved: false })).toBe("");
  });
});

describe("isInsideView", () => {
  const size = { width: 800, height: 600 };
  it("should keep clear of the edges", () => {
    expect(isInsideView({ x: 400, y: 300 }, size)).toBe(true);
    expect(isInsideView({ x: 10, y: 300 }, size)).toBe(false);
    expect(isInsideView({ x: 400, y: 40 }, size)).toBe(false);
    expect(isInsideView({ x: 790, y: 300 }, size)).toBe(false);
    expect(isInsideView({ x: 400, y: 590 }, size)).toBe(false);
  });

  it("should treat a map with no size or a bad point as off screen", () => {
    expect(isInsideView({ x: 400, y: 300 }, { width: 0, height: 0 })).toBe(false);
    expect(isInsideView({ x: Number.NaN, y: 300 }, size)).toBe(false);
  });
});

describe("isFeedMapEnabled", () => {
  it("should follow the flag, with a preview link", () => {
    const params = (query: string) => new URLSearchParams(query);
    expect(isFeedMapEnabled("off", params("feedmap=1"))).toBe(false);
    expect(isFeedMapEnabled("preview", params(""))).toBe(false);
    expect(isFeedMapEnabled("preview", params("feedmap=1"))).toBe(true);
    expect(isFeedMapEnabled("on", params(""))).toBe(true);
  });
});

describe("useAreaSearchRestart", () => {
  it("should restart at once and again when the new results have loaded", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ loading }) => useAreaSearchRestart(loading), { initialProps: { loading: false } });
    expect(result.current.restartToken).toBe(0);
    act(() => result.current.onAreaSearch());
    expect(result.current.restartToken).toBe(1);
    rerender({ loading: true });
    act(() => { vi.runOnlyPendingTimers(); });
    expect(result.current.restartToken).toBe(1);
    rerender({ loading: false });
    act(() => { vi.runOnlyPendingTimers(); });
    expect(result.current.restartToken).toBe(2);
    // Done: later loads do not restart the feed.
    rerender({ loading: true });
    rerender({ loading: false });
    act(() => { vi.runAllTimers(); });
    expect(result.current.restartToken).toBe(2);
  });

  it("should stop waiting when cached results never show loading", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useAreaSearchRestart(false));
    act(() => result.current.onAreaSearch());
    act(() => { vi.advanceTimersByTime(1499); });
    expect(result.current.restartToken).toBe(1);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.restartToken).toBe(2);
  });
});

describe("useFeedMapKeyHidden", () => {
  it("should remember a closed key on this device", () => {
    const { result } = renderHook(() => useFeedMapKeyHidden());
    expect(result.current[0]).toBe(false);
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(window.localStorage.getItem(FEED_MAP_KEY_HIDDEN)).toBe("true");
    expect(renderHook(() => useFeedMapKeyHidden()).result.current[0]).toBe(true);
  });

  it("should still close when storage is blocked", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    const { result } = renderHook(() => useFeedMapKeyHidden());
    expect(result.current[0]).toBe(false);
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
  });
});
