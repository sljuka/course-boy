import { Canvas } from "@react-three/fiber";

import { Character, type CharacterAction } from "@/components/classroom/character";
import { Ticker } from "@/components/classroom/motion";
import { useClassroomPalette } from "@/components/classroom/palette";
import { Bench } from "@/components/classroom/room";

// One student on a bench, facing the reader, beside a practice test's
// exercise (the 3D prototype): cheers at a right answer, encourages at a wrong
// one. A transparent canvas, so it sits on the page's own background.

export default function ReactionScene({ action, moving }: { action?: CharacterAction; moving: boolean }) {
  const palette = useClassroomPalette();

  return (
    <Canvas
      camera={{ fov: 30, position: [0, 1.15, 3.4] }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
      onCreated={({ camera }) => camera.lookAt(0, 0.8, 0)}
    >
      <Ticker running={moving} />
      <ambientLight intensity={palette.ambient * 0.8} />
      <hemisphereLight args={["#ffffff", palette.floor, 0.6]} />
      <directionalLight intensity={1.3} position={[2, 4, 4]} />
      <Bench palette={palette} position={[0, 0, 0]} width={1.1} />
      <Character action={action} look="buns" moving={moving} phase={0.7} position={[0, 0.5, 0.02]} />
    </Canvas>
  );
}
