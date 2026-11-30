import { readJson, sessionStore, writeJson } from "./browser-storage";

/** ✕ hides a listing for this browser session only (requirement 3.5). */
export const SESSION_PASSES_KEY = "pinpoint.feed.passed.v1";
/** Specials keep their own list, so the homes and Specials feeds never overwrite each other. */
export const SPECIAL_SESSION_PASSES_KEY = "pinpoint.feed.passed-specials.v1";
export const SESSION_PASSES_LIMIT = 500;

export function readSessionPasses(storage: Storage | null = sessionStore(), key = SESSION_PASSES_KEY): string[] {
  const value = readJson(storage, key);
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

export function writeSessionPasses(ids: Iterable<string>, storage: Storage | null = sessionStore(), key = SESSION_PASSES_KEY) {
  writeJson(storage, key, [...ids].slice(-SESSION_PASSES_LIMIT));
}
