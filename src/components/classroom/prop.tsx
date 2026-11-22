import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { Box3, Group, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import plantSmall1 from "@/assets/classroom/kenney-furniture/plantSmall1.glb?url";
import plantSmall2 from "@/assets/classroom/kenney-furniture/plantSmall2.glb?url";
import plantSmall3 from "@/assets/classroom/kenney-furniture/plantSmall3.glb?url";
import pottedPlant from "@/assets/classroom/kenney-furniture/pottedPlant.glb?url";

// A piece of the room from Kenney's Furniture Kit (CC0;
// src/assets/classroom/kenney-furniture), as self-contained GLB files.

export type PropModel = "potted-plant" | "plant-small-1" | "plant-small-2" | "plant-small-3";

const MODELS: Record<PropModel, string> = {
  "plant-small-1": plantSmall1,
  "plant-small-2": plantSmall2,
  "plant-small-3": plantSmall3,
  "potted-plant": pottedPlant,
};

type Props = {
  // Its height in the scene; it's scaled to it.
  height: number;
  model: PropModel;
  // Where the middle of its base goes.
  position: [number, number, number];
  rotationY?: number;
};

export function Prop({ height, model, position, rotationY = 0 }: Props) {
  const gltf = useLoader(GLTFLoader, MODELS[model]);
  // The kit's models start at a corner, not their middle: each copy is moved
  // so its base's middle sits at the origin, then scaled.
  const object = useMemo(() => {
    const copy = gltf.scene.clone(true);
    const box = new Box3().setFromObject(copy);
    const center = box.getCenter(new Vector3());
    copy.position.set(-center.x, -box.min.y, -center.z);
    const holder = new Group();
    holder.add(copy);
    holder.scale.setScalar(height / box.getSize(new Vector3()).y);
    return holder;
  }, [gltf.scene, height]);

  return <primitive object={object} position={position} rotation={[0, rotationY, 0]} />;
}
