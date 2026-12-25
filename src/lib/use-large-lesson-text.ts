import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const queryKey = ["preferences", "largeLessonText"] as const;

// The student's choice to read lessons, their timeline and tests larger
// (SLJ-251), across all courses. Off by default; toggled by the Aa button in
// the player's bar (`LargerTextToggle`).
// Saved in the profile's preferences, never in browser storage, which every
// profile would share.
export function useLargeLessonText(): [boolean, (large: boolean) => void] {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey,
    queryFn: async () => (await window.preferences.get()).largeLessonText === true,
  });

  const setLarge = useCallback(
    (large: boolean) => {
      queryClient.setQueryData(queryKey, large);
      void window.preferences.set({ largeLessonText: large });
    },
    [queryClient],
  );

  return [data ?? false, setLarge];
}
