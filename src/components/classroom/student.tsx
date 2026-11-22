import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import {
  AnimationMixer,
  Box3,
  MeshStandardMaterial,
  Quaternion,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type Bone,
  type Group,
  type Mesh,
} from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

import bodyUrl from "@/assets/classroom/kenney-animated/character.fbx?url";
import idleUrl from "@/assets/classroom/kenney-animated/idle.fbx?url";
import courseBot from "@/assets/classroom/kenney-animated/skins/courseBot.png?url";
import courseBoy from "@/assets/classroom/kenney-animated/skins/courseBoy.png?url";
import courseGirl from "@/assets/classroom/kenney-animated/skins/courseGirl.png?url";
import courseMonster from "@/assets/classroom/kenney-animated/skins/courseMonster.png?url";
import { personaParts, type Persona } from "@/components/classroom/persona-parts";

// A student from Kenney's Animated Characters (CC0;
// src/assets/classroom/kenney-animated): one shared body with an outfit as its
// texture, breathing with the pack's idle clip. The pack has no sitting,
// waving or cheering, so those are posed here, on the rig's bones, over the
// idle clip each frame: sitting always, and now and then a wave, a nod
// (encouragement) or a cheer (arms up, a little hop).
//
// Each student is one of Matko's personas: an outfit texture made from
// Kenney's (scripts/classroom-outfits.mjs) and, where the body has no such
// shape, 3D parts on its head bone (persona-parts.ts).

export type StudentOutfit = Persona;
export type StudentActionName = "cheer" | "encourage" | "wave";
// `key` changes to play the action again (e.g. every answer).
export type StudentAction = { key: number; name: StudentActionName };

const OUTFITS: Record<StudentOutfit, string> = {
  "course-bot": courseBot,
  "course-boy": courseBoy,
  "course-girl": courseGirl,
  "course-monster": courseMonster,
};

// Standing height, in the scene's units; the body is scaled to it.
const HEIGHT = 1.45;
const ACTION_SECONDS: Record<StudentActionName, number> = { cheer: 1.4, encourage: 1.4, wave: 1.8 };

const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(Math.max(p, 0), 1));
// Up quickly, held, and back down: 0 → 1 → 0 over an action.
const envelope = (p: number) => ease(Math.min(p * 5, 1)) * ease(Math.min((1 - p) * 4, 1));

type Props = {
  action?: StudentAction;
  // Nods, waves or cheers on its own every so many seconds (the intro).
  liveliness?: { every: number; name: StudentActionName };
  // Whether time passes: false shows one still pose (Reduce motion).
  moving: boolean;
  outfit: StudentOutfit;
  // Offsets this one's idle and own actions from the others'.
  phase?: number;
  // Where the seat is: the hips are placed on it.
  position?: [number, number, number];
  rotationY?: number;
};

export function Student({ action, liveliness, moving, outfit, phase = 0, position, rotationY = 0 }: Props) {
  const [body, idle] = useLoader(FBXLoader, [bodyUrl, idleUrl]);
  const skin = useLoader(TextureLoader, OUTFITS[outfit]);
  const invalidate = useThree((state) => state.invalidate);

  // This student's own copy of the body, in its outfit, scaled to HEIGHT.
  const { bones, scale, model } = useMemo(() => {
    skin.colorSpace = SRGBColorSpace;
    const copy = clone(body) as Group;
    const material = new MeshStandardMaterial({ map: skin, roughness: 0.85 });
    copy.traverse((object) => {
      if (!(object as Mesh).isMesh) return;
      (object as Mesh).material = material;
      // Casts a shadow from the neon sign's spotlight (neon-sign.tsx).
      object.castShadow = true;
    });
    const size = new Box3().setFromObject(copy).getSize(new Vector3());
    const named = (name: string) => copy.getObjectByName(name) as Bone | undefined;
    const scale = HEIGHT / size.y;
    // The persona's parts, on the head bone so they move with it: turned and
    // scaled back so they keep the body's axes and the scene's units.
    const head = named("Head");
    const parts = personaParts(outfit);
    if (head && parts) {
      copy.updateMatrixWorld(true);
      const headRotation = head.getWorldQuaternion(new Quaternion());
      const headScale = head.getWorldScale(new Vector3()).x;
      parts.quaternion.copy(headRotation.invert());
      parts.scale.setScalar(1 / (headScale * scale));
      head.add(parts);
    }
    return {
      bones: {
        head: named("Head"),
        hips: named("Hips"),
        leftArm: named("LeftArm"),
        leftForeArm: named("LeftForeArm"),
        leftLeg: named("LeftLeg"),
        leftUpLeg: named("LeftUpLeg"),
        rightArm: named("RightArm"),
        rightForeArm: named("RightForeArm"),
        rightLeg: named("RightLeg"),
        rightUpLeg: named("RightUpLeg"),
        spine: named("Spine"),
      },
      model: copy,
      scale,
    };
  }, [body, outfit, skin]);

  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  useEffect(() => {
    const clip = idle.animations[0];
    if (clip) mixer.clipAction(clip).play();
    return () => {
      mixer.stopAllAction();
    };
  }, [idle, mixer]);

  // The action playing and when it started (−1: at the next frame).
  const current = useRef<{ name: StudentActionName; start: number } | null>(null);
  const nextLively = useRef(phase * 3 + 2);
  // The figure, raised for a cheer's hop (in the scene's units).
  const figure = useRef<Group>(null);
  useEffect(() => {
    if (action) current.current = { name: action.name, start: -1 };
    invalidate();
  }, [action, invalidate]);

  useFrame(({ clock }, delta) => {
    const t = moving ? clock.elapsedTime : 0;
    // The idle clip breathes; still, it holds one moment of it.
    mixer.setTime(moving ? t + phase : phase);

    if (moving && liveliness && !current.current && t > nextLively.current) {
      current.current = { name: liveliness.name, start: t };
      nextLively.current = t + liveliness.every;
    }
    let name: StudentActionName | null = null;
    let progress = 0;
    if (current.current) {
      if (current.current.start === -1) current.current.start = t;
      progress = moving ? (t - current.current.start) / ACTION_SECONDS[current.current.name] : 0.3;
      if (progress <= 1) name = current.current.name;
      else current.current = null;
    }
    void delta;
    pose(model, bones, name, progress, t);
    if (figure.current) figure.current.position.y = SEAT_DROP * HEIGHT + (name === "cheer" ? hop(progress, moving) : 0);
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group position={[0, SEAT_DROP * HEIGHT, 0]} ref={figure}>
        <primitive object={model} scale={scale} />
      </group>
    </group>
  );
}

// How far the body sinks so its hips (at about half its height, standing)
// rest on the seat when its legs bend, as a share of its height.
const SEAT_DROP = -0.33;

// A cheer's two little hops; still, half way up.
function hop(progress: number, moving: boolean): number {
  return moving ? 0.18 * envelope(progress) * Math.abs(Math.sin(progress * Math.PI * 2)) : 0.08;
}

type Bones = {
  head?: Bone;
  hips?: Bone;
  leftArm?: Bone;
  leftForeArm?: Bone;
  leftLeg?: Bone;
  leftUpLeg?: Bone;
  rightArm?: Bone;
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

// Sitting, and the action on top, written over the idle clip's pose each
// frame. The legs bend around their own axes (the same for both); the arms
// around the figure's forward axis (raiseArm).
function pose(model: Group, bones: Bones, name: StudentActionName | null, progress: number, t: number) {
  // Thighs forward, shins down.
  bones.leftUpLeg?.rotateX(-Math.PI / 2);
  bones.rightUpLeg?.rotateX(-Math.PI / 2);
  bones.leftLeg?.rotateX(Math.PI / 2);
  bones.rightLeg?.rotateX(Math.PI / 2);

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
  } else if (name === "encourage") {
    bones.head?.rotateX(amount * 0.35 * Math.sin(progress * Math.PI * 4));
    bones.spine?.rotateX(amount * 0.08);
  }
}
