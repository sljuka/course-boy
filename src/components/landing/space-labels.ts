import type { Object3D } from "three";

// What's out in space in the space scene (the landing-scene prototype):
// resting the cursor on a planet, a moon or the Sun shows its name in a
// small card beside it (its facts: space-bodies.ts), styled like the girl's
// wrist hologram. Each carries
// its label (`labelled`) and is found by how near the cursor is to its disc
// on screen, so even a dot a pixel wide can be found; the small ones wear a
// faint turning cube (HoverMarkers in space-hover.tsx) when the cursor comes
// near, brightening as it gets close and while their card is open. The near
// things (the ship, the bot, the girl) have no label but hide what's behind
// them (`blocksView`), found by a ray from the cursor. The names and
// sentences are in the locale files (spaceScene.bodies).

export const LABELS = [
  "jupiter",
  "io",
  "europa",
  "ganymede",
  "callisto",
  "sun",
  "mercury",
  "venus",
  "earth",
  "mars",
  "saturn",
  "uranus",
] as const;
export type SpaceLabel = (typeof LABELS)[number];

// Marks a thing with its label, its disc `radius` in world units (else its
// geometry's).
export function labelled(object: Object3D | undefined, key: SpaceLabel, radius?: number) {
  if (!object) return;
  object.userData.label = key;
  if (radius !== undefined) object.userData.labelRadius = radius;
}

// Marks a near thing that hides labelled ones behind it.
export function blocksView(object: Object3D | undefined) {
  if (object) object.userData.blocksView = true;
}

export type Hover = { key: SpaceLabel; x: number; y: number } | undefined;

// Where the cursor's label is: written in the scene, read by the label.
export function hoverStore() {
  let value: Hover;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: Hover) {
      if (next?.key === value?.key && next?.x === value?.x && next?.y === value?.y) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
export type HoverStore = ReturnType<typeof hoverStore>;
