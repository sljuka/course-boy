import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useProfilesStateQuery } from "@/lib/profiles-queries";

// Reduce motion: no animation anywhere in the app. The intro's space scene shows
// one still frame, and the CSS animations in index.css stop.
//
// The computer's own setting decides, unless the person chose otherwise:
// - with a profile open, in Settings → Interface or on the intro screens,
//   kept in the profile's preferences (`reduceMotion`);
// - on the profile picker, before any profile is open, with the intro's
//   toggle, kept until the app closes (nothing personal goes into Chromium
//   storage, which every profile shares).
//
// The app's root sets `data-reduce-motion` on <html> while it's on
// (`useReduceMotionAttribute`), which is what index.css and
// `isMotionReduced()` read.

const SYSTEM_QUERY = "(prefers-reduced-motion: reduce)";
const ATTRIBUTE = "data-reduce-motion";
const queryKey = ["preferences", "reduceMotion"] as const;

// The person's choice wins; without one, the computer's setting.
export function resolveReduceMotion(choice: boolean | undefined, systemReduces: boolean): boolean {
  return choice ?? systemReduces;
}

// For code outside React (a scroll, a one-off effect): whether motion is off
// right now, as the app's root last set it.
export function isMotionReduced(): boolean {
  return document.documentElement.hasAttribute(ATTRIBUTE);
}

function subscribeToSystem(onChange: () => void) {
  const query = window.matchMedia(SYSTEM_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useSystemReducesMotion(): boolean {
  return useSyncExternalStore(subscribeToSystem, () => window.matchMedia(SYSTEM_QUERY).matches);
}

// The profile picker's choice, for this run of the app only.
let sessionChoice: boolean | undefined;
const sessionListeners = new Set<() => void>();

function subscribeToSession(onChange: () => void) {
  sessionListeners.add(onChange);
  return () => sessionListeners.delete(onChange);
}

function setSessionChoice(reduce: boolean) {
  sessionChoice = reduce;
  for (const listener of sessionListeners) listener();
}

export function useReduceMotion(): { reduce: boolean; setReduce: (reduce: boolean) => void } {
  const queryClient = useQueryClient();
  const { data: profilesState } = useProfilesStateQuery();
  const profileOpen = Boolean(profilesState?.active);
  const systemReduces = useSystemReducesMotion();
  const session = useSyncExternalStore(subscribeToSession, () => sessionChoice);
  const { data: saved } = useQuery({
    enabled: profileOpen,
    queryKey,
    queryFn: async () => (await window.preferences.get()).reduceMotion ?? null,
  });

  const setReduce = useCallback(
    (reduce: boolean) => {
      if (!profileOpen) {
        setSessionChoice(reduce);
        return;
      }
      queryClient.setQueryData(queryKey, reduce);
      void window.preferences.set({ reduceMotion: reduce });
    },
    [profileOpen, queryClient],
  );

  const choice = profileOpen ? (saved ?? undefined) : session;
  return { reduce: resolveReduceMotion(choice, systemReduces), setReduce };
}

// Mounted once, at the app's root: keeps `data-reduce-motion` on <html> in step.
export function useReduceMotionAttribute() {
  const { reduce } = useReduceMotion();
  useEffect(() => {
    document.documentElement.toggleAttribute(ATTRIBUTE, reduce);
  }, [reduce]);
}
