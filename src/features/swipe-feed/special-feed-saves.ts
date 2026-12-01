"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

import { specialKey, useSavedSpecials, type SavedSpecialTarget } from "@/features/discovery/saved-specials-client";
import { authPathForRedirect } from "@/lib/redirects";

import { addGuestSpecialSave, mergeGuestSpecialSaves, readGuestSpecialSaves, removeGuestSpecialSave, useGuestSpecialSaveKeys } from "./guest-special-saves";
import type { SpecialFeedItem } from "./special-feed-item";

export const savedTarget = (item: SpecialFeedItem): SavedSpecialTarget =>
  "offerId" in item ? { category: "shopping", id: item.offerId } : { category: item.category, id: item.entryId };

/**
 * ♡ without a sign-in redirect: Saved Specials for signed-in visitors, this device
 * for guests, merged onto the account after they sign in.
 */
export function useSpecialFeedSaves() {
  const account = useSavedSpecials();
  const local = useGuestSpecialSaveKeys();
  const addedRef = useRef(new Set<string>());
  const promptedRef = useRef(false);

  useEffect(() => {
    if (!account || readGuestSpecialSaves().length === 0) return;
    let cancelled = false;
    void account.isAuthenticated().then(async (signedIn) => {
      if (!signedIn || cancelled) return;
      const { merged } = await mergeGuestSpecialSaves((target) => account.mutate(target, 0, true));
      if (cancelled || merged.length === 0) return;
      toast.success(merged.length === 1 ? "Your saved special is on your account" : `${merged.length} saved specials are on your account`);
    });
    return () => { cancelled = true; };
    // Once per provider: a merge only needs to run after the page knows who is signed in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.isAuthenticated]);

  const save = useCallback(async (target: SavedSpecialTarget) => {
    const key = specialKey(target);
    if (account && await account.isAuthenticated()) {
      if (account.saved.has(key)) return;
      // A failed save stays on this device and is posted again after the next sign-in.
      if (await account.mutate(target, 0, true)) addedRef.current.add(key);
      else addGuestSpecialSave(target);
      return;
    }
    addGuestSpecialSave(target);
    if (promptedRef.current) return;
    promptedRef.current = true;
    toast("Saved on this device", {
      description: "Sign in to keep your saves on your account.",
      action: { label: "Sign in", onClick: () => window.location.assign(authPathForRedirect(`${window.location.pathname}${window.location.search}`)) },
    });
  }, [account]);

  const unsave = useCallback(async (target: SavedSpecialTarget) => {
    const key = specialKey(target);
    if (local.has(key)) {
      removeGuestSpecialSave(target);
      return;
    }
    if (account && addedRef.current.has(key)) {
      addedRef.current.delete(key);
      await account.mutate(target, 0, false);
    }
  }, [account, local]);

  const isSaved = useCallback((target: SavedSpecialTarget) => {
    const key = specialKey(target);
    return local.has(key) || Boolean(account?.saved.has(key));
  }, [account, local]);

  return useMemo(() => ({ save, unsave, isSaved }), [isSaved, save, unsave]);
}


/** ♡ as a toggle, for the card row over the map: a second press takes the save off, here or on the account. */
export function useSpecialSaveToggle() {
  const saves = useSpecialFeedSaves();
  const account = useSavedSpecials();
  const local = useGuestSpecialSaveKeys();
  const toggle = useCallback(async (target: SavedSpecialTarget) => {
    if (!saves.isSaved(target)) return saves.save(target);
    const key = specialKey(target);
    if (local.has(key)) removeGuestSpecialSave(target);
    if (account?.saved.has(key)) await account.mutate(target, 0, false);
  }, [account, local, saves]);
  return useMemo(() => ({ isSaved: saves.isSaved, toggle }), [saves.isSaved, toggle]);
}
