import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  type Vector3,
} from "three";

// The light her holographic computer casts (the landing-scene prototype):
// faint sheets of light from one of its lenses out to the four corners of
// what it projects (the screen, the keyboard), brightest at the lens and
// fading out, so each hologram is seen to come from it. In world space,
// moved every frame (`place`).

const COLOUR = new Color("#4fe6ff");

export function lightFan(brightness: number) {
  const geometry = new BufferGeometry();
  // Four triangles, lens to each pair of neighbouring corners.
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(4 * 3 * 3), 3));
  const colours = new Float32Array(4 * 3 * 3);
  for (let face = 0; face < 4; face++) {
    colours.set([COLOUR.r, COLOUR.g, COLOUR.b], face * 9);
    // (Dim at the far corners.)
    colours.set([COLOUR.r * 0.15, COLOUR.g * 0.15, COLOUR.b * 0.15], face * 9 + 3);
    colours.set([COLOUR.r * 0.15, COLOUR.g * 0.15, COLOUR.b * 0.15], face * 9 + 6);
  }
  geometry.setAttribute("color", new BufferAttribute(colours, 3));
  const material = new MeshBasicMaterial({
    blending: AdditiveBlending,
    depthWrite: false,
    opacity: brightness,
    side: DoubleSide,
    toneMapped: false,
    transparent: true,
    vertexColors: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const positions = geometry.getAttribute("position") as BufferAttribute;
  return {
    material,
    mesh,
    // From the lens to the corners (in order round the edge), at this
    // brightness (0 to 1 of its own).
    place(lens: Vector3, corners: Vector3[], bright: number) {
      corners.forEach((corner, face) => {
        const next = corners[(face + 1) % corners.length];
        positions.setXYZ(face * 3, lens.x, lens.y, lens.z);
        positions.setXYZ(face * 3 + 1, corner.x, corner.y, corner.z);
        positions.setXYZ(face * 3 + 2, next.x, next.y, next.z);
      });
      positions.needsUpdate = true;
      material.opacity = brightness * bright;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
