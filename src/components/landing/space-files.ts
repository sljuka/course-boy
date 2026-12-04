// The space scene's files (the landing-scene prototype), made in Blender
// (living-room-draft.blend, scene "Space") and exported to
// src/assets/landing/local/space/, which is git-ignored until the generated
// girl's rights are settled: the sky as a 360° picture (sky.jpg), everything
// near as one glTF (space.gltf, its .bin and textures), and where the hoses,
// the bright stars, the sun and the camera are (space.json).
//
// No Three.js here, so the onboarding layout can ask whether the scene is
// there without loading it.

export type SpaceLayout = {
  hose: [number, number, number][];
  hoseRadius: number;
  tether: [number, number, number][];
  tetherRadius: number;
  brightStars: { position: [number, number, number]; radius: number }[];
  sun: {
    position: [number, number, number];
    radius: number;
    glowRadius: number;
  };
  atmosphereRadius: number;
  camera: {
    position: [number, number, number];
    forward: [number, number, number];
    lens: number;
    sensor: number;
  };
};

const URLS = import.meta.glob("/src/assets/landing/local/space/*.{gltf,bin,jpg}", {
  eager: true,
  import: "default",
  query: "?url",
}) as Record<string, string>;
const LAYOUTS = import.meta.glob("/src/assets/landing/local/space/space.json", {
  eager: true,
  import: "default",
}) as Record<string, SpaceLayout>;

// Each file's URL by its name, as the glTF refers to it.
export const SPACE_FILES: Record<string, string> = Object.fromEntries(
  Object.entries(URLS).map(([path, url]) => [path.split("/").pop() ?? path, url]),
);
export const SPACE_LAYOUT: SpaceLayout | undefined = Object.values(LAYOUTS)[0];

export const hasSpaceScene = Boolean(SPACE_LAYOUT && SPACE_FILES["space.gltf"] && SPACE_FILES["sky.jpg"]);
