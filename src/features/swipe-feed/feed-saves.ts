"use client";

import type { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

import { authPathForRedirect } from "@/lib/redirects";

import { useGuestSaveIds } from "./feed-marks";
import { addGuestSave, mergeGuestSaves, readGuestSaves, removeGuestSave } from "./guest-saves";

/**
 * ♡ for both signed-in visitors (favourites API) and guests (this device, merged
 * after sign-in). Saving never redirects to sign-in (requirement 3.7).
 */
export function useFeedSaves({ authenticated, isFavorite, toggleFavorite, router }: {
  authenticated: boolean;
  isFavorite: (id: string) => boolean;
  toggleFavorite: (id: string, options?: { listingType?: "rent" | "sale" }) => Promise<boolean>;
  router: ReturnType<typeof useRouter>;
}) {
  const local = useGuestSaveIds();
  const addedRef = useRef(new Set<string>());
  const promptedRef = useRef(false);

  useEffect(() => {
    if (!authenticated || readGuestSaves().length === 0) return;
    let cancelled = false;
    void mergeGuestSaves(async ({ id, listingType }) => {
      const response = await fetch("/api/favorites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ listingId: id, listingType }),
      });
      return response.ok;
    }).then(({ merged }) => {
      if (cancelled || merged.length === 0) return;
      toast.success(merged.length === 1 ? "Your saved listing is on your account" : `${merged.length} saved listings are on your account`);
    });
    return () => { cancelled = true; };
  }, [authenticated]);

  const keepLocally = useCallback((id: string, listingType: "rent" | "sale") => addGuestSave({ id, listingType }), []);

  const save = useCallback(async (id: string, listingType: "rent" | "sale") => {
    if (authenticated) {
      if (isFavorite(id)) return;
      const ok = await toggleFavorite(id, { listingType });
      if (ok) addedRef.current.add(id);
      // A failed save stays on this device and is posted again after the next sign-in.
      else keepLocally(id, listingType);
      return;
    }
    keepLocally(id, listingType);
    if (promptedRef.current) return;
    promptedRef.current = true;
    toast("Saved on this device", {
      description: "Sign in to keep your saves on your account.",
      action: { label: "Sign in", onClick: () => router.push(authPathForRedirect(`${window.location.pathname}${window.location.search}`)) },
    });
  }, [authenticated, isFavorite, keepLocally, router, toggleFavorite]);

  const unsave = useCallback(async (id: string) => {
    if (local.has(id)) {
      removeGuestSave(id);
      return;
    }
    if (authenticated && addedRef.current.has(id) && isFavorite(id)) {
      addedRef.current.delete(id);
      await toggleFavorite(id);
    }
  }, [authenticated, isFavorite, local, toggleFavorite]);

  const isSaved = useCallback((id: string) => isFavorite(id) || local.has(id), [isFavorite, local]);
  return useMemo(() => ({ save, unsave, isSaved }), [isSaved, save, unsave]);
}


/**
 * ♡ as a toggle, for the card row over the map: saves the way the feed does, and
 * a second press takes the save off, from this device or from the account.
 */
export function useSaveToggle(options: Parameters<typeof useFeedSaves>[0]) {
  const { authenticated, isFavorite, toggleFavorite } = options;
  const saves = useFeedSaves(options);
  const local = useGuestSaveIds();
  const toggle = useCallback(async (id: string, listingType: "rent" | "sale") => {
    if (!saves.isSaved(id)) return saves.save(id, listingType);
    if (local.has(id)) removeGuestSave(id);
    if (authenticated && isFavorite(id)) await toggleFavorite(id);
  }, [authenticated, isFavorite, local, saves, toggleFavorite]);
  return useMemo(() => ({ isSaved: saves.isSaved, toggle }), [saves.isSaved, toggle]);
}
