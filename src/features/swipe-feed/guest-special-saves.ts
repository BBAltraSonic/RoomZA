"use client";

import { useSyncExternalStore } from "react";

import { specialKey, type SavedSpecialTarget } from "@/features/discovery/saved-specials-client";

import { localStore, readJson, subscribeToKey, writeJson } from "./browser-storage";

/**
 * ♡ on a special for signed-out visitors: kept on this device so swiping never
 * redirects to sign-in, and posted to Saved Specials once the visitor signs in.
 */
export const GUEST_SPECIAL_SAVES_KEY = "pinpoint.feed.guest-special-saves.v1";

const categories = new Set(["shopping", "tourism", "event"]);

export function readGuestSpecialSaves(storage: Storage | null = localStore()): SavedSpecialTarget[] {
  const value = readJson(storage, GUEST_SPECIAL_SAVES_KEY);
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): SavedSpecialTarget[] =>
    entry && typeof entry === "object" && typeof entry.id === "string" && categories.has(entry.category)
      ? [{ id: entry.id, category: entry.category }]
      : []);
}

export function addGuestSpecialSave(target: SavedSpecialTarget, storage: Storage | null = localStore()) {
  const saves = readGuestSpecialSaves(storage);
  if (saves.some((entry) => specialKey(entry) === specialKey(target))) return;
  writeJson(storage, GUEST_SPECIAL_SAVES_KEY, [...saves, { id: target.id, category: target.category }]);
}

export function removeGuestSpecialSave(target: SavedSpecialTarget, storage: Storage | null = localStore()) {
  writeJson(storage, GUEST_SPECIAL_SAVES_KEY, readGuestSpecialSaves(storage).filter((entry) => specialKey(entry) !== specialKey(target)));
}

/** Posts every guest save through `save` and keeps only the ones that failed, for the next try. */
export async function mergeGuestSpecialSaves(
  save: (target: SavedSpecialTarget) => Promise<boolean>,
  storage: Storage | null = localStore(),
): Promise<{ merged: SavedSpecialTarget[]; failed: SavedSpecialTarget[] }> {
  const outcomes = await Promise.all(readGuestSpecialSaves(storage).map(async (target) => {
    try {
      return { target, ok: await save(target) };
    } catch {
      return { target, ok: false };
    }
  }));
  const merged = outcomes.filter((outcome) => outcome.ok).map((outcome) => outcome.target);
  const failed = outcomes.filter((outcome) => !outcome.ok).map((outcome) => outcome.target);
  writeJson(storage, GUEST_SPECIAL_SAVES_KEY, failed);
  return { merged, failed };
}

/** Posts one save to the Saved Specials API; true when it is saved on the account. */
export async function postSavedSpecial(target: SavedSpecialTarget): Promise<boolean> {
  const response = await fetch("/api/saved-specials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category: target.category, id: target.id }),
  });
  return response.ok;
}

const NONE: ReadonlySet<string> = new Set();
let raw: string | null = null;
let snapshot = NONE;

function getSnapshot() {
  const storage = localStore();
  let next: string | null = null;
  try {
    next = storage?.getItem(GUEST_SPECIAL_SAVES_KEY) ?? null;
  } catch {
    next = null;
  }
  if (next !== raw) {
    raw = next;
    const keys = readGuestSpecialSaves(storage).map(specialKey);
    snapshot = keys.length > 0 ? new Set(keys) : NONE;
  }
  return snapshot;
}

const subscribe = (onChange: () => void) => subscribeToKey(GUEST_SPECIAL_SAVES_KEY, onChange);
const serverSnapshot = () => NONE;

/** `specialKey`s a signed-out visitor saved on this device. */
export function useGuestSpecialSaveKeys(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
}
