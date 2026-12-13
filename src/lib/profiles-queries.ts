import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";

import type { ProfileRemovalSummary, ProfilesState, RemoveProfileResult } from "@/lib/profiles";
import { useAppState } from "@/lib/use-app-state";

// Which profile this window runs in, and every profile on this computer
// (SLJ-57). Fixed for the life of the page: switching between profiles
// reloads it. Opening one from the launcher doesn't (useOpenProfile).
export function useProfilesStateQuery() {
  return useQuery<ProfilesState>({
    queryKey: ["profiles"],
    queryFn: () => window.profiles.getState(),
    staleTime: Infinity,
  });
}

// What removing the open profile would delete (SLJ-61), read fresh when the
// dialog opens.
export function useProfileRemovalSummaryQuery(enabled: boolean) {
  return useQuery<ProfileRemovalSummary>({
    enabled,
    queryKey: ["profiles", "removal-summary"],
    queryFn: () => window.profiles.getRemovalSummary(),
    staleTime: 0,
  });
}

// Removing it reloads the window at the launcher, so on success nothing here
// needs refreshing.
export function useRemoveProfileMutation() {
  return useMutation<RemoveProfileResult, Error, { password?: string }>({
    mutationFn: ({ password }) => window.profiles.removeCurrent(password),
  });
}

// Opens a profile from the launcher, an existing one or one just made
// (`window.profiles.open` / `create`). The window doesn't reload for it
// (electron/main.ts switchProfile): the launcher holds nothing of any
// profile, and the intro's scene goes on without starting over
// (intro-backdrop.tsx). So the page reads the profile in itself, as a load
// would: its preferences, everything asked of the main process again, and
// Home (where the app sends a profile that hasn't finished onboarding on).
export function useOpenProfile() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { reloadPreferences } = useAppState();
  return useCallback(
    async (open: () => Promise<void>) => {
      await open();
      await reloadPreferences();
      client.removeQueries({ type: "inactive" });
      navigate("/", { replace: true });
      // Which profile is open last, once what it shows first is known (its
      // password screen, say), so nothing flashes in between.
      await client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "profiles" });
      await client.invalidateQueries({ queryKey: ["profiles"] });
    },
    [client, navigate, reloadPreferences],
  );
}
