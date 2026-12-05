import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  BackSide,
  CatmullRomCurve3,
  DoubleSide,
  type DirectionalLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  PointLight,
  PropertyBinding,
  Quaternion,
  SRGBColorSpace,
  SphereGeometry,
  type Sprite,
  TextureLoader,
  TubeGeometry,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { addModelFiles, manager } from "@/components/classroom/model-files";
import { Ticker } from "@/components/classroom/motion";
import { SPACE_FILES, SPACE_LAYOUT, type SpaceLayout } from "@/components/landing/space-files";
import { blinking, botEyes, botMoment, desk, SCREEN_GLOW } from "@/components/landing/space-bot";
import { callistoView, drawnRadius, type SpaceView, sunFromCallisto } from "@/components/landing/space-callisto";
import { TAP, TAP_HIT, WristHologram } from "@/components/landing/space-hologram";
import { PlanetMoons } from "@/components/landing/space-moons";
import { reshapeNose } from "@/components/landing/space-ship";
import { ShootingStars } from "@/components/landing/space-shooting-stars";
import { Stars } from "@/components/landing/space-stars";
import {
  glowTexture,
  ICE,
  planetTexture,
  rimTexture,
  ringTexture,
  callistoTexture,
  rockyTexture,
  starTexture,
} from "@/components/landing/space-textures";

// The landing scene in space (the prototype): the course girl in a slim
// suit floats by her ship, writing in a notepad, facing a banded planet, its
// moon and its sun; the bot looks out of the ship's window, and the monsters
// float about in bubbles, minding their own business (she never notices
// them). Made in Blender (space-files.ts).
//
// The far sky is a 360° picture on the inside of a sphere that moves with
// the camera, so it stays at infinity; everything near is the glTF. Dragging
// turns the view all round, and the wheel moves the camera towards her or
// away.
//
// What moves: she floats and writes, now and then looking up at the planet;
// her hose sways; the planet turns, its moons go slowly round it
// (space-moons.tsx); the sun
// breathes; the bright stars twinkle and now and then a shooting star
// streaks by (space-shooting-stars.tsx);
// two monsters toss a crumb, the others bob; the bot tilts its head; the
// ship's beacon blinks and its cabin light flickers. With motion off
// (Reduce motion), it all holds still.

addModelFiles(SPACE_FILES);

// Dragging on the scene turns the view where she floats, like turning your
// head: all the way round sideways, and up or down up to LOOK_UP_DOWN from
// level (so it never flips over at the poles). TURN is radians per pixel
// dragged.
const TURN = 0.003;
const LOOK_UP_DOWN = 1.2;
// Zooming (the wheel over the scene) moves the camera along Blender's view
// towards her or away, in and out from where it starts. Distances are from
// her (metres): it starts back from Blender's camera by START_BACK, and goes
// from CLOSEST to FARTHEST. ZOOM_STEP is how much a wheel notch (100 px)
// changes the distance (a share of it, so near and far feel alike).
const START_BACK = (0.8 + 3.7) * 1.3 - 3.7;
const CLOSEST = 2.6;
const FARTHEST = 14;
const ZOOM_STEP = 0.12;
// The lens: a little wider than Blender's.
const WIDER = 1.2;
// How far she's turned from how she faces in Blender (radians, about the
// vertical): about facing the planet, her back to the view, then 15° to her
// left. (0.6 turned her towards the camera, so she read as side-on.)
const GIRL_TURN = 0.15 + (15 * Math.PI) / 180;
// How quickly the view catches up with a drag and the wheel (per frame, at
// about 30 frames a second): a short glide after letting go.
const EASE = 0.25;

// The near things' names in the glTF that the scene moves or changes.
const NAMES = {
  botRig: "space bot rig",
  catchA: "space monster catch a rig",
  catchB: "space monster catch b rig",
  crumb: "crumb",
  drifting: "space monster drifting rig",
  girlBody: "space generated-girl",
  girlRig: "space girl rig",
  moon: "moon.001",
  packFitting: "hose fitting pack",
  planet: "planet",
  ship: "ship",
  shipFitting: "hose fitting ship",
  sleeping: "space monster sleeping rig",
  sun: "star",
};
// Leftovers from the living room the export picked up; her notepad and
// pen: she works on a wrist hologram instead (space-hologram.tsx), which
// floats where the notepad was; and the bot's legs and shoes, which only
// the window should frame but which poke out under the ship's hull.
const STRAY = [
  "shelf book",
  "mug",
  "notepad back",
  "writing",
  "space pen",
  "space course-bot Casual_Legs",
  "space course-bot Shoes",
];
const NOTEPAD = "notepad";

// Each monster's colours (linear, as in Blender): its body and its spots.
// The sleeping one's eyes are closed: its eye is the body's colour.
const MONSTERS: {
  rig: string;
  body: [number, number, number];
  spot: [number, number, number];
  asleep?: boolean;
}[] = [
  {
    body: [0.3, 0.55, 0.9],
    rig: "space monster catch a rig",
    spot: [0.2, 0.38, 0.75],
  },
  {
    body: [0.95, 0.85, 0.3],
    rig: "space monster catch b rig",
    spot: [0.85, 0.65, 0.15],
  },
  {
    body: [0.95, 0.55, 0.2],
    rig: "space monster drifting rig",
    spot: [0.8, 0.38, 0.1],
  },
  {
    asleep: true,
    body: [0.95, 0.55, 0.7],
    rig: "space monster sleeping rig",
    spot: [0.8, 0.38, 0.55],
  },
];

// Gives each monster its own colours: the export gives them all the
// standard monster's.
function colourMonsters(find: (name: string) => Object3D | undefined) {
  for (const { asleep, body, rig, spot } of MONSTERS) {
    find(rig)?.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const recolour = (material: Material) => {
        const colour =
          material.name === "monster body" ||
          (asleep && material.name.startsWith("monster eye")) ||
          (asleep && material.name === "monster pupil")
            ? body
            : material.name === "monster spot"
              ? spot
              : undefined;
        if (!colour) return material;
        const copy = (material as MeshStandardMaterial).clone();
        copy.color.setRGB(...colour);
        copy.map = null;
        return copy;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(recolour) : recolour(mesh.material);
    });
  }
}

// The scene's light colours: a dim cool fill from space, the sun's
// warm white, and a soft warm fill from the ship's side.
const LIGHT = {
  ambient: "#b9b2dc",
  fill: "#ffd0a0",
  key: "#f4f2ff",
  sun: "#fff0dc",
};

// Below this height on her body, she wears the suit: white fabric, its folds
// kept from the clothes' shading (as in Blender, at 1.04 of her own 1.35 m;
// the export places her mesh as she stands, scaled 1.3 and 1 m lower).
const SUIT_BELOW = 1.04 * 1.3 - 1;

function useSpaceModel() {
  const gltf = useLoader(GLTFLoader, SPACE_FILES["space.gltf"], (loader) => {
    loader.manager = manager;
  });
  return useMemo(() => {
    const scene = gltf.scene;
    // The loader makes names safe for animation paths (spaces become
    // underscores, dots go), so they're looked up the same way.
    const find = (name: string) => scene.getObjectByName(PropertyBinding.sanitizeNodeName(name));
    scene.traverse((object) => {
      if (STRAY.some((stray) => object.name.startsWith(PropertyBinding.sanitizeNodeName(stray)))) object.visible = false;
      const mesh = object as Mesh;
      // Posed skins are where their bones put them, not where their bounds
      // say.
      if (mesh.isMesh) mesh.frustumCulled = false;
    });
    // The sun is drawn as a glow instead (Sun).
    const sun = find(NAMES.sun);
    if (sun) sun.visible = false;
    // Kept, hidden, as the mark of her wrist for the hologram.
    const notepad = find(NOTEPAD);
    if (notepad) notepad.visible = false;

    const planet = find(NAMES.planet) as Mesh | undefined;
    if (planet) {
      planet.scale.multiplyScalar(PLANET_SCALE);
      const bands = planetTexture();
      planet.material = new MeshStandardMaterial({
        emissive: "#ffffff",
        emissiveIntensity: 0.32,
        emissiveMap: bands,
        map: bands,
        roughness: 0.95,
      });
    }
    const moon = find(NAMES.moon) as Mesh | undefined;
    if (moon)
      moon.material = new MeshStandardMaterial({
        color: "#9a958f",
        emissive: "#2a2725",
        roughness: 1,
      });

    scene.traverse((object) => {
      const material = (object as Mesh).material as MeshStandardMaterial | undefined;
      if (material?.name === "ship window glass") material.emissiveIntensity = 0.25;
    });

    // A smooth nose instead of the dome on the hull's square end.
    reshapeNose(find("nose"), find("cockpit windows"), find("belly"));
    colourMonsters(find);
    find(NAMES.girlBody)?.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.isMesh) wearSuit(mesh.material as Material);
    });
    return { find, scene };
  }, [gltf.scene]);
}

// Turns what she wears below SUIT_BELOW into the suit's white fabric.
function wearSuit(material: Material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vSuitHeight;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSuitHeight = position.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vSuitHeight;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        if (vSuitHeight < ${SUIT_BELOW.toFixed(3)}) {
          float shade = clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.35, 0.0, 1.0);
          diffuseColor.rgb = mix(vec3(0.72, 0.73, 0.76), vec3(0.95, 0.95, 0.96), shade);
        }`,
      );
  };
  material.needsUpdate = true;
}

// The far sky: the 360° picture, inside a sphere centred on the camera.
function Sky() {
  const texture = useLoader(TextureLoader, SPACE_FILES["sky.jpg"]);
  texture.colorSpace = SRGBColorSpace;
  const camera = useThree((state) => state.camera);
  const sphere = useRef<Mesh>(null);
  useFrame(() => sphere.current?.position.copy(camera.position));
  return (
    // Turned so the picture's middle is ahead, as it was rendered.
    <mesh ref={sphere} renderOrder={-1} rotation={[0, Math.PI / 2, 0]}>
      <sphereGeometry args={[4500, 64, 32]} />
      <meshBasicMaterial depthWrite={false} map={texture} side={BackSide} toneMapped={false} />
    </mesh>
  );
}

const v = (point: [number, number, number]) => new Vector3(...point);

// The camera: placed as in Blender, turned by dragging and moved nearer or
// further by the wheel. The lens keeps Blender's sideways view, whatever the window's shape.
// A drag is the person moving it, so it works with motion off too, without
// the glide.
function CameraRig({ layout, moving }: { layout: SpaceLayout; moving: boolean }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  // The turn from Blender's view (radians, sideways and up), where the drag
  // asks for and where the view is on its way there.
  const turnGoal = useRef({ pitch: 0, yaw: 0 });
  const turn = useRef({ pitch: 0, yaw: 0 });
  const base = useMemo(() => {
    const forward = v(layout.camera.forward).normalize();
    const from = v(layout.camera.position);
    // How far ahead of Blender's camera she is, along its view (her
    // backpack, where the hose starts).
    const ahead = v(layout.hose[0]).sub(from).dot(forward);
    return {
      distance: ahead + START_BACK,
      // The point on the view's line level with her: the camera moves along
      // the line, this far from it.
      focus: from.addScaledVector(forward, ahead),
      forward,
      pitch: Math.asin(forward.y),
      yaw: Math.atan2(forward.x, -forward.z),
    };
  }, [layout]);
  const distanceGoal = useRef(base.distance);
  const distance = useRef(base.distance);

  useEffect(() => {
    let last: { x: number; y: number } | undefined;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      last = { x: event.clientX, y: event.clientY };
      // Keeps the drag while the cursor crosses the intro's content.
      element.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (!last) return;
      const goal = turnGoal.current;
      goal.yaw -= (event.clientX - last.x) * TURN;
      goal.pitch = Math.min(
        LOOK_UP_DOWN - base.pitch,
        Math.max(-LOOK_UP_DOWN - base.pitch, goal.pitch + (event.clientY - last.y) * TURN),
      );
      last = { x: event.clientX, y: event.clientY };
      invalidate();
    };
    const onUp = (event: PointerEvent) => {
      last = undefined;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const step = (event.deltaY / 100) * ZOOM_STEP * (event.ctrlKey ? 3 : 1);
      distanceGoal.current = Math.min(FARTHEST, Math.max(CLOSEST, distanceGoal.current * Math.exp(step)));
      invalidate();
    };
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
      element.removeEventListener("wheel", onWheel);
    };
  }, [base, element, invalidate]);

  const target = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const ease = moving ? EASE : 1;
    const gaps = [
      turnGoal.current.yaw - turn.current.yaw,
      turnGoal.current.pitch - turn.current.pitch,
      distanceGoal.current - distance.current,
    ];
    turn.current.yaw += gaps[0] * ease;
    turn.current.pitch += gaps[1] * ease;
    distance.current += gaps[2] * ease;
    // Still gliding: ask for the next frame (the Ticker stops with motion off).
    if (gaps.some((gap) => Math.abs(gap) > 0.0005)) invalidate();

    const yaw = base.yaw + turn.current.yaw;
    const pitch = base.pitch + turn.current.pitch;
    camera.position.copy(base.focus).addScaledVector(base.forward, -distance.current);
    target.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(camera.position);
    camera.lookAt(target);

    const sideways = 2 * Math.atan(layout.camera.sensor / 2 / layout.camera.lens);
    const aspect = size.width / Math.max(size.height, 1);
    const fov = (2 * Math.atan((Math.tan(sideways / 2) * WIDER) / aspect) * 180) / Math.PI;
    if (Math.abs(camera.fov - fov) > 0.001 || camera.far !== 6000) {
      camera.fov = fov;
      camera.far = 6000;
      camera.near = 0.05;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

// A Saturn's pale golds.
const SATURN: Parameters<typeof planetTexture>[0] = [
  [0, [176, 150, 104]],
  [0.3, [222, 200, 152]],
  [0.55, [200, 172, 122]],
  [0.8, [236, 220, 182]],
  [1, [190, 160, 112]],
];

// The banded planet in front of her is drawn this much bigger than modelled
// in Blender (its air and the moon's orbit with it).
const PLANET_SCALE = 1.2;

// The other planets, out where the view only goes when it's turned: each
// at a turn from Blender's view (radians: sideways, to the right, and up),
// a distance and a radius (metres). A ringed one to the right and behind, a
// small ice giant to the left and below, and a small rocky one behind and
// above, with a tiny moon. Small enough to be barely there: far-off specks.
const FAR_PLANETS = [
  { distance: 900, kind: "ringed", radius: 7, turn: [2.1, 0.15] },
  { distance: 520, kind: "ice", radius: 2.5, turn: [-1.75, -0.2] },
  { distance: 1400, kind: "rocky", radius: 6, turn: [3.14, 0.35] },
] as const;

function FarPlanets({ layout, moving }: { layout: SpaceLayout; moving: boolean }) {
  const planets = useMemo(() => {
    const forward = v(layout.camera.forward).normalize();
    const yaw = Math.atan2(forward.x, -forward.z);
    const pitch = Math.asin(forward.y);
    const from = v(layout.camera.position);
    return FAR_PLANETS.map(({ distance, kind, radius, turn: [sideways, up] }) => {
      const y = yaw + sideways;
      const p = pitch + up;
      const position = new Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p))
        .multiplyScalar(distance)
        .add(from);
      const map = kind === "ringed" ? planetTexture(SATURN, 0.6) : kind === "ice" ? planetTexture(ICE, 0.85) : rockyTexture();
      const material = new MeshStandardMaterial({
        emissive: "#ffffff",
        emissiveIntensity: 0.22,
        emissiveMap: map,
        map,
        roughness: 1,
      });
      return { kind, material, position, radius };
    });
  }, [layout]);
  const rings = useMemo(() => {
    const texture = ringTexture(1.3 / 2.3);
    return new MeshStandardMaterial({
      alphaTest: 0.02,
      depthWrite: false,
      emissive: "#ffffff",
      emissiveIntensity: 0.3,
      emissiveMap: texture,
      map: texture,
      side: DoubleSide,
      transparent: true,
    });
  }, []);
  const spins = useRef<(Mesh | null)[]>([]);
  const moon = useRef<Mesh>(null);

  useFrame((state) => {
    const t = moving ? state.clock.elapsedTime : 0;
    spins.current.forEach((mesh, index) => {
      if (mesh) mesh.rotation.y = t * (0.01 + index * 0.004);
    });
    const rocky = planets[2];
    if (moon.current) {
      const angle = t * 0.02 + 1;
      moon.current.position.set(
        Math.cos(angle) * rocky.radius * 1.9,
        Math.sin(angle) * rocky.radius * 0.3,
        Math.sin(angle) * rocky.radius * 1.9,
      );
    }
  });

  return (
    <>
      {planets.map(({ kind, material, position, radius }, index) => (
        <group key={kind} position={position}>
          <mesh
            material={material}
            ref={(mesh) => {
              spins.current[index] = mesh;
            }}
            rotation={[0.2, 0, 0.1]}
          >
            <sphereGeometry args={[radius, 48, 24]} />
          </mesh>
          {kind === "ringed" && (
            <mesh material={rings} rotation={[-Math.PI / 2 + 0.45, 0, 0.25]}>
              <ringGeometry args={[radius * 1.3, radius * 2.3, 128, 1]} />
            </mesh>
          )}
          {kind === "rocky" && (
            <mesh ref={moon}>
              <sphereGeometry args={[radius * 0.17, 24, 12]} />
              <meshStandardMaterial color={MOON_COLOUR} roughness={1} />
            </mesh>
          )}
        </group>
      ))}
    </>
  );
}
const MOON_COLOUR = "#a29a92";

// A glow that always faces the camera.
function Glow({
  color,
  opacity = 1,
  position,
  size,
  spriteRef,
  texture,
}: {
  color?: string;
  opacity?: number;
  position: Vector3;
  size: number;
  spriteRef?: React.Ref<Sprite>;
  texture: ReturnType<typeof glowTexture>;
}) {
  return (
    <sprite position={position} ref={spriteRef} scale={[size, size, 1]}>
      <spriteMaterial
        blending={AdditiveBlending}
        color={color}
        depthWrite={false}
        map={texture}
        opacity={opacity}
        toneMapped={false}
        transparent
      />
    </sprite>
  );
}

// A hose as a tube through its points, rebuilt as its ends move.
function useTube(radius: number, color: string) {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(() => new MeshStandardMaterial({ color, roughness: 0.6 }), [color]);
  const update = (points: Vector3[]) => {
    if (!mesh.current) return;
    mesh.current.geometry.dispose();
    mesh.current.geometry = new TubeGeometry(new CatmullRomCurve3(points), 64, radius, 8, false);
  };
  return { material, mesh, update };
}

type Moving = {
  object: Object3D;
  position: Vector3;
  quaternion: Quaternion;
};
const hold = (object: Object3D | undefined): Moving | undefined =>
  object && {
    object,
    position: object.position.clone(),
    quaternion: object.quaternion.clone(),
  };

const smooth = (x: number) => {
  const clamped = Math.min(Math.max(x, 0), 1);
  return clamped * clamped * (3 - 2 * clamped);
};

// The girl's rhythm: she writes for a while (WRITE seconds, a different
// stretch each time, so it never feels like a metronome), then lifts her
// head to the planet for LOOK seconds, then back down. Gives how far up her
// head is at time t: 0 writing, 1 looking. The stretches are drawn from a
// fixed hash of the cycle's number, so every launch moves the same way.
const WRITE: [number, number] = [9, 15];
const LOOK: [number, number] = [7, 10];
const RAISE = 2.2; // seconds to lift (or lower) her head, slowly
const vary = (cycle: number, salt: number) => {
  const x = Math.sin(cycle * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const within = ([low, high]: [number, number], f: number) => low + (high - low) * f;
const lookingUp = (t: number) => {
  let start = 0;
  for (let cycle = 0; ; cycle++) {
    const write = within(WRITE, vary(cycle, 1));
    const look = within(LOOK, vary(cycle, 2));
    const end = start + write + RAISE + look + RAISE;
    if (t < end) {
      const since = t - start - write; // since she stopped writing
      return smooth(since / RAISE) - smooth((since - RAISE - look) / RAISE);
    }
    start = end;
  }
};

// Everything near, and what moves in it.
function Scene({ layout, moving, view }: { layout: SpaceLayout; moving: boolean; view: SpaceView }) {
  const { find, scene } = useSpaceModel();
  const invalidate = useThree((state) => state.invalidate);
  const textures = useMemo(
    () => ({
      air: rimTexture("#ffd9a0", 0.82),
      star: starTexture(),
      sunGlow: glowTexture("#fff1d6"),
    }),
    [],
  );
  const hose = useTube(layout.hoseRadius, "#eeeae4");
  const tether = useTube(Math.max(layout.tetherRadius, 0.012), "#d9d2c8");
  const sunGlow = useRef<Sprite>(null);
  const sunLight = useRef<DirectionalLight>(null);
  const stars = useRef<(Sprite | null)[]>([]);

  const parts = useMemo(() => {
    const girlRig = find(NAMES.girlRig);
    // Turned about to face the planet (GIRL_TURN).
    girlRig?.rotateOnWorldAxis(new Vector3(0, 1, 0), GIRL_TURN);
    const bone = (rig: Object3D | undefined, name: string) => {
      let found: Object3D | undefined;
      rig?.traverse((object) => {
        // Every rig has the same bone names, so the loader numbers the
        // repeats (Head, Head_1, …): the rig's own is whichever it holds.
        if (!found && new RegExp(`^${PropertyBinding.sanitizeNodeName(name)}(_\\d+)?$`).test(object.name)) found = object;
      });
      return hold(found);
    };
    const planet = find(NAMES.planet);
    const moon = find(NAMES.moon);
    const ship = find(NAMES.ship);
    const catchA = find(NAMES.catchA);
    const catchB = find(NAMES.catchB);
    const crumb = find(NAMES.crumb);
    // The ship's warm light (in its own units): the cabin's, flickering, a
    // spill out of the window, and a beacon on the hull above the window
    // that blinks. The window's glass only glows faintly, so the bot shows
    // through it.
    const cabin = new PointLight("#ffa860", 1.5, 0, 2);
    cabin.position.set(-0.2, 0.35, 0.3);
    const spill = new PointLight("#ffb070", 1.5, 0, 2);
    spill.position.set(-0.2, 0, 2.2);
    const beacon = new Mesh(new SphereGeometry(0.045, 12, 8), new MeshBasicMaterial({ color: "#ff5a4a", toneMapped: false }));
    beacon.position.set(0.9, 0.78, 1.3);
    ship?.add(cabin, spill, beacon);
    // The bot works at its desk with round eyes, and now and then waves
    // (space-bot.ts).
    const botRig = find(NAMES.botRig);
    const botHead = bone(botRig, "Head");
    return {
      beacon,
      cabin,
      botArms: [bone(botRig, "LeftArm"), bone(botRig, "RightArm")],
      botDesk: desk(botRig, botHead?.object),
      botEyes: botEyes(botRig),
      botHead,
      botForearm: bone(botRig, "LeftForeArm"),
      botHand: bone(botRig, "LeftHand"),
      botNeck: bone(botRig, "Neck"),
      catchA: hold(catchA),
      catchB: hold(catchB),
      crumb: hold(crumb),
      drifting: hold(find(NAMES.drifting)),
      girl: hold(girlRig),
      girlHead: bone(girlRig, "Head"),
      girlHand: bone(girlRig, "RightHand"),
      notepad: find(NOTEPAD),
      moon: hold(moon),
      // (Its orbit grows with the planet, so it stays clear of it.)
      moonOffset: moon && planet ? moon.position.clone().sub(planet.position).multiplyScalar(PLANET_SCALE) : new Vector3(),
      packFitting: find(NAMES.packFitting),
      planet: hold(planet),
      ship,
      shipFitting: find(NAMES.shipFitting),
      sleeping: hold(find(NAMES.sleeping)),
      // The crumb flies between the two catchers' hands, round its place.
      throwFrom: crumb && catchA && catchB ? crumb.position.clone().lerp(catchA.position, 0.35) : undefined,
      throwTo: crumb && catchA && catchB ? crumb.position.clone().lerp(catchB.position, 0.35) : undefined,
    };
  }, [find]);

  // The view from Callisto (space-callisto.ts): where the planet and
  // Callisto (the modelled moon) go instead, and how big Callisto is drawn.
  const fromCallisto = useMemo(() => {
    const { moon, planet } = parts;
    if (!planet || !moon) return undefined;
    const placed = callistoView(v(layout.camera.position), planet.position, drawnRadius(planet.object as Mesh));
    const craters = callistoTexture();
    return {
      ...placed,
      callistoScale: placed.callistoRadius / drawnRadius(moon.object as Mesh),
      // Callisto's own cratered face, and the moon's to go back to.
      surface: {
        callisto: new MeshStandardMaterial({
          emissive: "#ffffff",
          emissiveIntensity: 0.18,
          emissiveMap: craters,
          map: craters,
          roughness: 1,
        }),
        moon: (moon.object as Mesh).material,
      },
      sun: sunFromCallisto(v(layout.sun.position).distanceTo(v(layout.camera.position))),
    };
  }, [layout, parts]);
  const farOff = view === "callisto" ? fromCallisto : undefined;
  useEffect(() => invalidate(), [invalidate, view]);

  const planetPosition = farOff?.planet ?? parts.planet?.position ?? new Vector3();
  const sunPosition = v(layout.sun.position);
  const temp = useMemo(
    () => ({
      axis: new Vector3(),
      points: [] as Vector3[],
      quaternion: new Quaternion(),
      vector: new Vector3(),
    }),
    [],
  );
  const hoseMiddle = useMemo(() => layout.hose.slice(1, -1).map(v), [layout]);
  const tetherMiddle = useMemo(() => layout.tether.slice(1, -1).map(v), [layout]);

  useFrame((state) => {
    // Time stands still with motion off: the scene holds its first pose.
    const t = moving ? state.clock.elapsedTime : 0;
    const turn = (part: Moving | undefined, axis: [number, number, number], angle: number) => {
      if (!part) return;
      temp.quaternion.setFromAxisAngle(temp.axis.set(...axis), angle);
      part.object.quaternion.copy(part.quaternion).multiply(temp.quaternion);
    };

    // She floats: a slow bob and sway, a little lean.
    const { girl } = parts;
    let girlShift = new Vector3();
    if (girl) {
      girlShift = new Vector3(0.025 * Math.sin(t * 0.37), 0.05 * Math.sin(t * 0.6), 0.02 * Math.sin(t * 0.29));
      girl.object.position.copy(girl.position).add(girlShift);
      turn(girl, [0, 0, 1], 0.025 * Math.sin(t * 0.45));
    }
    // She mostly works on her wrist hologram: her right hand wobbles over
    // it and her finger taps it every TAP seconds (the panel ripples where
    // it lands). Now and then she stops, lifts her head to look at the
    // planet a while, and goes back to it. The hand rests while she looks.
    const glance = lookingUp(t);
    const working = 1 - smooth(glance * 4);
    const since = (((t - TAP_HIT + TAP) % TAP) + TAP) % TAP;
    const press = since > TAP - 0.3 ? Math.sin(((since - (TAP - 0.3)) / 0.3) * Math.PI) : 0;
    turn(parts.girlHand, [1, 0, 0], working * (0.04 * Math.sin(t * 5) + 0.16 * press));
    // Looking, her head drifts a little, as if taking the planet in.
    // (Round -X lifts it; +X bows it.)
    turn(parts.girlHead, [1, 0, 0], -glance * (0.55 + 0.04 * Math.sin(t * 1.3)));

    // The planet turns; the moon goes slowly round it.
    // (From Callisto, the planet is far off, its equator tipped: seen from a
    // little above; and the moon is Callisto, hanging nearer.)
    turn(parts.planet, [0, 1, 0], t * 0.015);
    if (parts.planet) {
      parts.planet.object.position.copy(planetPosition);
      if (farOff) parts.planet.object.quaternion.premultiply(farOff.tilt);
    }
    if (parts.moon && parts.planet) {
      temp.vector.copy(parts.moonOffset).applyAxisAngle(temp.axis.set(0, 1, 0), t * 0.004);
      parts.moon.object.position.copy(farOff?.callisto ?? temp.vector.add(parts.planet.position));
      parts.moon.object.scale.setScalar(farOff?.callistoScale ?? 1);
      if (fromCallisto) (parts.moon.object as Mesh).material = fromCallisto.surface[farOff ? "callisto" : "moon"];
    }

    // The sun breathes.
    const breath = 1 + 0.05 * Math.sin(t * 0.7);
    // (From Callisto, only a tight glare round a point.)
    const glare = (farOff?.sun.glare ?? layout.sun.glowRadius * 5) * breath;
    sunGlow.current?.scale.set(glare, glare, 1);
    if (sunLight.current) sunLight.current.intensity = 2.2 * breath;

    // The bright stars twinkle, each at its own pace.
    stars.current.forEach((sprite, index) => {
      if (!sprite) return;
      const radius = layout.brightStars[index].radius;
      const twinkle = 0.75 + 0.25 * Math.sin(t * (1.3 + index * 0.37) + index * 2.1) * Math.sin(t * 0.53 + index);
      sprite.scale.set(radius * 9 * twinkle, radius * 9 * twinkle, 1);
      sprite.material.opacity = twinkle;
    });

    // Two monsters toss the crumb back and forth; the others bob and turn.
    const toss = (Math.sin(t * 0.8) + 1) / 2;
    if (parts.crumb && parts.throwFrom && parts.throwTo) {
      parts.crumb.object.position.copy(parts.throwFrom).lerp(parts.throwTo, smooth(toss));
      parts.crumb.object.position.y += 0.35 * Math.sin(smooth(toss) * Math.PI);
      turn(parts.crumb, [0.3, 1, 0.2], t * 2);
    }
    for (const [part, phase, spin] of [
      [parts.catchA, 0, 0],
      [parts.catchB, 1.7, 0],
      [parts.drifting, 3.1, 0.12],
      [parts.sleeping, 4.4, 0],
    ] as const) {
      if (!part) continue;
      part.object.position.copy(part.position);
      part.object.position.y += 0.06 * Math.sin(t * 0.7 + phase);
      turn(part, [0, 0, 1], 0.06 * Math.sin(t * 0.5 + phase) + spin * t);
    }

    // The bot works, head bowed over its laptop and its arms down at the
    // keys (its waving left arm lowered, round X), typing; every so often it
    // looks up, its eyes turn to happy arcs, it raises that arm and waves
    // out of the window, then goes back to work (botMoment).
    const { arm, happy, look } = botMoment(t);
    const typing = (1 - look) * 0.04;
    // (Round +X bows its head forward.)
    turn(parts.botNeck, [1, 0, 0], 0.3 * (1 - look) - 0.12 * look);
    turn(parts.botHead, [0, 0, 1], (1 - look) * 0.05 * Math.sin(t * 0.4) + look * 0.1 * Math.sin(t * 1.3));
    const [leftArm, rightArm] = parts.botArms;
    turn(leftArm, [1, 0, 0], 1.2 * (1 - arm) + typing * Math.sin(t * 11));
    turn(rightArm, [1, 0, 0], typing * Math.sin(t * 13 + 1));
    // The wave: the forearm turns its open hand to the window (round X;
    // as modelled, only the back of the palm shows), then swings side to
    // side from the elbow, the arm staying up, so the hand stays inside the
    // window.
    const { botForearm } = parts;
    if (botForearm) {
      botForearm.object.quaternion
        .copy(botForearm.quaternion)
        .multiply(temp.quaternion.setFromAxisAngle(temp.axis.set(1, 0, 0), -0.5 * arm))
        .multiply(temp.quaternion.setFromAxisAngle(temp.axis.set(0, 0, 1), arm * 0.3 * Math.sin(t * 8)));
    }
    // And the hand turns at the wrist (round Y) to stand upright, fingers up
    // and spread, palm out; as modelled it flops sideways towards its head.
    turn(parts.botHand, [0, 1, 0], 0.8 * arm);
    // Round eyes, blinking now and then; its happy arcs before and while it
    // waves.
    if (parts.botEyes) {
      parts.botEyes.arcs.visible = happy;
      parts.botEyes.round.visible = !happy;
      const { blink } = parts.botEyes;
      if (blink) blink.influences[blink.index] = happy ? 0 : blinking(t);
    }
    if (parts.botDesk) parts.botDesk.intensity = SCREEN_GLOW * (1 - look * 0.5);

    // The ship's beacon blinks; its cabin light flickers a little.
    parts.beacon.visible = !moving || t % 3 < 0.25;
    parts.cabin.intensity = 1.5 * (1 + 0.05 * Math.sin(t * 7.3) * Math.sin(t * 2.1));

    // The hoses follow what they hang from, swaying.
    scene.updateMatrixWorld();
    if (parts.packFitting && parts.shipFitting) {
      const start = parts.packFitting.getWorldPosition(new Vector3());
      const end = parts.shipFitting.getWorldPosition(new Vector3());
      const middle = hoseMiddle.map((point, index) =>
        point
          .clone()
          .addScaledVector(girlShift, index === 0 ? 1 : 0.5)
          .add(new Vector3(0.08 * Math.sin(t * 0.5 + index), 0.06 * Math.sin(t * 0.43 + index * 2), 0.05 * Math.sin(t * 0.31))),
      );
      hose.update([start, ...middle, end]);
    }
    if (parts.drifting && parts.ship) {
      const start = parts.drifting.object.getWorldPosition(new Vector3()).add(new Vector3(0, 0.25, 0));
      const end = parts.ship.localToWorld(new Vector3(-2.6, 0.2, 1.3));
      tether.update([start, ...tetherMiddle.map((point) => point.clone().add(new Vector3(0, 0.1 * Math.sin(t * 0.6), 0))), end]);
    }
  });

  return (
    <>
      <primitive object={scene} />
      <PlanetMoons
        centre={planetPosition}
        moving={moving}
        planet={parts.planet?.object}
        tilt={fromCallisto?.tilt}
        view={view}
      />
      <WristHologram head={parts.girlHead?.object} lookingUp={lookingUp} moving={moving} wrist={parts.notepad} />
      <mesh material={hose.material} ref={hose.mesh} />
      <mesh material={tether.material} ref={tether.mesh} />

      {/* The planet's air, a bright rim round its edge. */}
      <Glow
        color="#ffffff"
        opacity={0.8}
        position={planetPosition}
        size={(layout.atmosphereRadius * 2 * PLANET_SCALE) / 0.82}
        texture={textures.air}
      />
      <Glow position={sunPosition} size={layout.sun.glowRadius * 5} spriteRef={sunGlow} texture={textures.sunGlow} />
      <Glow position={sunPosition} size={farOff?.sun.disc ?? layout.sun.radius * 2.2} texture={textures.sunGlow} />
      {farOff && <Glow color="#fff4e0" opacity={0.7} position={sunPosition} size={farOff.sun.rays} texture={textures.star} />}
      {layout.brightStars.map((star, index) => (
        <Glow
          key={star.position.join()}
          position={v(star.position)}
          size={star.radius * 9}
          spriteRef={(sprite: Sprite | null) => {
            stars.current[index] = sprite;
          }}
          texture={textures.star}
        />
      ))}

      {/* Light: the sun, a dim cool fill, and the ship's warm light. */}
      <ambientLight color={LIGHT.ambient} intensity={0.6} />
      {/* A soft key on her from in front and to the left, as in Blender. */}
      <directionalLight color={LIGHT.key} intensity={1.6} position={[-4, 3, -3]} />
      <hemisphereLight args={["#c9c2ff", "#2a2038", 0.35]} />
      <directionalLight color={LIGHT.sun} intensity={2.2} position={sunPosition} ref={sunLight} />
      <directionalLight color={LIGHT.fill} intensity={0.5} position={[-3, 2, 4]} />
    </>
  );
}

export default function SpaceScene({ moving }: { moving: boolean }) {
  const layout = SPACE_LAYOUT;
  // For comparing (the prototype): V switches to the view from Callisto
  // and back, unless typing.
  const [view, setView] = useState<SpaceView>("near");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== "v" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target?.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target?.tagName ?? "")) return;
      setView((current) => (current === "near" ? "callisto" : "near"));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (!layout) return null;
  return (
    <Canvas
      camera={{
        far: 6000,
        fov: 40,
        near: 0.05,
        position: layout.camera.position,
      }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ antialias: true, powerPreference: "low-power" }}
    >
      <color args={["#07050f"]} attach="background" />
      <CameraRig layout={layout} moving={moving} />
      <Ticker running={moving} />
      <Sky />
      <Stars moving={moving} />
      <ShootingStars moving={moving} />
      <Scene layout={layout} moving={moving} view={view} />
      <FarPlanets layout={layout} moving={moving} />
    </Canvas>
  );
}
