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
  ambient: number;
  // The wooden floor (wood-floor.ts): its boards' colour, and the seams'
  // and grain's.
  wood: string;
  woodDark: string;
  // The neon sign (neon-sign.tsx): its tube's core, its glow (also its light's
  // colour), and whether it adds light to the wall (dark) or is painted over
  // it (light, where adding light would wash it out to white).
  neonCore: string;
  neonGlow: string;
  neonAdditive: boolean;
};

const LIGHT: ClassroomPalette = {
  ambient: 1.4,
  background: "#efe9e1",
  wood: "#c9a27a",
  woodDark: "#8a6646",
  floor: "#d9d1c6",
  neonAdditive: false,
  neonCore: "#ff7fc4",
  neonGlow: "#e0368f",
  stage: "#e7e0d7",
  stageEdge: "#ffffff",
  wall: "#e2dacf",
  wallLight: "#fffaf0",
};

const DARK: ClassroomPalette = {
  ambient: 0.9,
  background: "#1d1b19",
  wood: "#5b4230",
  woodDark: "#2e2118",
  floor: "#2a2725",
  neonAdditive: true,
  neonCore: "#ffe9f6",
  neonGlow: "#ff3fae",
  stage: "#3a3532",
  stageEdge: "#f4eee8",
  wall: "#252220",
  wallLight: "#fff6ea",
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

// The props' own colors, the same in both themes. Kept here with the rest of
// the classroom's colors, not in the scene's markup.
export const DETAIL_COLORS = {
  // The stage light (stage-light.tsx): warm white.
  stageLight: "#fff1dc",
} as const;
