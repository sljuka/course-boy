import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { AnimationMixer, LoadingManager, LoopOnce, LoopRepeat, type AnimationAction, type Group } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

import femaleB from "@/assets/classroom/kenney/character-female-b.glb?url";
import femaleF from "@/assets/classroom/kenney/character-female-f.glb?url";
import maleA from "@/assets/classroom/kenney/character-male-a.glb?url";
import maleF from "@/assets/classroom/kenney/character-male-f.glb?url";
import colormap from "@/assets/classroom/kenney/Textures/colormap.png?url";

// A student from Kenney's Mini Characters (CC0; src/assets/classroom/kenney),
// sitting, and playing the pack's own animations by name: a cheer (`jump`),
// encouragement (`emote-yes`, a nod) and a wave (`interact-right`), then
// back to sitting. Each character file holds all 32 of the pack's clips.

export type StudentModel = "female-b" | "female-f" | "male-a" | "male-f";
export type StudentActionName = "cheer" | "encourage" | "wave";
// `key` changes to play the action again (e.g. every answer).
export type StudentAction = { key: number; name: StudentActionName };

const MODELS: Record<StudentModel, string> = {
  "female-b": femaleB,
  "female-f": femaleF,
  "male-a": maleA,
  "male-f": maleF,
};

const CLIPS: Record<StudentActionName, string> = { cheer: "jump", encourage: "emote-yes", wave: "interact-right" };

// The models are about 0.7 tall; this fits them to the benches.
const SCALE = 1.6;

// The GLB files refer to their texture as `Textures/colormap.png`, next to
// them; the build renames it, so the loader is pointed at its real address.
const manager = new LoadingManager();
manager.setURLModifier((url) => (url.endsWith("Textures/colormap.png") ? colormap : url));

type Props = {
  action?: StudentAction;
  model: StudentModel;
  // Whether time passes: false shows one still pose (Reduce motion).
  moving: boolean;
  // Offsets this one's own nods and waves from the others'.
  phase?: number;
  position?: [number, number, number];
  rotationY?: number;
  // Nods or waves on its own every so many seconds (the intro); none if unset.
  liveliness?: { every: number; name: StudentActionName };
};

export function Student({ action, liveliness, model, moving, phase = 0, position, rotationY = 0 }: Props) {
  const gltf = useLoader(GLTFLoader, MODELS[model], (loader) => {
    loader.manager = manager;
  });
  // Each student gets its own copy: the loader caches one per file.
  const scene = useMemo(() => clone(gltf.scene) as Group, [gltf.scene]);
  const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
  const actions = useMemo(() => {
    const byName = new Map<string, AnimationAction>();
    for (const clip of gltf.animations) byName.set(clip.name, mixer.clipAction(clip));
    return byName;
  }, [gltf.animations, mixer]);
  const invalidate = useThree((state) => state.invalidate);
  const playing = useRef<AnimationAction | null>(null);
  const nextLively = useRef(phase * 3 + 2);

  const sit = actions.get("sit");

  // Sitting, always underneath.
  useEffect(() => {
    sit?.setLoop(LoopRepeat, Infinity).play();
    mixer.update(0);
    invalidate();
    return () => {
      mixer.stopAllAction();
    };
  }, [invalidate, mixer, sit]);

  // Back to sitting when a one-off clip ends.
  useEffect(() => {
    const onFinished = () => {
      if (playing.current && sit) playing.current.crossFadeTo(sit.reset().play(), 0.25, false);
      playing.current = null;
    };
    mixer.addEventListener("finished", onFinished);
    return () => mixer.removeEventListener("finished", onFinished);
  }, [mixer, sit]);

  function play(name: StudentActionName) {
    const clip = actions.get(CLIPS[name]);
    if (!clip || !sit) return;
    playing.current?.stop();
    clip.reset().setLoop(LoopOnce, 1);
    clip.clampWhenFinished = false;
    sit.crossFadeTo(clip.play(), 0.15, false);
    playing.current = clip;
    if (!moving) {
      // Still: hold the action's most telling moment instead of playing it.
      sit.stop();
      clip.time = clip.getClip().duration * 0.45;
      clip.paused = true;
      mixer.update(0);
    }
    invalidate();
  }

  useEffect(() => {
    if (action) play(action.name);
    // `play` reads only refs and stable values; replaying on `action` alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action]);

  useFrame(({ clock }, delta) => {
    if (!moving) return;
    if (liveliness && !playing.current && clock.elapsedTime > nextLively.current) {
      play(liveliness.name);
      nextLively.current = clock.elapsedTime + liveliness.every;
    }
    mixer.update(Math.min(delta, 0.1));
  });

  return <primitive object={scene} position={position} rotation={[0, rotationY, 0]} scale={SCALE} />;
}
