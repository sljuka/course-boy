import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { Box3, Group, LoadingManager, Vector3, type Mesh } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import benchCushionLow from "@/assets/classroom/kenney-furniture/benchCushionLow.glb?url";
import bookcaseClosedWide from "@/assets/classroom/kenney-furniture/bookcaseClosedWide.glb?url";
import plantSmall1 from "@/assets/classroom/kenney-furniture/plantSmall1.glb?url";
import plantSmall2 from "@/assets/classroom/kenney-furniture/plantSmall2.glb?url";
import plantSmall3 from "@/assets/classroom/kenney-furniture/plantSmall3.glb?url";
import plantBin from "@/assets/classroom/polyhaven/potted_plant_04/potted_plant_04.bin?url";
import plantGltf from "@/assets/classroom/polyhaven/potted_plant_04/potted_plant_04_1k.gltf?url";
import plantArm from "@/assets/classroom/polyhaven/potted_plant_04/textures/potted_plant_04_arm_1k.jpg?url";
import plantDiff from "@/assets/classroom/polyhaven/potted_plant_04/textures/potted_plant_04_diff_1k.jpg?url";
import plantNor from "@/assets/classroom/polyhaven/potted_plant_04/textures/potted_plant_04_nor_gl_1k.jpg?url";
import sofaBin from "@/assets/classroom/polyhaven/sofa_02/sofa_02.bin?url";
import sofaGltf from "@/assets/classroom/polyhaven/sofa_02/sofa_02_1k.gltf?url";
import sofaArm from "@/assets/classroom/polyhaven/sofa_02/textures/sofa_02_arm_1k.jpg?url";
import sofaDiff from "@/assets/classroom/polyhaven/sofa_02/textures/sofa_02_diff_1k.jpg?url";
import sofaNor from "@/assets/classroom/polyhaven/sofa_02/textures/sofa_02_nor_gl_1k.jpg?url";

// A piece of the room, as a self-contained GLB file: Kenney's Furniture Kit
// (CC0; src/assets/classroom/kenney-furniture), low-poly, or Poly Haven's
// realistic models (CC0; src/assets/classroom/polyhaven).
//
// Poly Haven's come as a .gltf beside its .bin and textures, which it names
// by relative path; the build renames every file, so the loader is pointed
// at the files' real addresses. (Packed into one GLB, its
// textures would load from blob: addresses, which the window's
// Content-Security-Policy doesn't allow fetching.)

export type PropModel = "bench" | "bookcase" | "couch" | "potted-plant" | "plant-small-1" | "plant-small-2" | "plant-small-3";

const MODELS: Record<PropModel, string> = {
  bench: benchCushionLow,
  bookcase: bookcaseClosedWide,
  couch: sofaGltf,
  "plant-small-1": plantSmall1,
  "plant-small-2": plantSmall2,
  "plant-small-3": plantSmall3,
  "potted-plant": plantGltf,
};

// The files each Poly Haven model refers to, by the path it uses.
const FILES: Partial<Record<PropModel, Record<string, string>>> = {
  couch: {
    "sofa_02.bin": sofaBin,
    "textures/sofa_02_arm_1k.jpg": sofaArm,
    "textures/sofa_02_diff_1k.jpg": sofaDiff,
    "textures/sofa_02_nor_gl_1k.jpg": sofaNor,
  },
  "potted-plant": {
    "potted_plant_04.bin": plantBin,
    "textures/potted_plant_04_arm_1k.jpg": plantArm,
    "textures/potted_plant_04_diff_1k.jpg": plantDiff,
    "textures/potted_plant_04_nor_gl_1k.jpg": plantNor,
  },
};

// One map for every model's files (their names don't collide): the loader is
// shared between models (React Three Fiber keeps one per loader class), so a
// map per model would be swapped out while another model still loads.
const ALL_FILES: Record<string, string> = Object.assign({}, ...Object.values(FILES));
const manager = new LoadingManager();
manager.setURLModifier((url) => {
  const path = Object.keys(ALL_FILES).find((name) => url.endsWith(name));
  return path ? ALL_FILES[path] : url;
});

type Props = {
  // Smooth shading over its flat faces: softens a low-poly model's edges
  // (its shape stays the same).
  smooth?: boolean;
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

export function Prop({ height, model, position, rotationY = 0, size, smooth = false }: Props) {
  const gltf = useLoader(GLTFLoader, MODELS[model], (loader) => {
    loader.manager = manager;
  });
  // The kit's models start at a corner, not their middle: each copy is moved
  // so its base's middle sits at the origin, then scaled.
  const object = useMemo(() => {
    const copy = gltf.scene.clone(true);
    // Furniture casts shadows and catches the students' (stage-light.tsx).
    copy.traverse((object) => {
      object.castShadow = true;
      object.receiveShadow = true;
      const mesh = object as Mesh;
      if (smooth && mesh.isMesh) {
        // Shared corners get one normal, averaged over their faces.
        const geometry = mesh.geometry.clone();
        geometry.deleteAttribute("normal");
        mesh.geometry = mergeVertices(geometry);
        mesh.geometry.computeVertexNormals();
      }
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
  }, [gltf.scene, height, smooth, size?.[0], size?.[1], size?.[2]]);

  return <primitive object={object} position={position} rotation={[0, rotationY, 0]} />;
}
