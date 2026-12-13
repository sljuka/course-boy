// The space scene's files (the landing-scene prototype), made in Blender
// (living-room-draft.blend, scene "Space") and exported to
// src/assets/landing/local/space/, which is git-ignored until the generated
// girl's rights are settled: the sky as a 360° picture (sky.jpg), everything
// near as one glTF (space.gltf, its .bin and textures), and where the hoses,
// the bright stars, the sun and the camera are (space.json). The ship is
// modelled on its own and exported on its own (ship.glb): the scene keeps
// only where it is ("ship") and where the bot sits in it ("space bot rig").
// It's now the trawler (trawler.blend: its hull from an image-to-3D draft,
// its sliding roof, crane and cabin made in Blender; exported with the roof
// open, and the cargo bay's doors closed in code), which marks its own hose and tether points, beacon and lights; the
// shuttle before it (ship.blend) is kept outside the app, with the other drafts. The bot is its own model
// (src/assets/landing/bot/course-bot.glb), and its wave one of its clips (clips.glb, `wave`); an older export
// that still carries its own bot and wave keeps working.
// Her holographic computer is modelled on its own too (computer.blend,
// computer.glb): the scene keeps where it floats ("computer").
// Callisto's surface is drawn in code once and saved beside them
// (callisto.jpg and callisto-heights.png, by scripts/bake-callisto.mjs).
//
// No Three.js here, so the onboarding layout can ask whether the scene is
// there without loading it.

export type SpaceLayout = {
  hose: [number, number, number][];
  hoseRadius: number;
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

const URLS = import.meta.glob("/src/assets/landing/local/space/*.{gltf,glb,bin,jpg,png}", {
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

export const hasSpaceScene = Boolean(
  SPACE_LAYOUT &&
    SPACE_FILES["space.gltf"] &&
    SPACE_FILES["ship.glb"] &&
    SPACE_FILES["computer.glb"] &&
    SPACE_FILES["sky.jpg"] &&
    SPACE_FILES["callisto.jpg"] &&
    SPACE_FILES["callisto-heights.png"],
);
