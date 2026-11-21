import { useSyncExternalStore } from "react";

// What the classroom wrappers need before any 3D code loads (no Three.js
// here, so the app's main bundle stays without it).

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

export function useWindowVisible(): boolean {
  return useSyncExternalStore(subscribeToVisibility, () => document.visibilityState === "visible");
}

// Whether this browser can draw 3D at all (an old GPU or a VM may not):
// without it, the classroom isn't shown and the page looks as before.
export function canDraw3d(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}
