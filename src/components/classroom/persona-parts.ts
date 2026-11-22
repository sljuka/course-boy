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
        group.add(part(new CylinderGeometry(0.075, 0.075, 0.05, 18), PART_COLORS.botBody, [side * 0.25, 0.17, 0], [0, 0, Math.PI / 2]));
      }
      return group;
    case "course-boy":
      // All in the outfit: hoodie, messy hair, a wink.
      return null;
    case "course-monster":
      // Its own body (round-monster.tsx).
      return null;
  }
}
