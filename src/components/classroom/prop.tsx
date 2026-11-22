import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { Box3, Group, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import benchCushionLow from "@/assets/classroom/kenney-furniture/benchCushionLow.glb?url";
import bookcaseClosedWide from "@/assets/classroom/kenney-furniture/bookcaseClosedWide.glb?url";
import loungeDesignSofa from "@/assets/classroom/kenney-furniture/loungeDesignSofa.glb?url";
import plantSmall1 from "@/assets/classroom/kenney-furniture/plantSmall1.glb?url";
import plantSmall2 from "@/assets/classroom/kenney-furniture/plantSmall2.glb?url";
import plantSmall3 from "@/assets/classroom/kenney-furniture/plantSmall3.glb?url";
import pottedPlant from "@/assets/classroom/kenney-furniture/pottedPlant.glb?url";

// A piece of the room from Kenney's Furniture Kit (CC0;
// src/assets/classroom/kenney-furniture), as self-contained GLB files.

export type PropModel = "bench" | "bookcase" | "couch" | "potted-plant" | "plant-small-1" | "plant-small-2" | "plant-small-3";

const MODELS: Record<PropModel, string> = {
  bench: benchCushionLow,
  bookcase: bookcaseClosedWide,
  couch: loungeDesignSofa,
  "plant-small-1": plantSmall1,
  "plant-small-2": plantSmall2,
  "plant-small-3": plantSmall3,
  "potted-plant": pottedPlant,
};

type Props = {
  // Its height in the scene; it's scaled to it, keeping its proportions.
  height?: number;
  // Or its width, height and depth, each fitted on its own (a bench stretched
  // to seat two).
  size?: [number, number, number];
  model: PropModel;
  // Where the middle of its base goes.
  position: [number, number, number];
  rotationY?: number;
};

export function Prop({ height, model, position, rotationY = 0, size }: Props) {
  const gltf = useLoader(GLTFLoader, MODELS[model]);
  // The kit's models start at a corner, not their middle: each copy is moved
  // so its base's middle sits at the origin, then scaled.
  const object = useMemo(() => {
    const copy = gltf.scene.clone(true);
    // Furniture casts shadows and catches the students' (neon-sign.tsx).
    copy.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
    });
    const box = new Box3().setFromObject(copy);
    const center = box.getCenter(new Vector3());
    copy.position.set(-center.x, -box.min.y, -center.z);
    const holder = new Group();
    holder.add(copy);
    const own = box.getSize(new Vector3());
    if (size) holder.scale.set(size[0] / own.x, size[1] / own.y, size[2] / own.z);
    else holder.scale.setScalar((height ?? own.y) / own.y);
    return holder;
    // `size` by its values, so a new array each render doesn't rebuild it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf.scene, height, size?.[0], size?.[1], size?.[2]]);

  return <primitive object={object} position={position} rotation={[0, rotationY, 0]} />;
}
