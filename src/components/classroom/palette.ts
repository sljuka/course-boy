import { useSyncExternalStore } from "react";

// The classroom's colors (the 3D prototype), one set for each of the app's
// themes. Three.js takes plain hex colors, so they live here rather than in
// the app's CSS variables (which are oklch); they're picked to sit with them.
export type ClassroomPalette = {
  background: string;
  floor: string;
  stage: string;
  stageEdge: string;
  wall: string;
  wallLight: string;
  wood: string;
  metal: string;
  pot: string;
  leaf: string;
  sparkles: string[];
  ambient: number;
};

const LIGHT: ClassroomPalette = {
  ambient: 1.4,
  background: "#efe9e1",
  floor: "#d9d1c6",
  leaf: "#5f8f4e",
  metal: "#b9b6b1",
  pot: "#b8664a",
  sparkles: ["#ffffff", "#ffd6ec", "#cfe3ff", "#fff3c4"],
  stage: "#e7e0d7",
  stageEdge: "#ffffff",
  wall: "#e2dacf",
  wallLight: "#fffaf0",
  wood: "#c98f62",
};

const DARK: ClassroomPalette = {
  ambient: 0.9,
  background: "#1d1b19",
  floor: "#2a2725",
  leaf: "#4f7a40",
  metal: "#c9c7c2",
  pot: "#9a5039",
  sparkles: ["#ffffff", "#ff9fd2", "#9fc4ff", "#fff0b0"],
  stage: "#3a3532",
  stageEdge: "#f4eee8",
  wall: "#252220",
  wallLight: "#fff6ea",
  wood: "#c58a64",
};

function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"], attributes: true });
  return () => observer.disconnect();
}

// The palette for the app's current theme (the `dark` class on <html>).
export function useClassroomPalette(): ClassroomPalette {
  const dark = useSyncExternalStore(subscribeToTheme, () => document.documentElement.classList.contains("dark"));
  return dark ? DARK : LIGHT;
}

// The students' and props' own colors, the same in both themes: clothes,
// hair and hats, like a costume. Kept here with the rest of the classroom's
// colors, not in the scene's markup.
export const DETAIL_COLORS = {
  book: "#c0392b",
  captainHair: "#231a14",
  captainHat: "#6b4a2f",
  eyes: "#1b1b1f",
  helmetEar: "#d9d6d1",
  shadow: "#000000",
  spikyHair: "#e8b04a",
  bunsHair: "#3a2418",
  visor: "#20242c",
} as const;
