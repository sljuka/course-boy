import { Canvas, useThree } from "@react-three/fiber";
import { useEffect } from "react";

import { Ticker } from "@/components/classroom/motion";
import { useClassroomPalette } from "@/components/classroom/palette";
import { Bench, Room } from "@/components/classroom/room";
import { Sparkles } from "@/components/classroom/sparkles";
import { Student, type StudentActionName, type StudentModel } from "@/components/classroom/student";

// The intro's classroom (the 3D prototype): four students on two benches,
// seen from behind, facing the stage, with sparkles drifting above it. Loaded
// on its own (classroom-background.tsx), so Three.js is only downloaded where
// a classroom is shown.

// Kenney's Mini Characters (src/assets/classroom/kenney), two to a bench.
// Now and then one nods or waves, so the class feels alive.
const STUDENTS: { model: StudentModel; x: number; phase: number; liveliness?: { every: number; name: StudentActionName } }[] = [
  { model: "male-a", phase: 0, x: -2.15, liveliness: { every: 9, name: "encourage" } },
  { model: "female-f", phase: 1.3, x: -1.15, liveliness: { every: 11, name: "wave" } },
  { model: "female-b", phase: 2.1, x: 1.15, liveliness: { every: 10, name: "encourage" } },
  { model: "male-f", phase: 3.4, x: 2.15, liveliness: { every: 13, name: "wave" } },
];

// The students' feet on the floor in front of the bench, their seat on it.
const SEATED_Y = 0.47;

function LookAt({ target }: { target: [number, number, number] }) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    camera.lookAt(...target);
    invalidate();
  }, [camera, invalidate, target]);
  return null;
}

// The intro's content is on the left (IntroPanel), so the camera stands a
// little to the left of the class: the class and the stage sit in the right
// part of the window, where nothing covers them.
const TARGET: [number, number, number] = [-3, 0.85, -3];

export default function IntroScene({ moving }: { moving: boolean }) {
  const palette = useClassroomPalette();

  return (
    <Canvas
      camera={{ fov: 46, position: [-3, 2.9, 9.2] }}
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
      {STUDENTS.map(({ liveliness, model, phase, x }) => (
        <Student
          key={model}
          liveliness={liveliness}
          model={model}
          moving={moving}
          phase={phase}
          position={[x, SEATED_Y, 0.42]}
          rotationY={Math.PI}
        />
      ))}
      <Sparkles colors={palette.sparkles} moving={moving} />
    </Canvas>
  );
}
