import { Canvas, useThree } from "@react-three/fiber";
import { useEffect } from "react";

import { Character, type CharacterLook } from "@/components/classroom/character";
import { Ticker } from "@/components/classroom/motion";
import { useClassroomPalette } from "@/components/classroom/palette";
import { Bench, Room } from "@/components/classroom/room";
import { Sparkles } from "@/components/classroom/sparkles";

// The intro's classroom (the 3D prototype): four students on two benches,
// seen from behind, facing the stage, with sparkles drifting above it. Loaded
// on its own (classroom-background.tsx), so Three.js is only downloaded where
// a classroom is shown.

const STUDENTS: { look: CharacterLook; x: number; phase: number; waveEvery?: number }[] = [
  { look: "astronaut", phase: 0, x: -2.15 },
  { look: "captain", phase: 1.3, waveEvery: 11, x: -1.15 },
  { look: "buns", phase: 2.1, x: 1.15 },
  { look: "spiky", phase: 3.4, waveEvery: 13, x: 2.15 },
];

function LookAt({ target }: { target: [number, number, number] }) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    camera.lookAt(...target);
    invalidate();
  }, [camera, invalidate, target]);
  return null;
}

// Looking a little up and over the students, so they sit along the bottom
// edge and the card (in the middle of the window) covers the stage, not them.
const TARGET: [number, number, number] = [0, 2.85, -3];

export default function IntroScene({ moving }: { moving: boolean }) {
  const palette = useClassroomPalette();

  return (
    <Canvas
      camera={{ fov: 50, position: [0, 1.45, 4.6] }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ antialias: true, powerPreference: "low-power" }}
    >
      <color args={[palette.background]} attach="background" />
      <fog args={[palette.background, 9, 22]} attach="fog" />
      <LookAt target={TARGET} />
      <Ticker running={moving} />

      <ambientLight intensity={palette.ambient * 0.6} />
      <hemisphereLight args={["#ffffff", palette.floor, 0.6]} />
      <directionalLight intensity={1.4} position={[4, 7, 5]} />
      <pointLight color={palette.stageEdge} distance={8} intensity={6} position={[0, 1.4, -2]} />

      <Room palette={palette} />
      <Bench palette={palette} position={[-1.65, 0, 0.4]} />
      <Bench palette={palette} position={[1.65, 0, 0.4]} />
      {STUDENTS.map(({ look, phase, waveEvery, x }) => (
        <Character
          key={look}
          look={look}
          moving={moving}
          phase={phase}
          position={[x, 0.5, 0.42]}
          rotationY={Math.PI}
          waveEvery={waveEvery}
        />
      ))}
      <Sparkles colors={palette.sparkles} moving={moving} />
    </Canvas>
  );
}
