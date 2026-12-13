import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  type AnimationClip,
  AnimationMixer,
  BackSide,
  type Bone,
  CatmullRomCurve3,
  Euler,
  type DirectionalLight,
  Group,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  type PerspectiveCamera,
  PointLight,
  PropertyBinding,
  Quaternion,
  type SkinnedMesh,
  SRGBColorSpace,
  SphereGeometry,
  type Sprite,
  TextureLoader,
  TubeGeometry,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneModel } from "three/examples/jsm/utils/SkeletonUtils.js";

import clipsUrl from "@/assets/landing/bot/clips.glb?url";
import courseBotUrl from "@/assets/landing/bot/course-bot.glb?url";
import { addModelFiles, manager } from "@/components/landing/space-model-files";
import { Ticker } from "@/components/landing/space-motion";
import { SPACE_FILES, SPACE_LAYOUT, type SpaceLayout } from "@/components/landing/space-files";
import { blinking, botEyes, botMoment, desk, SCREEN_GLOW } from "@/components/landing/space-bot";
import {
  brightLimb,
  CALLISTO_DRIFT,
  callistoPole,
  callistoView,
  drawnRadius,
  sunFromCallisto,
} from "@/components/landing/space-callisto";
import { HoloScreen } from "@/components/landing/space-hologram";
import {
  HoverLabel,
  HoverLabels,
  HoverMarkers,
  HoverMarkerTracker,
  type MarkerElements,
} from "@/components/landing/space-hover";
import { blocksView, hoverStore, labelled } from "@/components/landing/space-labels";
import { TYPE, VirtualKeyboard } from "@/components/landing/space-keyboard";
import { PlanetMoons } from "@/components/landing/space-moons";
import { SolarPlanets } from "@/components/landing/space-planets";
import { ShootingStars } from "@/components/landing/space-shooting-stars";
import { Stars } from "@/components/landing/space-stars";
import {
  callistoTextures,
  glowTexture,
  planetTexture,
  rimTexture,
  starTexture,
} from "@/components/landing/space-textures";

// The landing scene in space (the prototype): a girl in a slim suit
// (the new girl, below) floats by her ship, typing on a virtual keyboard, facing a banded planet, its
// moon and its sun; the bot looks out of the ship's window. Made in Blender
// (space-files.ts).
//
// The far sky is a 360° picture on the inside of a sphere that moves with
// the camera, so it stays at infinity; everything near is the glTF. Dragging
// turns the view all round, and the wheel moves the camera towards her or
// away.
//
// What moves: the camera pans slowly from the open sky to the ship and back
// (SWEEP_TO), drifting a little as it goes (DRIFT); she floats and
// writes, now and then looking up at the planet;
// her tether sways; the planet turns, its moons go slowly round it
// (space-moons.tsx); the sun
// breathes; the bright stars twinkle and now and then a shooting star
// streaks by (space-shooting-stars.tsx);
// the bot tilts its head; the
// ship's beacon blinks and its cabin light flickers. With motion off
// (Reduce motion), it all holds still.

addModelFiles(SPACE_FILES);

// Dragging on the scene turns the view where she floats, like turning your
// head: all the way round sideways, and up or down up to LOOK_UP_DOWN from
// level (so it never flips over at the poles). TURN is radians per pixel
// dragged.
const TURN = 0.003;
const LOOK_UP_DOWN = 1.2;
const radians = (degrees: number) => (degrees * Math.PI) / 180;
// The view starts turned this far to the left of Blender's camera (radians),
// and pans slowly across to SWEEP_TO, where the ship's far end comes into
// view, and back: SWEEP_PERIOD seconds there and back, easing at each end.
const START_TURN = -radians(50);
const SWEEP_TO = radians(20);
const SWEEP_PERIOD = 200;
// Dragging or zooming takes over: the pan and drift pause where they are,
// and RESUME_AFTER seconds after the last touch the view glides back to them
// (RETURN_EASE: seconds for about two thirds of the way) and they go on from
// where they paused. With motion off, the view stays where it's left.
const RESUME_AFTER = 10;
const RETURN_EASE = 0.8;
// She and her computer turn this far to her left from facing Jupiter
// (radians).
const GIRL_TURN = radians(40);
// The trawler (25 m) sits further off than the shuttle it replaced, behind
// and above her, where Blender keeps the shuttle's place: moved along its own
// axes (metres: forward along its nose, up, and to its side), and the bot in
// it and the tethers' far ends with it.
const SHIP_SHIFT = new Vector3(5, 3.5, -28);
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
// She and her computer (before her) are held in one group, turned as one
// round the upright line through where she stands: to face `target`
// (which way she faces is from her to her computer), then a little more to
// her left (GIRL_TURN: the turn facing `target` is kept in
// the group's userData.facing, for the frame to add it to). Called again
// (React may), it finds the group it made and sets the same turn.
const GIRL_GROUP = "girlAndComputer";
function groupAndFace(rig: Object3D, computer: Object3D, target: Vector3) {
  let group = rig.parent;
  if (group?.name !== GIRL_GROUP) {
    const parent = rig.parent;
    group = new Group();
    group.name = GIRL_GROUP;
    group.position.copy(rig.position);
    parent?.add(group);
    group.attach(rig);
    group.attach(computer);
  }
  const facing = computer.position.clone().sub(rig.position).setY(0).normalize();
  const wanted = target.clone().sub(group.position).setY(0).normalize();
  const angle = Math.atan2(facing.z * wanted.x - facing.x * wanted.z, facing.dot(wanted));
  group.userData.facing = angle;
  group.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), angle + GIRL_TURN);
  return group;
}
// How far her computer is raised from where it floats in Blender (metres),
// so its keyboard meets her fingertips, which are held straighter than
// the pose it was placed for (FINGER_STRAIGHTEN).
const COMPUTER_RAISE = 0.085;
// How far her head is lifted from its pose in Blender while she types
// (radians, round -X): she types blind, so she looks ahead, not down.
// Shared with her neck (NECK_LIFT, always), so it doesn't bend at one joint.
const WORK_LIFT = 0.35;
const NECK_LIFT = 0.3;
// Her fingers' curl in Blender is 0.55, 0.7 and 0.45 radians at their
// three joints (round +X): typing, they're straightened by this much, so
// they run on nearly in line with her wrists, a slight natural bend left.
const FINGER_STRAIGHTEN = [0.45, 0.55, 0.35];
// How far a finger dips from the knuckle to press a key (radians), and
// which fingers type (index, middle, ring).
const PRESS = 0.12;
const TYPING_FINGERS = 3;
// How far her palms sway left and right over the keys (radians).
const PALM_SWAY = 0.06;
// How quickly the view catches up with a drag and the wheel (per frame, at
// about 30 frames a second): a short glide after letting go.
const EASE = 0.25;
// Her tether to the trawler: how far it bows in the middle (a share of its
// length), and how many points it's drawn through.
const TETHER_SLACK = 0.03;
const TETHER_POINTS = 9;

// The bot's own file's rig (course-bot.glb), whose parts go into the ship.
const COURSE_BOT_RIG = "course-bot rig";

// The near things' names in the glTF that the scene moves or changes.
const NAMES = {
  botRig: "space bot rig",
  computer: "computer",
  computerScreen: "screen",
  computerKeyboard: "keyboard target",
  computerKeyboardLens: "keyboard lens",
  girlBody: "space generated-girl",
  girlRig: "space girl rig",
  moon: "moon.001",
  planet: "planet",
  ship: "ship",
  // Marked in the ship's own file (ship.glb): where her tether plugs in,
  // its blinking beacon, and its lights (empties, each light's brightness
  // in its `intensity`).
  shipHosePoint: "ship hose point",
  shipBeacon: "ship beacon",
  shipCabinLights: ["ship cabin light", "ship cabin light lower"],
  // The cargo bay's two doors (the trawler is exported with them open).
  shipCargoDoors: ["cargo door L hinge", "cargo door R hinge"],
  shipSpill: "ship window spill",
  sun: "star",
};
// Leftovers from the living room the export picked up; her notepad and
// pen: she types on a virtual keyboard instead (space-keyboard.tsx); the
// bot's legs and shoes, which only the window should frame but which poke
// out under the ship's hull; and the monsters in their bubbles, with the
// crumb two of them tossed (the scene is just her and her ship now).
const STRAY = [
  "shelf book",
  "mug",
  "notepad",
  "notepad back",
  "writing",
  "space pen",
  "space course-bot Casual_Legs",
  "space course-bot Shoes",
  "space monster",
  "crumb",
];

// The scene's light colours: a dim cool fill from space, the sun's
// warm white, and a soft warm fill from the ship's side.
const LIGHT = {
  ambient: "#b9b2dc",
  fill: "#ffd0a0",
  key: "#f4f2ff",
  sun: "#fff0dc",
};

// The suit itself is modelled in Blender, worn over her and moved by her
// bones (its collar ring and boots with it); her body under it is cut away.
// What still shows of her below this height, her hands, is coloured white
// here as gloves (as in Blender, at 1.04 of her own 1.35 m; the export
// places her mesh as she stands, scaled 1.3 and 1 m lower).
const SUIT_BELOW = 1.04 * 1.3 - 1;
// The new girl (the landing-scene prototype): the generated girl in a suit
// of her own, made in Blender (suit-girl.gltf, used only where its local files
// are). She takes the course girl's place in space.gltf: the course girl is
// hidden, and her rig only lends the new girl its place and pose. She is a
// little taller (SUIT_GIRL_SCALE), at the course girl's computer (moved to
// where her fingertips fall), and types as the course girl did, looking up
// at the planet in a rhythm of her own (SUIT_GIRL_AHEAD seconds ahead). A
// thin tether (SUIT_TETHER_RADIUS) runs from the socket under her pack
// (SUIT_GIRL_FITTING) to the ship's tether panel, where the course girl's
// hose was plugged in.
const SUIT_GIRL_URL = SPACE_FILES["suit-girl.gltf"];
const SUIT_GIRL_RIG = "suit girl rig";
const SUIT_GIRL_FITTING = "suit girl hose fitting pack";
const SUIT_GIRL_SCALE = 1.1;
const SUIT_GIRL_AHEAD = 6.5;
const SUIT_TETHER_RADIUS = 0.006;
const suitLookingUp = (t: number) => lookingUp(t + SUIT_GIRL_AHEAD);
// Her helmet sits on her chest, not her head, so she lifts her head only
// half as far as the course girl did: further, it would leave the glass.
const SUIT_HEAD_LIFT = 0.5;
// A rig's own bone by name. Every rig has the same bone names, so the
// loader numbers the repeats (Head, Head_1, …): the rig's own is whichever
// it holds.
function boneOf(rig: Object3D | undefined, name: string) {
  const pattern = new RegExp(`^${PropertyBinding.sanitizeNodeName(name)}(_\\d+)?$`);
  let found: Object3D | undefined;
  rig?.traverse((object) => {
    if (!found && pattern.test(object.name)) found = object;
  });
  return found;
}
// A bone's name without the loader's number (Head_1 is Head).
const boneName = (object: Object3D) => object.name.replace(/_\d+$/, "");
// Each bone's rotation at rest, in its rig's space (from its skin).
function restRotations(rig: Object3D) {
  const rest = new Map<string, Quaternion>();
  rig.traverse((object) => {
    const mesh = object as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.bones.forEach((bone, index) => {
      if (rest.has(boneName(bone))) return;
      const rotation = new Quaternion();
      new Matrix4().copy(mesh.skeleton.boneInverses[index]).invert().decompose(new Vector3(), rotation, new Vector3());
      rest.set(boneName(bone), rotation);
    });
  });
  return rest;
}
// The meshes of a rig with a `blink` shape (the girls' eyes), with which
// of their shapes it is.
function blinkers(rig: Object3D | undefined) {
  const found: { index: number; mesh: Mesh }[] = [];
  rig?.traverse((object) => {
    const mesh = object as Mesh;
    const index = mesh.isMesh ? mesh.morphTargetDictionary?.blink : undefined;
    if (index !== undefined) found.push({ index, mesh });
  });
  return found;
}
// A bone of `to` held as `bone` holds one, with the turn from `from`'s
// bone's axes to its own (Moving.axes).
function mappedBone(from: Object3D, to: Object3D) {
  const fromRest = restRotations(from);
  const toRest = restRotations(to);
  const spaces = between(from, to).invert();
  return (rig: Object3D | undefined, name: string): Moving | undefined => {
    const held = hold(boneOf(rig, name));
    const restFrom = fromRest.get(name);
    const restTo = toRest.get(name);
    if (held && restFrom && restTo) held.axes = restTo.clone().invert().multiply(spaces).multiply(restFrom);
    return held;
  };
}
const bonesOf = (object: Object3D) => object.children.filter((child) => (child as Bone).isBone);
// The turn from `from`'s rig's space to `to`'s (two rigs side by side,
// under the same parent).
const between = (from: Object3D, to: Object3D) => from.quaternion.clone().invert().multiply(to.quaternion);
// Poses `to` as `from` is posed: each bone turned as far from its rest as
// `from`'s is (the same turn, seen from `to`'s rig), so it works however
// their bones lie at rest. (Bones `from` hasn't keep their own turn.)
function copyPose(from: Object3D, to: Object3D) {
  const fromRest = restRotations(from);
  const toRest = restRotations(to);
  const spaces = between(from, to);
  const posed = new Map<string, Quaternion>();
  const read = (bone: Object3D, parent: Quaternion) => {
    const rotation = parent.clone().multiply(bone.quaternion);
    posed.set(boneName(bone), rotation);
    bonesOf(bone).forEach((child) => read(child, rotation));
  };
  bonesOf(from).forEach((bone) => read(bone, new Quaternion()));
  const write = (bone: Object3D, parent: Quaternion) => {
    const pose = posed.get(boneName(bone));
    const restFrom = fromRest.get(boneName(bone));
    const restTo = toRest.get(boneName(bone));
    let rotation = parent.clone().multiply(bone.quaternion);
    if (pose && restFrom && restTo) {
      rotation = spaces
        .clone()
        .invert()
        .multiply(pose)
        .multiply(restFrom.clone().invert())
        .multiply(spaces)
        .multiply(restTo);
      bone.quaternion.copy(parent.clone().invert().multiply(rotation));
    }
    bonesOf(bone).forEach((child) => write(child, rotation));
  };
  bonesOf(to).forEach((bone) => write(bone, new Quaternion()));
}
// Where a rig's index fingertips are, between its two hands.
function fingertips(rig: Object3D) {
  const tips = ["Left", "Right"].flatMap((side) => boneOf(rig, `${side}HandIndex3`) ?? []);
  return tips
    .reduce((sum, tip) => sum.add(tip.getWorldPosition(new Vector3())), new Vector3())
    .divideScalar(Math.max(tips.length, 1));
}

function useSpaceModel() {
  const [gltf, shipGltf, computerGltf, botGltf, clipsGltf, suitGirlGltf] = useLoader(
    GLTFLoader,
    [
      SPACE_FILES["space.gltf"],
      SPACE_FILES["ship.glb"],
      SPACE_FILES["computer.glb"],
      courseBotUrl,
      clipsUrl,
      ...(SUIT_GIRL_URL ? [SUIT_GIRL_URL] : []),
    ],
    (loader) => {
      loader.manager = manager;
    },
  );
  return useMemo(() => {
    // A fresh copy of the loaded models each time: the scene poses and
    // changes what it's given (bones, places, materials), and the loader
    // keeps the models it loaded, so working on them directly, a second
    // set-up (showing the intro again, or a reload in development) took the
    // last pose as its rest and moved everything twice (her head thrown
    // back).
    const scene = cloneModel(gltf.scene);
    // The ship and her computer, modelled on their own: their parts go where
    // the scene keeps their places (the ship's beside the bot, in its frame).
    for (const [name, file] of [
      [NAMES.ship, shipGltf],
      [NAMES.computer, computerGltf],
    ] as const) {
      const place = scene.getObjectByName(name);
      const model = cloneModel(file.scene).getObjectByName(name);
      if (place && model) [...model.children].forEach((part) => place.add(part));
    }
    // The bot is its own model (src/assets/landing/bot/course-bot.glb, on a
    // Mixamo-style skeleton): the scene keeps only where it sits in the ship ("space bot
    // rig", an empty). An older export still carries its own copy of the bot
    // there, which is kept as it is.
    const botPlace = scene.getObjectByName(PropertyBinding.sanitizeNodeName(NAMES.botRig));
    let botHasBody = false;
    botPlace?.traverse((object) => {
      if ((object as Mesh).isMesh) botHasBody = true;
    });
    if (botPlace && !botHasBody) {
      const bot = cloneModel(botGltf.scene).getObjectByName(PropertyBinding.sanitizeNodeName(COURSE_BOT_RIG));
      if (bot) [...bot.children].forEach((part) => botPlace.add(part));
    }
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

    find(NAMES.girlBody)?.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.isMesh) wearSuit(mesh.material as Material);
    });
    // The bot's wave, made in Blender: the shared clips' `wave` (clips.glb),
    // or, from an older export, the space scene's only clip.
    const wave = clipsGltf.animations.find((clip) => clip.name === "wave") ?? gltf.animations[0];
    // The new girl, where her file is.
    const suitGirl = suitGirlGltf
      ? cloneModel(suitGirlGltf.scene).getObjectByName(PropertyBinding.sanitizeNodeName(SUIT_GIRL_RIG))
      : undefined;
    suitGirl?.traverse((object) => {
      if ((object as Mesh).isMesh) object.frustumCulled = false;
    });
    return { find, scene, suitGirl, wave };
  }, [botGltf.scene, clipsGltf.animations, computerGltf, gltf.animations, gltf.scene, shipGltf, suitGirlGltf]);
}

// Re-drawing Callisto's surface (scripts/bake-callisto.mjs, which builds
// with --mode bake): only then can the page hand the pictures out. Left out
// of every other build.
if (import.meta.env.MODE === "bake") {
  (window as unknown as { bakeCallisto: () => string[] }).bakeCallisto = () => {
    const { bump, map } = callistoTextures();
    return [map, bump].map((texture, index) =>
      (texture.image as HTMLCanvasElement).toDataURL(index ? "image/png" : "image/jpeg", 0.92),
    );
  };
}

// Turns what shows of her below SUIT_BELOW (her hands) into white gloves.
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
// further by the wheel, gliding to where they leave it. The lens keeps
// Blender's sideways view, whatever the window's shape.
// A drag is the person moving it, so it works with motion off too, without
// the glide.
// The camera drifts on its own, slowly and a little: sideways (a share of
// its distance from her, there and back once a period, in seconds), in and
// out, and up and down, each at its own pace so it never seems to repeat.
// Turning a little with the slide (DRIFT_FOLLOW of the way) keeps her about
// where she is while the far things move behind her. On top of the view's
// own turn and zoom; held where it is with motion off.
const DRIFT = {
  side: { period: 120, share: 0.06 },
  up: { period: 76, share: 0.015 },
  zoom: { period: 90, share: 0.05 },
};
const DRIFT_FOLLOW = 0.7;
const drift = (time: number, { period, share }: { period: number; share: number }) =>
  share * Math.sin((time / period) * 2 * Math.PI);

function CameraRig({ layout, moving }: { layout: SpaceLayout; moving: boolean }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  // Where dragging and the wheel leave the view: its turn from Blender's
  // (radians, sideways and up) and how much further the camera is than where
  // it starts (metres); and where it is on its way there.
  const goal = useRef({ pitch: 0, yaw: START_TURN, zoom: 0 });
  const turn = useRef({ pitch: 0, yaw: START_TURN });
  const base = useMemo(() => {
    const forward = v(layout.camera.forward).normalize();
    const from = v(layout.camera.position);
    // Blender's view's sideways and up, for the drift.
    const right = forward.clone().cross(new Vector3(0, 1, 0)).normalize();
    const up = right.clone().cross(forward).normalize();
    // How far ahead of Blender's camera she is, along its view (her
    // backpack, where the hose starts).
    const ahead = v(layout.hose[0]).sub(from).dot(forward);
    return {
      distance: ahead + START_BACK,
      // The point on the view's line level with her: the camera moves along
      // the line, this far from it.
      focus: from.addScaledVector(forward, ahead),
      forward,
      right,
      up,
      pitch: Math.asin(forward.y),
      yaw: Math.atan2(forward.x, -forward.z),
    };
  }, [layout]);
  const distance = useRef(base.distance);

  // Whether the person has taken the view over (and not yet had it back),
  // and when they last touched it (performance.now(), ms), dragging or not.
  const held = useRef({ at: 0, dragging: false, taken: false });
  const touch = useCallback(
    (dragging: boolean) => {
      held.current = { at: performance.now(), dragging, taken: true };
    },
    [],
  );

  useEffect(() => {
    let last: { x: number; y: number } | undefined;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      touch(true);
      last = { x: event.clientX, y: event.clientY };
      // Keeps the drag while the cursor crosses the intro's content.
      element.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (!last) return;
      const dx = event.clientX - last.x;
      const dy = event.clientY - last.y;
      last = { x: event.clientX, y: event.clientY };
      const view = goal.current;
      view.pitch = Math.min(LOOK_UP_DOWN - base.pitch, Math.max(-LOOK_UP_DOWN - base.pitch, view.pitch + dy * TURN));
      view.yaw -= dx * TURN;
      touch(true);
      invalidate();
    };
    const onUp = (event: PointerEvent) => {
      if (last) touch(false);
      last = undefined;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const step = (event.deltaY / 100) * ZOOM_STEP * (event.ctrlKey ? 3 : 1);
      const view = goal.current;
      view.zoom = Math.min(FARTHEST, Math.max(CLOSEST, (base.distance + view.zoom) * Math.exp(step))) - base.distance;
      touch(held.current.dragging);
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
  }, [base, element, invalidate, touch]);

  const target = useMemo(() => new Vector3(), []);
  // How long the camera has drifted (seconds, only while things move).
  const drifted = useRef(0);
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.1);
    const control = held.current;
    if (moving && control.taken && !control.dragging && performance.now() - control.at > RESUME_AFTER * 1000) {
      // Back to where the pan paused, then on with it.
      const view = goal.current;
      const k = 1 - Math.exp(-step / RETURN_EASE);
      view.yaw += (START_TURN - view.yaw) * k;
      view.pitch -= view.pitch * k;
      view.zoom -= view.zoom * k;
      if (Math.abs(view.yaw - START_TURN) + Math.abs(view.pitch) + Math.abs(view.zoom) < 0.002) {
        Object.assign(view, { pitch: 0, yaw: START_TURN, zoom: 0 });
        control.taken = false;
      }
    }
    if (moving && !control.taken) drifted.current += step;
    // Leftwards first.
    const side = -drift(drifted.current, DRIFT.side);
    const rise = drift(drifted.current, DRIFT.up);
    const zoom = drift(drifted.current, DRIFT.zoom);
    const ease = moving ? EASE : 1;
    const view = goal.current;
    const gaps = [view.yaw - turn.current.yaw, view.pitch - turn.current.pitch, base.distance + view.zoom - distance.current];
    turn.current.yaw += gaps[0] * ease;
    turn.current.pitch += gaps[1] * ease;
    distance.current += gaps[2] * ease;
    // Still gliding: ask for the next frame (the Ticker stops with motion off).
    if (gaps.some((gap) => Math.abs(gap) > 0.0005)) invalidate();

    const sweep = ((1 - Math.cos((drifted.current / SWEEP_PERIOD) * 2 * Math.PI)) / 2) * (SWEEP_TO - START_TURN);
    const yaw = base.yaw + turn.current.yaw + sweep - Math.atan(side) * DRIFT_FOLLOW;
    const pitch = base.pitch + turn.current.pitch - Math.atan(rise) * DRIFT_FOLLOW;
    const away = distance.current * (1 + zoom);
    camera.position
      .copy(base.focus)
      .addScaledVector(base.forward, -away)
      .addScaledVector(base.right, side * away)
      .addScaledVector(base.up, rise * away);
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

// The banded planet in front of her is drawn this much bigger than modelled
// in Blender (its air and the moon's orbit with it).
const PLANET_SCALE = 1.2;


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

// A hose as a tube through its points, rebuilt as its ends move: round all
// the way (enough sides and lengthwise steps that it never looks lumpy) and
// bending evenly between its points (centripetal, so it doesn't bulge or
// loop past them).
function useTube(radius: number, color: string) {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(() => new MeshStandardMaterial({ color, roughness: 0.45 }), [color]);
  const update = (points: Vector3[]) => {
    if (!mesh.current) return;
    mesh.current.geometry.dispose();
    mesh.current.geometry = new TubeGeometry(new CatmullRomCurve3(points, false, "centripetal"), 160, radius, 16, false);
  };
  return { material, mesh, update };
}

type Moving = {
  object: Object3D;
  position: Vector3;
  quaternion: Quaternion;
  // For a bone posed from another rig's (copyPose): from that rig's bone's
  // own axes to this one's, so a turn about the same axis turns both alike.
  axes?: Quaternion;
};
const hold = (object: Object3D | undefined): Moving | undefined =>
  object && {
    object,
    position: object.position.clone(),
    quaternion: object.quaternion.clone(),
  };

// A girl at her computer: the bones her typing moves (her head and neck,
// her hands, and each hand's fingers: index, middle, ring and little, each
// from the knuckle out).
type Typist = {
  fingers: (Moving | undefined)[][][];
  hands: (Moving | undefined)[];
  head: Moving | undefined;
  neck: Moving | undefined;
};
function typist(bone: (rig: Object3D | undefined, name: string) => Moving | undefined, rig: Object3D | undefined): Typist {
  return {
    fingers: ["Left", "Right"].map((side) =>
      ["Index", "Middle", "Ring", "Pinky"].map((finger) => [1, 2, 3].map((joint) => bone(rig, `${side}Hand${finger}${joint}`))),
    ),
    hands: [bone(rig, "LeftHand"), bone(rig, "RightHand")],
    head: bone(rig, "Head"),
    neck: bone(rig, "Neck"),
  };
}

// A clip set up to be played by hand: its time is set each frame.
function playing(root: Object3D, clip: AnimationClip) {
  const mixer = new AnimationMixer(root);
  const action = mixer.clipAction(clip);
  action.play();
  return { action, mixer };
}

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
function Scene({ layout, moving }: { layout: SpaceLayout; moving: boolean }) {
  const { find, scene, suitGirl, wave } = useSpaceModel();
  const textures = useMemo(
    () => ({
      air: rimTexture("#ffd9a0", 0.82),
      star: starTexture(),
      sunGlow: glowTexture("#fff1d6"),
    }),
    [],
  );
  const suitTether = useTube(SUIT_TETHER_RADIUS, "#e4dfd6");
  const sunGlow = useRef<Sprite>(null);
  // Where the Sun is, for its label: as big as it's drawn.
  const sunMark = useRef<Object3D>(null);
  const sunLight = useRef<DirectionalLight>(null);
  const stars = useRef<(Sprite | null)[]>([]);

  const parts = useMemo(() => {
    const girlRig = find(NAMES.girlRig);
    const computer = find(NAMES.computer);
    const planet = find(NAMES.planet);
    // She and her computer turn as one to face Jupiter, where the view from
    // Callisto shows it, and a little to her left (groupAndFace).
    let girlGroup: Object3D | undefined;
    if (girlRig && computer && planet) {
      const jupiter = callistoView(v(layout.camera.position), planet.position, drawnRadius(planet as Mesh)).planet;
      girlGroup = groupAndFace(girlRig, computer, jupiter);
    }
    // The new girl in her place, turned as she is, in her group; the course
    // girl hidden (her rig still lends its pose).
    let suitSocket: Object3D | undefined;
    if (suitGirl && girlGroup && girlRig && computer) {
      girlRig.traverse((object) => {
        if ((object as Mesh).isMesh) object.visible = false;
      });
      suitGirl.position.copy(girlRig.position);
      // Turned as she is: their rigs face different ways at rest, so turned
      // by the difference between their hips' rest turns too.
      const hipsFrom = restRotations(girlRig).get("Hips") ?? new Quaternion();
      const hipsTo = restRotations(suitGirl).get("Hips") ?? new Quaternion();
      suitGirl.quaternion.copy(girlRig.quaternion).multiply(hipsFrom).multiply(hipsTo.clone().invert());
      suitGirl.scale.setScalar(SUIT_GIRL_SCALE);
      girlGroup.add(suitGirl);
      girlGroup.updateMatrixWorld(true);
      // The socket under her pack, found as she stands (at rest), kept on
      // the bone her pack moves with.
      const fitting = suitGirl.getObjectByName(PropertyBinding.sanitizeNodeName(SUIT_GIRL_FITTING)) as Mesh | undefined;
      const spine = boneOf(suitGirl, "Spine2");
      if (fitting && spine) {
        fitting.geometry.computeBoundingBox();
        const centre = fitting.localToWorld(fitting.geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3());
        suitSocket = new Object3D();
        spine.add(suitSocket);
        suitSocket.position.copy(spine.worldToLocal(centre));
      }
      // The course girl's pose.
      copyPose(girlRig, suitGirl);
      // The computer moved as far as her fingertips are from the course
      // girl's.
      girlGroup.updateMatrixWorld(true);
      computer.position.add(
        girlGroup.worldToLocal(fingertips(suitGirl)).sub(girlGroup.worldToLocal(fingertips(girlRig))),
      );
    }
    const bone = (rig: Object3D | undefined, name: string) => {
      return hold(boneOf(rig, name));
    };
    const moon = find(NAMES.moon);
    const ship = find(NAMES.ship);
    // The cargo bay is closed: no one's using it. (Each door's hinge back to
    // its rest, which is shut.)
    for (const name of NAMES.shipCargoDoors) find(name)?.quaternion.identity();
    // The ship's warm light: the cabin's, flickering, a spill out of the
    // window, and a beacon that blinks. The trawler marks where they go in
    // its own file and has its own beacon (NAMES.ship…); the older shuttle
    // gets them at fixed places in its own units.
    const lightAt = (name: string, colour: string) => {
      const point = find(name);
      if (!point) return undefined;
      const intensity = point.userData.intensity;
      const light = new PointLight(colour, typeof intensity === "number" ? intensity : 1.5, 0, 2);
      point.add(light);
      return light;
    };
    const cabins = NAMES.shipCabinLights.flatMap((name) => lightAt(name, "#ffa860") ?? []);
    if (!cabins.length) {
      const cabin = new PointLight("#ffa860", 1.5, 0, 2);
      cabin.position.set(-0.2, 0.35, 0.3);
      ship?.add(cabin);
      cabins.push(cabin);
    }
    if (!lightAt(NAMES.shipSpill, "#ffb070")) {
      const spill = new PointLight("#ffb070", 1.5, 0, 2);
      spill.position.set(-0.2, 0, 2.2);
      ship?.add(spill);
    }
    let beacon = find(NAMES.shipBeacon);
    if (!beacon) {
      beacon = new Mesh(new SphereGeometry(0.045, 12, 8), new MeshBasicMaterial({ color: "#ff5a4a", toneMapped: false }));
      beacon.position.set(0.9, 0.78, 1.3);
      ship?.add(beacon);
    }
    // The bot works at its desk with round eyes, and now and then waves
    // (space-bot.ts). TEMPORARY: the trawler has no place for it yet, so it's
    // hidden (and still moves, unseen) until one's chosen.
    const botRig = find(NAMES.botRig);
    const botHead = bone(botRig, "Head");
    if (botRig) botRig.visible = false;
    // Names on hover for what's out in space; the near things hide them
    // (space-labels.ts).
    labelled(planet, "jupiter");
    for (const near of [ship, botRig, girlRig, suitGirl]) blocksView(near);
    return {
      beacon,
      cabins: cabins.map((light) => ({ intensity: light.intensity, light })),
      botArms: [bone(botRig, "LeftArm"), bone(botRig, "RightArm")],
      botDesk: desk(botRig, botHead?.object),
      botEyes: botEyes(botRig),
      botHead,
      botWave: botRig && wave ? playing(botRig, wave) : undefined,
      botNeck: bone(botRig, "Neck"),
      suitBlinks: blinkers(suitGirl),
      // Her tether is plugged in where the course girl's hose was.
      suitShipSocket: find(NAMES.shipHosePoint),
      suitSocket,
      suitTypist: suitSocket && suitGirl && girlRig ? typist(mappedBone(girlRig, suitGirl), suitGirl) : undefined,
      girlGroup: hold(girlGroup),
      computer: hold(computer),
      computerKeyboard: find(NAMES.computerKeyboard),
      computerKeyboardLens: find(NAMES.computerKeyboardLens),
      computerScreen: find(NAMES.computerScreen),
      moon: hold(moon),
      planet: hold(planet),
      ship,
      // Where the ship is in Blender, for SHIP_SHIFT.
      shipHome: hold(ship),
    };
  }, [find, layout, suitGirl, wave]);

  // The view from Callisto (space-callisto.ts): where the planet and
  // Callisto (the modelled moon) go instead, and how big Callisto is drawn.
  // (Its surface drawn once and saved: callistoTextures in space-textures.ts.)
  const [callistoMap, callistoHeights] = useLoader(TextureLoader, [
    SPACE_FILES["callisto.jpg"],
    SPACE_FILES["callisto-heights.png"],
  ]);
  const fromCallisto = useMemo(() => {
    const { moon, planet } = parts;
    if (!planet || !moon) return undefined;
    const placed = callistoView(v(layout.camera.position), planet.position, drawnRadius(planet.object as Mesh));
    callistoMap.colorSpace = SRGBColorSpace;
    callistoMap.anisotropy = 8;
    const craters = { bump: callistoHeights, map: callistoMap };
    return {
      ...placed,
      // Drawn this big, it needs a finer sphere than the modelled moon's.
      callistoScale: placed.callistoRadius,
      pole: callistoPole(placed.callisto.clone().sub(v(layout.camera.position)).normalize()),
      shape: new SphereGeometry(1, 160, 80),
      // Callisto's own cratered face. (A faint glow of its own, so the side
      // away from the Sun isn't quite black: Jupiter's light.)
      surface: brightLimb(
        new MeshStandardMaterial({
          bumpMap: craters.bump,
          bumpScale: 2.5,
          emissive: "#ffffff",
          emissiveIntensity: 0.07,
          emissiveMap: craters.map,
          map: craters.map,
          roughness: 1,
        }),
      ),
      sun: sunFromCallisto(v(layout.sun.position).distanceTo(v(layout.camera.position))),
    };
  }, [callistoHeights, callistoMap, layout, parts]);
  // Callisto wears its own face, on a sphere fine enough to be drawn this
  // big (the modelled moon's is coarser).
  useEffect(() => {
    const mesh = parts.moon?.object as Mesh | undefined;
    if (!mesh || !fromCallisto) return;
    mesh.material = fromCallisto.surface;
    mesh.geometry = fromCallisto.shape;
    labelled(mesh, "callisto");
  }, [fromCallisto, parts.moon]);

  const planetPosition = fromCallisto?.planet ?? parts.planet?.position ?? new Vector3();
  const sunPosition = useMemo(() => v(layout.sun.position), [layout]);
  const cameraStart = useMemo(() => v(layout.camera.position), [layout]);
  const temp = useMemo(
    () => ({
      axis: new Vector3(),
      euler: new Euler(),
      points: [] as Vector3[],
      quaternion: new Quaternion(),
      shipShift: new Vector3(),
      vector: new Vector3(),
    }),
    [],
  );

  useFrame((state) => {
    // Time stands still with motion off: the scene holds its first pose.
    const t = moving ? state.clock.elapsedTime : 0;
    const turn = (part: Moving | undefined, axis: [number, number, number], angle: number) => {
      if (!part) return;
      temp.axis.set(...axis);
      if (part.axes) temp.axis.applyQuaternion(part.axes);
      temp.quaternion.setFromAxisAngle(temp.axis, angle);
      part.object.quaternion.copy(part.quaternion).multiply(temp.quaternion);
    };

    // She floats, and her computer with her (they're one group,
    // groupAndFace): a slow bob and sway, a little lean, so her fingers
    // stay on its keyboard.
    // Her turn, and the ship moved along its own axes (SHIP_SHIFT; its nose is
    // +X).
    const shipShift = temp.shipShift.set(0, 0, 0);
    if (parts.shipHome) {
      shipShift.copy(SHIP_SHIFT).applyQuaternion(parts.shipHome.quaternion);
      parts.shipHome.object.position.copy(parts.shipHome.position).add(shipShift);
    }
    const { girlGroup } = parts;
    if (girlGroup) {
      girlGroup.quaternion.setFromAxisAngle(
        temp.axis.set(0, 1, 0),
        (girlGroup.object.userData.facing ?? 0) + GIRL_TURN,
      );
    }
    const girlShift = new Vector3(0.025 * Math.sin(t * 0.37), 0.05 * Math.sin(t * 0.6), 0.02 * Math.sin(t * 0.29));
    if (girlGroup) {
      girlGroup.object.position.copy(girlGroup.position).add(girlShift);
      turn(girlGroup, [0, 0, 1], 0.025 * Math.sin(t * 0.45));
    }
    // Her computer is raised from where it floats in Blender
    // (COMPUTER_RAISE), so its keyboard is under her fingertips, and it
    // hovers a very little on its own.
    if (parts.computer) {
      parts.computer.object.position
        .copy(parts.computer.position)
        .add(temp.vector.set(0, COMPUTER_RAISE, 0))
        .add(temp.axis.set(0.0015 * Math.sin(t * 0.9), 0.002 * Math.sin(t * 1.3), 0));
    }
    // She mostly types on her virtual keyboard: her hands take turns, one
    // key every TYPE seconds (the keyboard lights the key). Her fingers are
    // held nearly straight, in line with her wrists (FINGER_STRAIGHTEN), and
    // a finger presses a key with a small quick dip from the knuckle
    // (PRESS), while her palms sway a little left and right over the keys
    // (PALM_SWAY, round the hand's Z). Now and then she stops, lifts her head
    // to look at the planet a while, and goes back to it. Her hands rest
    // while she looks.
    // She blinks now and then (the eyes' `blink` shape).
    const closed = blinking(t);
    for (const { index, mesh } of parts.suitBlinks)
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[index] = closed;
    const typeAt = (who: Typist, glance: number, lift = 1) => {
    const working = 1 - smooth(glance * 4);
    const stroke = Math.floor(t / TYPE);
    const into = (t - stroke * TYPE) / TYPE;
    who.hands.forEach((hand, side) => {
      if (!hand) return;
      temp.euler.set(
        working * 0.015 * Math.sin(t * 4.1 + side * 2),
        0,
        working * PALM_SWAY * Math.sin(t * 2.7 + side * 1.9),
      );
      temp.quaternion.setFromEuler(temp.euler);
      if (hand.axes) temp.quaternion.premultiply(hand.axes).multiply(hand.axes.clone().invert());
      hand.object.quaternion.copy(hand.quaternion).multiply(temp.quaternion);
    });
    who.fingers.forEach((fingers, side) => {
      // (Which finger: the same every time for that key stroke; the
      // little finger only rests.)
      const pressing = Math.floor(stroke / 2) % TYPING_FINGERS;
      fingers.forEach((segments, index) => {
        const press = stroke % 2 === side && index === pressing ? Math.sin(Math.min(into * 1.6, 1) * Math.PI) : 0;
        segments.forEach((segment, joint) =>
          turn(segment, [1, 0, 0], -FINGER_STRAIGHTEN[joint] + (joint === 0 ? working * PRESS * press : 0)),
        );
      });
    });
    // She types blind: working, her head is held up (WORK_LIFT), comfortable,
    // looking ahead over the keyboard rather than down at it. Looking, it
    // lifts further and drifts a little, as if taking the planet in.
    // (Round -X lifts it; +X bows it.)
    // (`lift` scales it: the new girl's head is in a helmet.)
    turn(who.neck, [1, 0, 0], -NECK_LIFT * lift);
    turn(who.head, [1, 0, 0], -lift * ((1 - glance) * WORK_LIFT + glance * (0.55 + 0.04 * Math.sin(t * 1.3))));
    };
    if (parts.suitTypist) typeAt(parts.suitTypist, suitLookingUp(t), SUIT_HEAD_LIFT);

    // The planet turns, far off, its equator tipped: seen from a little
    // above. The moon is Callisto, below us (space-callisto.ts).
    turn(parts.planet, [0, 1, 0], t * 0.015);
    if (parts.planet && fromCallisto) {
      parts.planet.object.position.copy(planetPosition);
      parts.planet.object.quaternion.premultiply(fromCallisto.tilt);
    }
    if (parts.moon && fromCallisto) {
      parts.moon.object.position.copy(fromCallisto.callisto);
      parts.moon.object.scale.setScalar(fromCallisto.callistoScale);
      // (Its poles out of sight, where its map pinches: one tipped back
      // behind its horizon, the other below the view.) It turns about that
      // pole as the ship orbits (CALLISTO_DRIFT).
      parts.moon.object.quaternion
        .setFromUnitVectors(temp.axis.set(0, 1, 0), fromCallisto.pole)
        .multiply(temp.quaternion.setFromAxisAngle(temp.axis.set(0, 1, 0), t * CALLISTO_DRIFT));
    }

    // The sun breathes.
    const breath = 1 + 0.05 * Math.sin(t * 0.7);
    labelled(sunMark.current ?? undefined, "sun", 0);
    // (From out here, only a tight glare round a point.)
    const glare = (fromCallisto?.sun.glare ?? layout.sun.glowRadius * 5) * breath;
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

    // The bot works, head bowed over its laptop and its arms down at the
    // keys, typing; every so often it looks up, its eyes turn to happy arcs,
    // and it waves out of the window (the "bot wave" clip from Blender,
    // which moves its left arm), then goes back to work (botMoment).
    const { happy, look, wave } = botMoment(t);
    const typing = (1 - look) * 0.04;
    // (Round +X bows its head forward.)
    turn(parts.botNeck, [1, 0, 0], 0.3 * (1 - look) - 0.12 * look);
    turn(parts.botHead, [0, 0, 1], (1 - look) * 0.05 * Math.sin(t * 0.4) + look * 0.1 * Math.sin(t * 1.3));
    // The clip holds its first pose (typing) before the wave and its last
    // (typing again) after it.
    if (parts.botWave) {
      parts.botWave.action.time = Math.min(Math.max(wave, 0), parts.botWave.action.getClip().duration);
      parts.botWave.mixer.update(0);
    }
    // Both arms tap at the keys, the left on top of the clip's pose.
    const [leftArm, rightArm] = parts.botArms;
    leftArm?.object.quaternion.multiply(temp.quaternion.setFromAxisAngle(temp.axis.set(1, 0, 0), typing * Math.sin(t * 11)));
    turn(rightArm, [1, 0, 0], typing * Math.sin(t * 13 + 1));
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
    for (const { intensity, light } of parts.cabins)
      light.intensity = intensity * (1 + 0.05 * Math.sin(t * 7.3) * Math.sin(t * 2.1));

    // Her tether follows what it hangs from, swaying.
    scene.updateMatrixWorld();
    // Out of the socket under her pack, down a
    // little, then slack across to the ship's panel, bowing up and swaying.
    if (parts.suitSocket && parts.suitShipSocket) {
      const start = parts.suitSocket.getWorldPosition(new Vector3());
      const out = parts.suitSocket.localToWorld(new Vector3(0, -0.12, 0));
      const end = parts.suitShipSocket.getWorldPosition(new Vector3());
      const slack = out.distanceTo(end) * TETHER_SLACK;
      const sway = new Vector3(0, 0.06 * Math.sin(t * 0.55 + 1), 0.03 * Math.sin(t * 0.4));
      suitTether.update([
        start,
        ...Array.from({ length: TETHER_POINTS }, (_, index) => {
          const along = index / (TETHER_POINTS - 1);
          const bow = Math.sin(Math.PI * along);
          return out.clone().lerp(end, along).add(new Vector3(0, slack * bow, 0)).addScaledVector(sway, bow);
        }),
      ]);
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
      />
      <VirtualKeyboard
        lens={parts.computerKeyboardLens}
        lookingUp={suitLookingUp}
        mark={parts.computerKeyboard}
        moving={moving}
      />
      <HoloScreen
        head={parts.suitTypist?.head?.object}
        lens={parts.computerScreen}
        lookingUp={suitLookingUp}
        moving={moving}
      />
      <mesh material={suitTether.material} ref={suitTether.mesh} />

      {/* The planet's air, a bright rim round its edge. */}
      <Glow
        color="#ffffff"
        opacity={0.8}
        position={planetPosition}
        size={(layout.atmosphereRadius * 2 * PLANET_SCALE) / 0.82}
        texture={textures.air}
      />
      <object3D position={sunPosition} ref={sunMark} />
      <SolarPlanets from={cameraStart} sun={sunPosition} tilt={fromCallisto?.tilt} />
      <Glow position={sunPosition} size={layout.sun.glowRadius * 5} spriteRef={sunGlow} texture={textures.sunGlow} />
      {fromCallisto && (
        <>
          <Glow position={sunPosition} size={fromCallisto.sun.disc} texture={textures.sunGlow} />
          <Glow color="#fff4e0" opacity={0.7} position={sunPosition} size={fromCallisto.sun.rays} texture={textures.star} />
        </>
      )}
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
  // What's under the cursor, for its label.
  const hover = useMemo(hoverStore, []);
  // The faint cubes round the small things that have one.
  const markers = useMemo<MarkerElements>(() => new Map(), []);
  if (!layout) return null;
  return (
    <>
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
        <Scene layout={layout} moving={moving} />
        <HoverLabels store={hover} />
        <HoverMarkerTracker elements={markers} moving={moving} />
      </Canvas>
      <HoverMarkers elements={markers} store={hover} />
      <HoverLabel store={hover} />
    </>
  );
}
