import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import {
  AnimationMixer,
  Box3,
  Group,
  MeshStandardMaterial,
  Quaternion,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Bone,
  type Mesh,
} from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

import bodyUrl from "@/assets/classroom/kenney-animated/character.fbx?url";
import idleUrl from "@/assets/classroom/kenney-animated/idle.fbx?url";
import courseBot from "@/assets/classroom/kenney-animated/skins/courseBot.png?url";
import courseBoy from "@/assets/classroom/kenney-animated/skins/courseBoy.png?url";
import courseGirl from "@/assets/classroom/kenney-animated/skins/courseGirl.png?url";
import { personaNeckParts, personaParts, type Persona } from "@/components/classroom/persona-parts";
import { RoundMonster } from "@/components/classroom/round-monster";
import {
  envelope,
  hop,
  useStudentAction,
  type Liveliness,
  type StudentAction,
  type StudentActionName,
} from "@/components/classroom/student-actions";

// A student from Kenney's Animated Characters (CC0;
// src/assets/classroom/kenney-animated): one shared body with an outfit as its
// texture, breathing with the pack's idle clip. The pack has no sitting,
// waving or cheering, so those are posed here, on the rig's bones, over the
// idle clip each frame: sitting always, and now and then a wave, a nod
// (encouragement) or a cheer (arms up, a little hop).
//
// Each student is one of Matko's personas: an outfit texture made from
// Kenney's (scripts/classroom-outfits.mjs) and, where the body has no such
// shape, 3D parts on its head bone (persona-parts.ts). The course monster is
// round, like its avatar: a body of its own (round-monster.tsx).

export type StudentOutfit = Persona;
export type { StudentAction, StudentActionName } from "@/components/classroom/student-actions";

type HumanoidPersona = Exclude<Persona, "course-monster">;
const OUTFITS: Record<HumanoidPersona, string> = {
  "course-bot": courseBot,
  "course-boy": courseBoy,
  "course-girl": courseGirl,
};

// Standing height, in the scene's units; the body is scaled to it.
const HEIGHT = 1.45;

// A persona's head reshaped, in the body's own directions (sideways, up,
// front to back): the course bot's is wide and short, like its avatar's.
const HEAD_SHAPE: Partial<Record<HumanoidPersona, [number, number, number]>> = {
  "course-bot": [1.15, 0.78, 1],
};

// The bone's own axis that points most nearly along `direction` (given in the
// model's space), as 0 (x), 1 (y) or 2 (z), from its rotation in the model.
function boneAxisAlong(boneRotation: Quaternion, direction: Vector3): 0 | 1 | 2 {
  const local = direction.clone().applyQuaternion(boneRotation.clone().invert());
  const sizes = [Math.abs(local.x), Math.abs(local.y), Math.abs(local.z)];
  return sizes.indexOf(Math.max(...sizes)) as 0 | 1 | 2;
}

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
};

export type Glance = { at: [number, number, number]; every: number; first: number };

export function Student(props: Props) {
  return props.outfit === "course-monster" ? <RoundMonster {...props} /> : <HumanoidStudent {...props} outfit={props.outfit} />;
}

function HumanoidStudent({ action, glance, liveliness, moving, outfit, phase = 0, position, rotationY = 0, standing = false, stretched = false }: Props & { outfit: HumanoidPersona }) {
  const [body, idle] = useLoader(FBXLoader, [bodyUrl, idleUrl]);
  const skin = useLoader(TextureLoader, OUTFITS[outfit]);

  // This student's own copy of the body, in its outfit, scaled to HEIGHT.
  const { bones, headShape, scale, model } = useMemo(() => {
    skin.colorSpace = SRGBColorSpace;
    const copy = clone(body) as Group;
    const material = new MeshStandardMaterial({ map: skin, roughness: 0.85 });
    copy.traverse((object) => {
      if (!(object as Mesh).isMesh) return;
      (object as Mesh).material = material;
      // Casts a shadow from the stage light (stage-light.tsx).
      object.castShadow = true;
    });
    const size = new Box3().setFromObject(copy).getSize(new Vector3());
    const named = (name: string) => copy.getObjectByName(name) as Bone | undefined;
    const scale = HEIGHT / size.y;
    // The persona's parts, on the head bone so they move with it: turned and
    // scaled back so they keep the body's axes and the scene's units.
    const head = named("Head");
    const parts = personaParts(outfit);
    // The head's reshaping, turned into the bone's own axes (set each frame,
    // after the idle clip, in `pose`).
    let headShape: Vector3 | null = null;
    copy.updateMatrixWorld(true);
    const headRotation = head ? head.getWorldQuaternion(new Quaternion()) : new Quaternion();
    const shape = HEAD_SHAPE[outfit];
    if (head && shape) {
      headShape = new Vector3(1, 1, 1);
      const directions = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
      directions.forEach((direction, index) => headShape?.setComponent(boneAxisAlong(headRotation, direction), shape[index]));
      headShape.multiply(head.scale);
    }
    if (head && parts) {
      const headScale = head.getWorldScale(new Vector3()).x;
      parts.quaternion.copy(headRotation.clone().invert());
      parts.scale.setScalar(1 / (headScale * scale));
      // Undoes the head's reshaping, so the parts keep their own shape.
      const holder = new Group();
      if (headShape) holder.scale.set(head.scale.x / headShape.x, head.scale.y / headShape.y, head.scale.z / headShape.z);
      holder.add(parts);
      head.add(holder);
    }
    // Parts on the neck (the boy's hood), turned and scaled back the same way.
    const neck = named("Neck");
    const neckParts = personaNeckParts(outfit);
    if (neck && neckParts) {
      neckParts.quaternion.copy(neck.getWorldQuaternion(new Quaternion()).invert());
      neckParts.scale.setScalar(1 / (neck.getWorldScale(new Vector3()).x * scale));
      neck.add(neckParts);
    }
    return {
      bones: {
        head: named("Head"),
        hips: named("Hips"),
        leftArm: named("LeftArm"),
        leftFoot: named("LeftFoot"),
        leftForeArm: named("LeftForeArm"),
        leftLeg: named("LeftLeg"),
        leftUpLeg: named("LeftUpLeg"),
        rightArm: named("RightArm"),
        rightFoot: named("RightFoot"),
        rightForeArm: named("RightForeArm"),
        rightLeg: named("RightLeg"),
        rightUpLeg: named("RightUpLeg"),
        spine: named("Spine"),
      },
      headShape,
      model: copy,
      scale,
    };
  }, [body, outfit, skin]);

  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  // Where the hips rest, before the idle clip moves them.
  const restHips = useMemo(() => bones.hips?.position.clone() ?? null, [bones]);
  useEffect(() => {
    const clip = idle.animations[0];
    if (clip) mixer.clipAction(clip).play();
    return () => {
      mixer.stopAllAction();
    };
  }, [idle, mixer]);

  const step = useStudentAction({ action, liveliness, moving, phase });
  // The figure, raised for a cheer's hop (in the scene's units).
  const figure = useRef<Group>(null);

  useFrame(({ clock }) => {
    const t = moving ? clock.elapsedTime : 0;
    // The idle clip breathes; still, it holds one moment of it.
    // Seated, the idle clip plays slower (SEATED_PACE): calmer breathing.
    mixer.setTime(moving ? (t + phase) * (standing ? 1 : SEATED_PACE) : phase);
    // The idle clip is a standing one: its hips bob, which seated reads as
    // the whole body pulsing on the seat. Seated, a quarter of it is kept.
    if (!standing && restHips && bones.hips) bones.hips.position.lerpVectors(restHips, bones.hips.position, SEATED_IDLE);
    const { name, progress } = step(t);
    pose(model, bones, name, progress, t, standing, stretched);
    if (headShape) bones.head?.scale.copy(headShape);
    if (glance && moving) lookTowards(model, bones, glance, t);
    if (figure.current) figure.current.position.y = (standing ? 0 : SEAT_DROP * HEIGHT) + (name === "cheer" ? hop(progress, moving) : 0);
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group position={[0, standing ? 0 : SEAT_DROP * HEIGHT, 0]} ref={figure}>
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
const STRETCH = { shinForward: 0.85, thighDrop: 0.34 };

// How far each thigh turns out from straight ahead, seated (radians).
const KNEES_APART = 0.18;

// How far the body sinks so its hips (at about half its height, standing)
// rest on the seat when its legs bend, as a share of its height.
const SEAT_DROP = -0.29;


type Bones = {
  head?: Bone;
  hips?: Bone;
  leftArm?: Bone;
  leftFoot?: Bone;
  leftForeArm?: Bone;
  leftLeg?: Bone;
  leftUpLeg?: Bone;
  rightArm?: Bone;
  rightFoot?: Bone;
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
const TOWARDS = new Vector3();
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

// Sitting, and the action on top, written over the idle clip's pose each
// frame. The legs bend around their own axes (the same for both); the arms
// around the figure's forward axis (raiseArm).
function pose(model: Group, bones: Bones, name: StudentActionName | null, progress: number, t: number, standing: boolean, stretched: boolean) {
  if (!standing) {
    // Thighs forward, shins down, then the thighs turned a little apart round
    // the vertical, so the knees and feet don't meet (which reads as
    // cross-legged) and the shins still hang straight.
    // Stretched: the thighs tip down a little and the shins reach forward, so
    // the feet still rest on the floor, further ahead.
    const thighDrop = stretched ? STRETCH.thighDrop : 0;
    const knee = Math.PI / 2 - (stretched ? STRETCH.shinForward + STRETCH.thighDrop : 0);
    bones.leftUpLeg?.rotateX(-Math.PI / 2 + thighDrop);
    bones.rightUpLeg?.rotateX(-Math.PI / 2 + thighDrop);
    bones.leftLeg?.rotateX(knee);
    bones.rightLeg?.rotateX(knee);
    // The ankles turn back by the shins' lean, so the soles rest flat.
    if (stretched) {
      bones.leftFoot?.rotateX(STRETCH.shinForward);
      bones.rightFoot?.rotateX(STRETCH.shinForward);
    }
    model.updateMatrixWorld(true);
    FORWARD.set(0, 0, 1).transformDirection(model.matrixWorld);
    model.getWorldPosition(CENTER);
    for (const thigh of [bones.leftUpLeg, bones.rightUpLeg]) {
      if (!thigh) continue;
      thigh.getWorldPosition(ARM).sub(CENTER);
      // Which way round the vertical turns the thigh towards its own side.
      const outward = Math.sign(FORWARD.z * ARM.x - FORWARD.x * ARM.z) || 1;
      turnAroundWorldAxis(thigh, UP, outward * KNEES_APART);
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
    bones.head?.rotateX(amount * 0.35 * Math.sin(progress * Math.PI * 4));
    bones.spine?.rotateX(amount * 0.08);
  }
}
