import { describe, expect, it } from "vitest";

import {
  addGuestSpecialSave, GUEST_SPECIAL_SAVES_KEY, mergeGuestSpecialSaves, readGuestSpecialSaves, removeGuestSpecialSave,
} from "./guest-special-saves";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, value); },
  };
}

describe("guest special saves", () => {
  it("should_keep_each_special_once_by_category_and_id", () => {
    const storage = memoryStorage();
    addGuestSpecialSave({ category: "event", id: "a" }, storage);
    addGuestSpecialSave({ category: "event", id: "a" }, storage);
    addGuestSpecialSave({ category: "tourism", id: "a" }, storage);
    expect(readGuestSpecialSaves(storage)).toEqual([{ category: "event", id: "a" }, { category: "tourism", id: "a" }]);
    removeGuestSpecialSave({ category: "event", id: "a" }, storage);
    expect(readGuestSpecialSaves(storage)).toEqual([{ category: "tourism", id: "a" }]);
  });

  it("should_ignore_malformed_entries", () => {
    const storage = memoryStorage({ [GUEST_SPECIAL_SAVES_KEY]: JSON.stringify([{ category: "services", id: "x" }, { category: "shopping" }, { category: "shopping", id: "ok" }]) });
    expect(readGuestSpecialSaves(storage)).toEqual([{ category: "shopping", id: "ok" }]);
  });

  it("should_keep_only_failed_saves_after_a_merge", async () => {
    const storage = memoryStorage();
    addGuestSpecialSave({ category: "shopping", id: "ok" }, storage);
    addGuestSpecialSave({ category: "event", id: "fails" }, storage);
    addGuestSpecialSave({ category: "event", id: "throws" }, storage);
    const result = await mergeGuestSpecialSaves(async (target) => {
      if (target.id === "throws") throw new Error("offline");
      return target.id === "ok";
    }, storage);
    expect(result.merged).toEqual([{ category: "shopping", id: "ok" }]);
    expect(readGuestSpecialSaves(storage)).toEqual([{ category: "event", id: "fails" }, { category: "event", id: "throws" }]);
  });
});
