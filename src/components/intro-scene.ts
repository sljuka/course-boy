import { useSyncExternalStore } from "react";

import { hasSpaceScene } from "@/components/landing/space-files";

// The intro screens' scene (intro-backdrop.tsx) and the theme round it.

// The space scene shows behind the intro screens where its local files are
// (git-ignored for now, space-files.ts); without them, no scene shows.
export const INTRO_IS_SPACE = hasSpaceScene;

// Space is dark: over it the intro screens are always in the dark theme
// (IntroScreen in onboarding-layout.tsx), whatever the app's, so a light
// theme's fade doesn't wash the scene out; and so is the window's frame round
// them, its title bar and status bar, while one shows (useIntroFrameDark).
export const INTRO_IS_DARK = INTRO_IS_SPACE;

// How many intro screens show the scene now (one, or none; two for a moment
// while one hands it to the next), for the frame.
let showing = 0;
const listeners = new Set<() => void>();
export function setIntroShowing(change: number) {
  showing += change;
  listeners.forEach((listener) => listener());
}

// Whether the window's frame is in the dark theme for an intro screen.
export function useIntroFrameDark() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => INTRO_IS_DARK && showing > 0,
  );
}
