import { Canvas } from "@react-three/fiber";

import { Student, type StudentAction, type StudentClip } from "@/components/classroom/student";
import { Ticker } from "@/components/classroom/motion";
import { useClassroomPalette } from "@/components/classroom/palette";

// One student standing, facing the reader, beside a practice test's
// exercise (the 3D prototype): dances once at a right answer and goes back to
// her idle (`hold`, `holdOnce`), encourages at a wrong one. A transparent
// canvas, so it sits on the page's own background.

export default function ReactionScene({ action, hold, moving }: { action?: StudentAction; hold?: StudentClip; moving: boolean }) {
  const palette = useClassroomPalette();

  return (
    <Canvas
      // Framed for a standing student, with room above for a cheer's arms.
      camera={{ fov: 30, position: [0, 1, 4.1] }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true, powerPreference: "low-power" }}
      onCreated={({ camera }) => camera.lookAt(0, 0.8, 0)}
    >
      <Ticker running={moving} />
      <ambientLight intensity={palette.ambient * 0.8} />
      <hemisphereLight args={["#ffffff", palette.floor, 0.6]} />
      <directionalLight intensity={1.3} position={[2, 4, 4]} />
      <Student action={action} hold={hold} holdOnce moving={moving} outfit="course-girl" position={[0, 0, 0]} standing />
    </Canvas>
  );
}
