import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import type { SpotLight } from "three";

import { DETAIL_COLORS } from "@/components/classroom/palette";

// A warm spotlight high in front of the stage, from the left, aimed at the
// stage (the 3D prototype): the scene's only shadows. The presenter's and the
// board's fall across the stage towards the back wall, the audience's towards
// the stage. One shadow map, drawn only on the frames the scene draws anyway.

const POSITION: [number, number, number] = [-4.5, 5.5, 3.5];
const TARGET: [number, number, number] = [0, 0.9, -2.8];

export function StageLight() {
  const spot = useRef<SpotLight>(null);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);

  // A spotlight aims at its target, which must be in the scene.
  useEffect(() => {
    const target = spot.current?.target;
    if (!target) return;
    target.position.set(...TARGET);
    scene.add(target);
    invalidate();
    return () => {
      scene.remove(target);
    };
  }, [invalidate, scene]);

  return (
    <spotLight
      angle={0.55}
      castShadow
      color={DETAIL_COLORS.stageLight}
      decay={1}
      distance={22}
      intensity={45}
      penumbra={0.6}
      position={POSITION}
      ref={spot}
      shadow-bias={-0.0004}
      shadow-camera-far={22}
      shadow-camera-near={1}
      shadow-mapSize={[1024, 1024]}
      shadow-normalBias={0.02}
      shadow-radius={4}
    />
  );
}
