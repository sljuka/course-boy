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
// bot's antenna and ear discs, the course monster's antennae.
//
// Built in the scene's units, with +y up and +z the face's direction, from the
// head bone's origin at the base of the head (student.tsx attaches them).
// The head reaches about 0.45 above it and 0.2 to each side.

export type Persona = "course-boy" | "course-girl" | "course-bot" | "course-monster";

const PART_COLORS = {
  botBody: "#aeb5bd",
  botLight: "#f08a3c",
  girlHair: "#6b4226",
  monster: "#5fae56",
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
      // A high ponytail: a scrunchie at the back of the crown, then shrinking
      // spheres swinging back and down.
      group.add(part(new TorusGeometry(0.05, 0.022, 8, 16), PART_COLORS.scrunchie, [0, 0.41, -0.19], [0.6, 0, 0]));
      for (const [y, z, radius] of [
        [0.42, -0.25, 0.075],
        [0.37, -0.31, 0.07],
        [0.3, -0.34, 0.062],
        [0.22, -0.35, 0.052],
        [0.14, -0.33, 0.04],
      ]) {
        group.add(part(new SphereGeometry(radius, 14, 10), PART_COLORS.girlHair, [0, y, z]));
      }
      return group;
    }
    case "course-bot":
      // An antenna with an orange tip, and a disc over each ear.
      group.add(part(new CylinderGeometry(0.012, 0.012, 0.16, 8), PART_COLORS.botBody, [0, 0.52, 0]));
      group.add(part(new SphereGeometry(0.035, 12, 10), PART_COLORS.botLight, [0, 0.61, 0]));
      for (const side of [1, -1]) {
        group.add(part(new CylinderGeometry(0.075, 0.075, 0.05, 18), PART_COLORS.botBody, [side * 0.22, 0.22, 0], [0, 0, Math.PI / 2]));
      }
      return group;
    case "course-monster":
      // Two antennae leaning out, each with a knob.
      for (const side of [1, -1]) {
        group.add(part(new CylinderGeometry(0.014, 0.018, 0.2, 8), PART_COLORS.monster, [side * 0.12, 0.52, 0], [0, 0, side * -0.4]));
        group.add(part(new SphereGeometry(0.045, 12, 10), PART_COLORS.monster, [side * 0.16, 0.62, 0]));
      }
      return group;
    case "course-boy":
      // All in the outfit: hoodie, messy hair, a wink.
      return null;
  }
}
