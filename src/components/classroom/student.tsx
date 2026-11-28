import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
  AnimationClip,
  AnimationMixer,
  Box3,
  type Group,
  Quaternion,
  Vector3,
  PropertyBinding,
  type Bone,
  type Interpolant,
  type MeshStandardMaterial,
  type KeyframeTrack,
  type Mesh,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { addModelFiles, manager } from "@/components/classroom/model-files";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

import clipsMixamoUrl from "@/assets/classroom/characters/clips-mixamo.glb?url";
import classmateUrl from "@/assets/classroom/characters/classmate.glb?url";
import clipsUrl from "@/assets/classroom/characters/clips.glb?url";
import courseBotUrl from "@/assets/classroom/characters/course-bot.glb?url";
import courseBoyUrl from "@/assets/classroom/characters/course-boy.glb?url";
import courseGirlUrl from "@/assets/classroom/characters/course-girl.glb?url";
import courseMonsterUrl from "@/assets/classroom/characters/course-monster.glb?url";
import {
  envelope,
  hop,
  useStudentAction,
  type Liveliness,
  type StudentAction,
  type StudentActionName,
} from "@/components/classroom/student-actions";

// A student: one of Matko's personas (src/assets/classroom/characters), each
// its own body (`course-*.glb`) on one shared skeleton, the classroom's
// standard, so every clip plays on every body. The clips are their own file
// (`clips.glb`): Quaternius' idle and Matko's own, made in Blender
// (source/characters.blend). A student plays a base clip (the idle, or one
// made seated), now and then a routine clip over it, and the rest is posed
// here, on the skeleton's bones, each frame: sitting, and now and then a
// wave, a nod (encouragement) or a cheer (arms up, a little hop).

// The four personas, and a classmate who isn't one (she has no avatar).
export type Persona = "course-boy" | "course-girl" | "course-bot" | "course-monster" | "classmate" | Original;
// Models for comparison, only when their files are in characters/local
// (git-ignored): Mixamo's own characters (their licence doesn't let them be
// shared), and trials generated with Hunyuan3D 2 and rigged to the shared
// skeleton, until it's decided whether they replace the personas.
export type Original = "original-boy" | "original-girl" | "generated-girl";
const LOCAL = import.meta.glob("/src/assets/classroom/characters/local/*.{gltf,bin,jpg,png}", { eager: true, import: "default", query: "?url" }) as Record<string, string>;
const LOCAL_FILES = Object.fromEntries(Object.entries(LOCAL).map(([path, url]) => [path.split("/").pop() ?? path, url]));
addModelFiles(LOCAL_FILES);
export const ORIGINALS = (["generated-girl", "original-boy", "original-girl"] as const).filter((name) => LOCAL_FILES[`${name}.gltf`]);
export type StudentOutfit = Persona;
export type { StudentAction, StudentActionName } from "@/components/classroom/student-actions";

// Each persona's body, the height it's scaled to (scene units), and its
// hands' size (the human bodies' are a little big as they come).
const BODIES: Record<Persona, { hands: number; height: number; url: string }> = {
  "course-bot": { hands: 0.82, height: 1.5, url: courseBotUrl },
  // The boy and the girl are teenagers: shorter, with teen proportions
  // (modelled in Blender).
  "course-boy": { hands: 0.82, height: 1.35, url: courseBoyUrl },
  "course-girl": { hands: 0.82, height: 1.35, url: courseGirlUrl },
  // Short and round.
  "course-monster": { hands: 1, height: 1.2, url: courseMonsterUrl },
  // A teenager like the boy and the girl (the girl's body, recoloured, with
  // afro puffs).
  classmate: { hands: 0.82, height: 1.35, url: classmateUrl },
  "original-boy": { hands: 1, height: 1.45, url: LOCAL_FILES["original-boy.gltf"] ?? "" },
  "original-girl": { hands: 1, height: 1.35, url: LOCAL_FILES["original-girl.gltf"] ?? "" },
  "generated-girl": { hands: 1, height: 1.45, url: LOCAL_FILES["generated-girl.gltf"] ?? "" },
};

type Props = {
  action?: StudentAction;
  // Nods, waves or cheers on its own every so many seconds (the intro).
  liveliness?: Liveliness;
  // Whether time passes: false shows one still pose (Reduce motion).
  moving: boolean;
  outfit: StudentOutfit;
  // Offsets this one's idle and own actions from the others'.
  phase?: number;
  // Where the seat is: the hips are placed on it. Standing: where the feet
  // are (the presenter on the stage).
  position?: [number, number, number];
  rotationY?: number;
  standing?: boolean;
  // Seated with legs stretched out, feet on the floor ahead (lounging).
  stretched?: boolean;
  // Now and then turns its head towards something (a point in the scene):
  // first after `first` seconds, then every `every` seconds.
  glance?: Glance;
  // The clip it plays all along (clips.glb): `idle` unless chatting
  // (`talk`). A clip that poses the legs seats them itself.
  loop?: StudentClip;
  // Clips played now and then over the base one: each first after `first`
  // seconds, then every `every` seconds; one at a time (the first listed
  // wins when two are due).
  routines?: Routine[];
  // A clip held for as long as it's set: it blends in and loops, and when
  // unset blends slowly back out (HOLD_IN, HOLD_OUT); the practice test's
  // dance at a right answer, until the student moves on.
  hold?: StudentClip;
  // Plays the held clip once, then eases back out even while it's still set
  // (the practice test: one dance per right answer).
  holdOnce?: boolean;
};

export type StudentClip =
  | "breakdance-footwork"
  | "breakdance-freeze"
  | "clap"
  | "disapprove"
  | "hip-hop-dance-1"
  | "hip-hop-dance-2"
  | "hip-hop-dance-3"
  | "idle"
  | "jazz-dance-1"
  | "jazz-dance-2"
  | "point"
  | "salsa-dance"
  | "sit-crossed"
  | "stand-idle"
  | "stand-pointing"
  | "stand-talk"
  | "stand-talk-mixamo"
  | "talk";
// `standing`: a seated student stands up for it (in front of the seat) and
// sits back down at its end.
export type Routine = { clip: StudentClip; every: number; first: number; standing?: boolean };

export type Glance = { at: [number, number, number]; every: number; first: number };

export function Student({
  action,
  glance,
  liveliness,
  loop = "idle",
  moving,
  outfit,
  phase = 0,
  position,
  rotationY = 0,
  routines,
  hold,
  holdOnce = false,
  standing = false,
  stretched = false,
}: Props) {
  const body = BODIES[outfit];
  // The clips: Matko's own (CC0) and those from Mixamo (characters/README.md).
  const [clipFile, mixamoClipFile, character] = useLoader(GLTFLoader, [clipsUrl, clipsMixamoUrl, body.url], (loader) => {
    loader.manager = manager;
  });
  // Their rotations, and the body's movement (BODY_POSITION: the hips carry
  // everything) as an offset from the clip file's own rest
  // position; not the other positions and scales, which would force the body
  // it was made on onto this one.
  const clipMoves = useMemo(
    () =>
      [clipFile, mixamoClipFile].flatMap((file) => {
        const rest = file.scene.getObjectByName("Hips")?.position ?? new Vector3();
        return file.animations.map(
          (clip) =>
            new AnimationClip(
              clip.name,
              clip.duration,
              clip.tracks
                .filter((track) => track.name.endsWith(".quaternion") || track.name === BODY_POSITION)
                .map((track) => (track.name === BODY_POSITION ? shiftTrack(track, rest, -1) : track)),
            ),
        );
      }),
    [clipFile, mixamoClipFile],
  );
  // How high the hips are on the body the clips were made on (both files
  // share it): their movement is scaled to this body's.
  const clipHips = useMemo(() => {
    clipFile.scene.updateMatrixWorld(true);
    return clipFile.scene.getObjectByName("Hips")?.getWorldPosition(new Vector3()).y ?? 1;
  }, [clipFile]);

  // This student's own copy of its body, scaled to its height.
  const { bones, footPitch, hipsHeight, scale, model, seatDrop, standDrop } = useMemo(() => {
    const copy = clone(character.scene) as Group;
    copy.traverse((object) => {
      if (!(object as Mesh).isMesh) return;
      // Casts a shadow from the stage light (stage-light.tsx).
      object.castShadow = true;
      // Never skipped as off-screen: that's judged from the standing rest
      // pose, so posed feet (stretched out, seated) vanished close up.
      object.frustumCulled = false;
      // Matte, not glossy (smooth-shaded, the bodies' own materials shine),
      // unless a material is meant to shine: named "(glossy)" in Blender.
      const materials = [(object as Mesh).material].flat() as MeshStandardMaterial[];
      for (const material of materials) {
        if (!material.isMeshStandardMaterial || material.name.includes("(glossy)")) continue;
        material.roughness = Math.max(material.roughness, MATTE);
        material.metalness = 0;
      }
    });
    const box = new Box3().setFromObject(copy);
    const size = box.getSize(new Vector3());
    const named = (name: string) => copy.getObjectByName(name) as Bone | undefined;
    // Smaller hands: the hand bones scaled, the fingers with them (the clips
    // only turn bones, so this stays).
    for (const hand of ["LeftHand", "RightHand"]) named(hand)?.scale.multiplyScalar(body.hands);
    const scale = body.height / size.y;
    // Seated, the hips rest a little above the seat (SEAT_LIFT); standing,
    // the feet on the floor.
    copy.updateMatrixWorld(true);
    const hipsY = named("Hips")?.getWorldPosition(new Vector3()).y ?? size.y / 2;
    const seatDrop = -hipsY * scale + SEAT_LIFT;
    const standDrop = -box.min.y * scale;
    // How far the ankle-to-toes bone points below level with the soles flat
    // (the rest pose): seated, the feet are aimed so again.
    const foot = named("LeftFoot")?.getWorldPosition(new Vector3());
    const toes = named("LeftToeBase")?.getWorldPosition(new Vector3());
    const footPitch = foot && toes ? Math.atan2(foot.y - toes.y, Math.hypot(toes.x - foot.x, toes.z - foot.z)) : 0;
    return {
      bones: {
        head: named("Head"),
        hips: named("Hips"),
        leftArm: named("LeftArm"),
        leftFoot: named("LeftFoot"),
        leftToes: named("LeftToeBase"),
        leftForeArm: named("LeftForeArm"),
        leftLeg: named("LeftLeg"),
        leftUpLeg: named("LeftUpLeg"),
        rightArm: named("RightArm"),
        rightFoot: named("RightFoot"),
        rightToes: named("RightToeBase"),
        rightForeArm: named("RightForeArm"),
        rightLeg: named("RightLeg"),
        rightUpLeg: named("RightUpLeg"),
        spine: named("Spine"),
      },
      footPitch,
      hipsHeight: hipsY,
      model: copy,
      scale,
      seatDrop,
      standDrop,
    };
  }, [body.hands, body.height, character]);

  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  // Where the hips rest, before the idle clip moves them.
  const restHips = useMemo(() => bones.hips?.position.clone() ?? null, [bones]);
  // Where the hips rest in this body, and the clips for it: the movement
  // around its own rest position.
  const restBody = useMemo(() => model.getObjectByName("Hips")?.position.clone() ?? null, [model]);
  const clips = useMemo(
    () =>
      clipMoves.map(
        (clip) =>
          new AnimationClip(
            clip.name,
            clip.duration,
            clip.tracks.map((track) =>
              track.name === BODY_POSITION && restBody ? shiftTrack(track, restBody, 1, hipsHeight / clipHips) : track,
            ),
          ),
      ),
    [clipHips, clipMoves, hipsHeight, restBody],
  );
  const base = useMemo(() => findClip(clips, loop), [clips, loop]);
  // A base clip made seated (SEATED_CLIPS) seats the student itself.
  const legsFromClip = SEATED_CLIPS.includes(loop);
  const overlays = useMemo(
    () => (routines ?? []).flatMap((routine) => clipOverlay(model, findClip(clips, routine.clip), routine) ?? []),
    [clips, model, routines],
  );
  useEffect(() => {
    if (base) mixer.clipAction(base).play();
    return () => {
      mixer.stopAllAction();
    };
  }, [base, mixer]);

  const step = useStudentAction({ action, liveliness, moving, phase });
  // The points that mustn't go through the floor (a bone, a point along it,
  // in the body's own units), and how far the body's surface reaches past
  // each: the middle of the head, the hands, the toes and the heels.
  const contacts = useMemo(() => {
    const named = (name: string) => model.getObjectByName(name) as Bone | undefined;
    return [
      [named("Head"), HEAD_MIDDLE, HEAD_REACH],
      [named("LeftHand"), 0, 0.04],
      [named("RightHand"), 0, 0.04],
      [named("LeftToeBase"), 0, 0.03],
      [named("RightToeBase"), 0, 0.03],
      [named("LeftFoot"), 0, 0.07],
      [named("RightFoot"), 0, 0.07],
    ] as const;
  }, [model]);
  // The held clip (`hold`): which, from when, how far blended in (0–1), and
  // the scene time it was last updated.
  const held = useRef<{ last: number; name: StudentClip | null; sample: ReturnType<typeof clipSampler>; start: number; weight: number }>({
    last: 0,
    name: null,
    sample: null,
    start: 0,
    weight: 0,
  });
  // The figure, raised for a cheer's hop (in the scene's units).
  const figure = useRef<Group>(null);
  // Eyes that blink: a body's meshes with a "blink" shape (morph target),
  // made in Blender (the generated girl's eyes), and when the next blink
  // starts (scene time).
  const blinkers = useMemo(() => {
    const found: { index: number; influences: number[] }[] = [];
    model.traverse((object) => {
      const mesh = object as Mesh;
      const index = mesh.morphTargetDictionary?.blink;
      if (index !== undefined && mesh.morphTargetInfluences) found.push({ index, influences: mesh.morphTargetInfluences });
    });
    return found;
  }, [model]);
  const nextBlink = useRef<number | null>(null);

  useFrame(({ clock }) => {
    const t = moving ? clock.elapsedTime : 0;
    // The idle clip breathes; still, it holds one moment of it.
    // Seated, the idle clip plays slower (SEATED_PACE): calmer breathing.
    // (`talk` plays at its own pace.)
    const pace = standing || loop !== "idle" ? 1 : SEATED_PACE;
    mixer.setTime(moving ? (t + phase) * pace : phase);
    // The held clip: blending towards in (set) or out (unset), looping.
    const dt = Math.min(Math.max(t - held.current.last, 0), 0.1);
    held.current.last = t;
    if (moving) {
      const state = held.current;
      if (hold && state.name !== hold && state.weight < 0.01) {
        state.name = hold;
        state.start = t;
        state.sample = clipSampler(model, findClip(clips, hold));
      }
      // Played once: out as it nears its end (HOLD_OUT before).
      const finished = holdOnce && state.sample !== null && t - state.start > state.sample.duration - HOLD_OUT;
      const goal = hold && state.name === hold && !finished ? 1 : 0;
      const step = dt / (goal > state.weight ? HOLD_IN : HOLD_OUT);
      state.weight = goal > state.weight ? Math.min(goal, state.weight + step) : Math.max(goal, state.weight - step);
      if (state.weight > 0 && state.sample) {
        const eased = state.weight * state.weight * (3 - 2 * state.weight);
        state.sample.write((t - state.start) % state.sample.duration, eased);
      } else if (state.weight === 0 && !(holdOnce && state.name === hold)) {
        // (A clip played once stays named until `hold` changes, so it
        // doesn't start over.)
        state.name = null;
        state.sample = null;
      }
    }
    // How far up from the seat, for a routine played standing (0–1).
    let rise = 0;
    if (moving) {
      for (const overlay of overlays) {
        const played = overlay.apply(t);
        if (played === null) continue;
        rise = played;
        break;
      }
    }
    // The idle clip is a standing one: its hips bob, which seated reads as
    // the whole body pulsing on the seat. Seated, a tenth of it is kept.
    if (!standing && restHips && bones.hips) bones.hips.position.lerpVectors(restHips, bones.hips.position, SEATED_IDLE + (1 - SEATED_IDLE) * rise);
    const { name, progress } = step(t);
    // Standing up: the legs go from seated back towards the clip's own
    // (standing) pose, and the body leans forward on the way up and down.
    const legs = LEG_BONES.map((key) => bones[key]?.quaternion.clone());
    pose(model, bones, name, progress, t, standing || legsFromClip, stretched, footPitch);
    if (rise > 0) {
      LEG_BONES.forEach((key, index) => {
        const standingLeg = legs[index];
        if (standingLeg) bones[key]?.quaternion.slerp(standingLeg, rise);
      });
      model.updateMatrixWorld(true);
      SIDE.set(1, 0, 0).transformDirection(model.matrixWorld);
      if (bones.spine) turnAroundWorldAxis(bones.spine, SIDE, Math.sin(Math.PI * rise) * STAND_LEAN);
    }
    if (glance && moving) lookTowards(model, bones, glance, t);
    if (blinkers.length > 0) {
      // Still (Reduce motion), the eyes stay open.
      const closed = moving ? blink(t, nextBlink) : 0;
      for (const { index, influences } of blinkers) influences[index] = closed;
    }
    if (figure.current) {
      // Up from the seat onto the floor, below it by the seat's height.
      const upFromSeat = standDrop - (position?.[1] ?? 0);
      const seated = standing ? standDrop : seatDrop + (upFromSeat - seatDrop) * rise;
      figure.current.position.y = seated + (name === "cheer" ? hop(progress, moving) : 0);
      figure.current.position.z = rise * STAND_FORWARD;
      // Standing, nothing goes through the floor: if a pose (a dance on the
      // floor) takes the head, a hand or a foot below it, the body is lifted
      // by that much.
      if (standing && figure.current.parent) {
        figure.current.updateMatrixWorld(true);
        const floor = figure.current.parent.getWorldPosition(FLOOR_AT).y;
        let lowest = Infinity;
        for (const [bone, along, reach] of contacts) {
          if (!bone) continue;
          lowest = Math.min(lowest, bone.localToWorld(CONTACT.set(0, along, 0)).y - reach * scale);
        }
        if (lowest < floor) figure.current.position.y += floor - lowest;
      }
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group position={[0, standing ? standDrop : seatDrop, 0]} ref={figure}>
        <primitive object={model} scale={scale} />
      </group>
    </group>
  );
}

// The share of the idle clip's hip movement kept while seated, and how fast
// the clip plays then.
const SEATED_IDLE = 0.1;
const SEATED_PACE = 0.45;

// Seated and stretched: how far the thighs tip down from level, and the shins
// reach forward from straight down (radians).
const STRETCH = { shinForward: 0.6, thighDrop: 0.15 };

// How far each thigh turns out from straight ahead, seated (radians).
const KNEES_APART = 0.18;

// The clips made seated, which pose the legs themselves (the idle, made
// standing, animates them too, but the student is seated in code).
const SEATED_CLIPS: StudentClip[] = ["sit-crossed", "talk"];

// Standing up from the seat: how long it takes (s), how far forward of it he
// stands (scene units), and how far he leans forward on the way (radians).
const STAND_SECONDS = 0.8;
const STAND_FORWARD = 0.3;
const STAND_LEAN = 0.35;
const LEG_BONES = ["leftUpLeg", "leftLeg", "leftFoot", "rightUpLeg", "rightLeg", "rightFoot"] as const;

// A blink: how long it takes (s), and the shortest and longest wait between
// two (s).
const BLINK_SECONDS = 0.14;
const BLINK_WAIT = [2, 6] as const;

// How far closed the eyes are at `t` (0–1), on a blink now and then, every
// BLINK_WAIT apart; `next` holds when the next one starts.
function blink(t: number, next: { current: number | null }) {
  const wait = () => BLINK_WAIT[0] + Math.random() * (BLINK_WAIT[1] - BLINK_WAIT[0]);
  // First, and after the scene's clock started over, the first blink is a
  // wait away.
  if (next.current === null || next.current - t > BLINK_WAIT[1]) next.current = t + wait();
  const since = t - next.current;
  if (since < 0) return 0;
  if (since > BLINK_SECONDS) {
    next.current = t + wait();
    return 0;
  }
  return Math.sin((Math.PI * since) / BLINK_SECONDS);
}

// The least roughness a character's material has: matte.
const MATTE = 0.85;

// How far above the seat the hips rest, seated (scene units).
const SEAT_LIFT = 0.057;


type Bones = {
  head?: Bone;
  hips?: Bone;
  leftArm?: Bone;
  leftFoot?: Bone;
  leftToes?: Bone;
  leftForeArm?: Bone;
  leftLeg?: Bone;
  leftUpLeg?: Bone;
  rightArm?: Bone;
  rightFoot?: Bone;
  rightToes?: Bone;
  rightForeArm?: Bone;
  rightLeg?: Bone;
  rightUpLeg?: Bone;
  spine?: Bone;
};

const FORWARD = new Vector3();
const SIDE = new Vector3();
const ARM = new Vector3();
const CENTER = new Vector3();
const AXIS = new Vector3();
const PARENT = new Quaternion();
const TURN = new Quaternion();

// Turns a bone around an axis given in world space. (Three's own
// rotateOnWorldAxis assumes an unrotated parent, which a bone never has.)
function turnAroundWorldAxis(bone: Bone, worldAxis: Vector3, angle: number) {
  if (bone.parent) bone.parent.getWorldQuaternion(PARENT);
  else PARENT.identity();
  AXIS.copy(worldAxis).applyQuaternion(PARENT.invert()).normalize();
  bone.quaternion.premultiply(TURN.setFromAxisAngle(AXIS, angle));
}

// Turns an arm out and up around the figure's own forward axis, away from the
// body on whichever side it is: the rig's local axes differ per arm, so the
// turn is worked out in the world, not in the bone's own axes.
function raiseArm(model: Group, arm: Bone | undefined, angle: number) {
  if (!arm) return;
  arm.getWorldPosition(ARM);
  model.getWorldPosition(CENTER);
  const side = Math.sign(ARM.sub(CENTER).dot(SIDE)) || 1;
  turnAroundWorldAxis(arm, FORWARD, side * angle);
}

const UP = new Vector3(0, 1, 0);
const FROM = new Vector3();
const TO = new Vector3();
const ROTATE = new Quaternion();

// Turns a bone so the way to its child bone points along `direction` (in the
// world), whatever the rig's own bone axes are.
function aimBone(bone: Bone | undefined, child: Bone | undefined, direction: Vector3) {
  if (!bone || !child) return;
  bone.parent?.updateMatrixWorld(true);
  bone.updateMatrixWorld(true);
  child.getWorldPosition(FROM).sub(bone.getWorldPosition(TO)).normalize();
  ROTATE.setFromUnitVectors(FROM, TO.copy(direction).normalize());
  if (bone.parent) bone.parent.getWorldQuaternion(PARENT);
  else PARENT.identity();
  // The same turn, in the bone's parent's space.
  const inverse = PARENT.clone().invert();
  bone.quaternion.premultiply(inverse.multiply(ROTATE).multiply(PARENT));
  bone.updateMatrixWorld(true);
}

function findClip(clips: AnimationClip[], name: StudentClip): AnimationClip | undefined {
  return clips.find((clip) => clip.name === name);
}

// How long a routine clip takes to blend in and out of the base one (s).
const ROUTINE_FADE = 0.3;
// How long a held clip takes to blend in, and back out to the idle (s).
const HOLD_IN = 0.4;
const HOLD_OUT = 1.2;

// Writes a clip's pose at a time over the body's, blended by a weight (0–1):
// only the bones it animates, their turns and (for the hips) their place.
function clipSampler(model: Group, clip: AnimationClip | undefined) {
  if (!clip) return null;
  const turns: { bone: Bone; sample: Interpolant }[] = [];
  const moves: { bone: Bone; sample: Interpolant }[] = [];
  for (const track of clip.tracks) {
    const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
    const bone = model.getObjectByName(nodeName) as Bone | undefined;
    const sampled = track as typeof track & { createInterpolant: () => Interpolant };
    if (bone && propertyName === "quaternion") turns.push({ bone, sample: sampled.createInterpolant() });
    if (bone && propertyName === "position") moves.push({ bone, sample: sampled.createInterpolant() });
  }
  const turn = new Quaternion();
  const place = new Vector3();
  return {
    duration: clip.duration,
    write(time: number, weight: number) {
      for (const { bone, sample } of turns) bone.quaternion.slerp(turn.fromArray(sample.evaluate(time) as ArrayLike<number> as number[]), weight);
      for (const { bone, sample } of moves) bone.position.lerp(place.fromArray(sample.evaluate(time) as ArrayLike<number> as number[]), weight);
    },
  };
}

// A clip written over the base one's pose, by hand rather than by the mixer:
// only the bones it animates, each turned towards the clip's rotation by how
// far the routine has blended in. (The mixer would blend bones the clip
// doesn't animate back towards the rest pose.)
const BODY_POSITION = "Hips.position";

// A copy of a position track, scaled by `scale` and then moved by `by`
// (times `sign`).
function shiftTrack(track: KeyframeTrack, by: Vector3, sign: 1 | -1, scale = 1): KeyframeTrack {
  const copy = track.clone();
  for (let index = 0; index < copy.values.length; index += 3) {
    copy.values[index] = copy.values[index] * scale + sign * by.x;
    copy.values[index + 1] = copy.values[index + 1] * scale + sign * by.y;
    copy.values[index + 2] = copy.values[index + 2] * scale + sign * by.z;
  }
  return copy;
}

function clipOverlay(model: Group, clip: AnimationClip | undefined, routine: Routine) {
  if (!clip) return null;
  const channels: { bone: Bone; sample: Interpolant }[] = [];
  const moves: { bone: Bone; sample: Interpolant }[] = [];
  for (const track of clip.tracks) {
    const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
    const bone = model.getObjectByName(nodeName) as Bone | undefined;
    // Each track samples itself (glTF's cubic curves need GLTFLoader's own
    // interpolant, which it sets on the track; Three's types don't list it).
    const sampled = track as typeof track & { createInterpolant: () => Interpolant };
    if (bone && propertyName === "quaternion") channels.push({ bone, sample: sampled.createInterpolant() });
    if (bone && propertyName === "position") moves.push({ bone, sample: sampled.createInterpolant() });
  }
  const target = new Quaternion();
  const place = new Vector3();
  return {
    // Writes the clip's pose if it's playing at `t`: null if not, else how
    // far up from the seat for a standing one (0–1, eased), else 0.
    apply(t: number): number | null {
      if (t < routine.first) return null;
      const time = (t - routine.first) % routine.every;
      if (time > clip.duration) return null;
      const ramp = (x: number, over: number) => Math.min(Math.max(x / over, 0), 1);
      const weight = ramp(time, ROUTINE_FADE) * ramp(clip.duration - time, ROUTINE_FADE);
      const up = ramp(time, STAND_SECONDS) * ramp(clip.duration - time, STAND_SECONDS);
      for (const { bone, sample } of channels) {
        target.fromArray(sample.evaluate(time) as ArrayLike<number> as number[]);
        bone.quaternion.slerp(target, weight);
      }
      for (const { bone, sample } of moves) {
        place.fromArray(sample.evaluate(time) as ArrayLike<number> as number[]);
        bone.position.lerp(place, weight);
      }
      return routine.standing ? up * up * (3 - 2 * up) : 0;
    },
  };
}
const TOWARDS = new Vector3();
const FLOOR_AT = new Vector3();
// The middle of the head, along the head bone from its base, and how far the
// head reaches round it (the body's units; the bodies' heads are about 0.3).
const HEAD_MIDDLE = 0.14;
const HEAD_REACH = 0.15;
const CONTACT = new Vector3();
// How long a glance lasts, and how far the head and the upper body may turn.
const GLANCE_SECONDS = 3.2;
const GLANCE_MAX_TURN = 1.2;

// A glance (see Glance): the head, helped a little by the spine, turns round
// the vertical towards the point, holds, and turns back.
function lookTowards(model: Group, bones: Bones, glance: Glance, t: number) {
  if (t < glance.first || !bones.head) return;
  const since = (t - glance.first) % glance.every;
  if (since > GLANCE_SECONDS) return;
  const amount = envelope(since / GLANCE_SECONDS);
  model.updateMatrixWorld(true);
  FORWARD.set(0, 0, 1).transformDirection(model.matrixWorld);
  bones.head.getWorldPosition(CENTER);
  TOWARDS.set(...glance.at).sub(CENTER);
  // The turn round the vertical from where it faces to the point.
  const angle = Math.atan2(FORWARD.z * TOWARDS.x - FORWARD.x * TOWARDS.z, FORWARD.x * TOWARDS.x + FORWARD.z * TOWARDS.z);
  const turn = Math.max(-GLANCE_MAX_TURN, Math.min(GLANCE_MAX_TURN, angle)) * amount;
  if (bones.spine) turnAroundWorldAxis(bones.spine, UP, turn * 0.3);
  turnAroundWorldAxis(bones.head, UP, turn * 0.7);
}

// Sitting, and the action on top, written over the clips' pose each frame,
// all in the world's directions: the legs aimed (aimBone), the arms turned
// round the figure's forward axis (raiseArm), the nod round its side axis.
function pose(
  model: Group,
  bones: Bones,
  name: StudentActionName | null,
  progress: number,
  t: number,
  standing: boolean,
  stretched: boolean,
  footPitch: number,
) {
  if (!standing) {
    // Thighs forward, shins down, feet flat, worked out in the figure's own
    // directions and aimed in the world (so they don't depend on the rig's
    // bone axes). The thighs turn a little apart, so the knees and feet don't
    // meet. Stretched: the thighs tip down a little and the shins reach
    // forward, the feet resting on the floor further ahead.
    model.updateMatrixWorld(true);
    FORWARD.set(0, 0, 1).transformDirection(model.matrixWorld);
    SIDE.set(1, 0, 0).transformDirection(model.matrixWorld);
    const up = UP;
    const thighDrop = stretched ? STRETCH.thighDrop : 0;
    const shinForward = stretched ? STRETCH.shinForward : 0;
    for (const [sign, upLeg, leg, foot, toes] of [
      [1, bones.leftUpLeg, bones.leftLeg, bones.leftFoot, bones.leftToes],
      [-1, bones.rightUpLeg, bones.rightLeg, bones.rightFoot, bones.rightToes],
    ] as const) {
      // Ahead, turned out to its own side (+x is the figure's left).
      const ahead = FORWARD.clone().multiplyScalar(Math.cos(KNEES_APART)).addScaledVector(SIDE, sign * Math.sin(KNEES_APART));
      aimBone(upLeg, leg, ahead.clone().multiplyScalar(Math.cos(thighDrop)).addScaledVector(up, -Math.sin(thighDrop)));
      aimBone(leg, foot, ahead.clone().multiplyScalar(Math.sin(shinForward)).addScaledVector(up, -Math.cos(shinForward)));
      // At rest (standing, soles flat) the ankle-to-toes bone points down by
      // footPitch (measured on the body): aimed so again, the soles rest flat.
      aimBone(foot, toes, ahead.clone().multiplyScalar(Math.cos(footPitch)).addScaledVector(up, -Math.sin(footPitch)));
    }
  }

  if (!name) return;
  model.updateMatrixWorld(true);
  FORWARD.set(0, 0, 1).transformDirection(model.matrixWorld);
  SIDE.set(1, 0, 0).transformDirection(model.matrixWorld);
  const amount = envelope(progress);
  if (name === "wave") {
    raiseArm(model, bones.rightArm, amount * 2.2);
    model.updateMatrixWorld(true);
    raiseArm(model, bones.rightForeArm, amount * (0.5 + 0.35 * Math.sin(t * 10)));
  } else if (name === "cheer") {
    raiseArm(model, bones.leftArm, amount * 2.4);
    raiseArm(model, bones.rightArm, amount * 2.4);
  } else if (name === "present") {
    // The right arm out towards the board (on the presenter's right), the
    // hand moving a little as if pointing things out.
    raiseArm(model, bones.rightArm, amount * (1.35 + 0.1 * Math.sin(t * 3)));
  } else if (name === "encourage") {
    // Nods, and leans in a little: round the figure's side axis.
    if (bones.spine) turnAroundWorldAxis(bones.spine, SIDE, amount * 0.08);
    model.updateMatrixWorld(true);
    if (bones.head) turnAroundWorldAxis(bones.head, SIDE, amount * 0.35 * Math.sin(progress * Math.PI * 4));
  }
}
