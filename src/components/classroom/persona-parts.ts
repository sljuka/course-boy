import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from "three";

// The 3D parts that make a student one of Matko's personas, where the shared
// body has no such shape (the rest is its outfit texture,
// scripts/classroom-outfits.mjs): the course girl's ponytail, the course
// bot's antenna and ear discs. (The course monster has a body of its own,
// round-monster.tsx.)
//
// Built in the scene's units, with +y up and +z the face's direction, from the
// head bone's origin at the base of the head (student.tsx attaches them).
// The head reaches about 0.45 above it and 0.2 to each side.

export type Persona = "course-boy" | "course-girl" | "course-bot" | "course-monster";

const PART_COLORS = {
  boyHood: "#3566c4",
  boyHoodInside: "#2a529e",
  botBody: "#aeb5bd",
  botLight: "#f08a3c",
  girlHair: "#6b4226",
  scrunchie: "#e2557f",
} as const;

function part(geometry: BufferGeometry, color: string, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]) {
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.7 }));
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  return mesh;
}

export function personaParts(persona: Persona): Group | null {
  const group = new Group();
  switch (persona) {
    case "course-girl": {
      // A high ponytail: a tuft growing out of the back of the crown, a
      // scrunchie, then shrinking spheres swinging back and down, close to
      // the head so it reads as attached from every side.
      group.add(part(new SphereGeometry(0.075, 14, 10), PART_COLORS.girlHair, [0, 0.39, -0.1]));
      group.add(part(new TorusGeometry(0.05, 0.022, 8, 16), PART_COLORS.scrunchie, [0, 0.39, -0.15], [0.9, 0, 0]));
      for (const [y, z, radius] of [
        [0.38, -0.19, 0.072],
        [0.33, -0.24, 0.068],
        [0.26, -0.27, 0.06],
        [0.18, -0.28, 0.05],
        [0.11, -0.26, 0.04],
      ]) {
        group.add(part(new SphereGeometry(radius, 14, 10), PART_COLORS.girlHair, [0, y, z]));
      }
      return group;
    }
    case "course-bot":
      // An antenna with an orange tip, and a disc over each ear: placed on its
      // wide, short head (HEAD_SHAPE in student.tsx).
      group.add(part(new CylinderGeometry(0.012, 0.012, 0.14, 8), PART_COLORS.botBody, [0, 0.41, 0]));
      group.add(part(new SphereGeometry(0.035, 12, 10), PART_COLORS.botLight, [0, 0.49, 0]));
      for (const side of [1, -1]) {
        group.add(part(new CylinderGeometry(0.075, 0.075, 0.05, 18), PART_COLORS.botBody, [side * 0.2, 0.17, 0], [0, 0, Math.PI / 2]));
      }
      return group;
    case "course-boy":
      // All in the outfit (hoodie, messy hair); the hood is on the neck
      // (personaNeckParts).
      return null;
    case "course-monster":
      // Its own body (round-monster.tsx).
      return null;
  }
}

// Parts on the neck bone, which follow the body rather than the head (a hood
// stays put when the head turns). Same units and axes as above, from the
// neck bone's origin, at the top of the shoulders.
export function personaNeckParts(persona: Persona): Group | null {
  if (persona !== "course-boy") return null;
  const group = new Group();
  // The hood, down on his back: a thick roll round the back of the neck, and
  // the hood's bag hanging below it, its opening a darker blue.
  const roll = part(new TorusGeometry(0.14, 0.055, 10, 24, Math.PI), PART_COLORS.boyHood, [0, 0.03, -0.01], [-Math.PI / 2, 0, 0]);
  group.add(roll);
  const bag = part(new SphereGeometry(0.15, 18, 14), PART_COLORS.boyHood, [0, -0.06, -0.15]);
  bag.scale.set(1.15, 0.9, 0.5);
  group.add(bag);
  const opening = part(new SphereGeometry(0.11, 16, 12), PART_COLORS.boyHoodInside, [0, -0.02, -0.12]);
  opening.scale.set(1.1, 0.75, 0.45);
  group.add(opening);
  return group;
}
