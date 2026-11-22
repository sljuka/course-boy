import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { type PerspectiveCamera, Spherical, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { Ticker } from "@/components/classroom/motion";
import { useClassroomPalette } from "@/components/classroom/palette";
import { NeonSign } from "@/components/classroom/neon-sign";
import { Bench, Couch, Room, SEAT_HEIGHT } from "@/components/classroom/room";
import { Sparkles } from "@/components/classroom/sparkles";
import { Student, type StudentActionName, type StudentOutfit } from "@/components/classroom/student";

// The intro's classroom (the 3D prototype): four students on two benches,
// seen from behind, facing the stage, with sparkles drifting above it. Loaded
// on its own (classroom-background.tsx), so Three.js is only downloaded where
// a classroom is shown.

// Kenney's Animated Characters (src/assets/classroom/kenney-animated), two to
// a bench: two skaters, a cyborg and a zombie. Now and then one waves, nods or
// cheers, so the class feels alive.
const STUDENTS: { outfit: StudentOutfit; x: number; phase: number; liveliness?: { every: number; name: StudentActionName } }[] = [
  { outfit: "skater-boy", phase: 0, x: -2.15, liveliness: { every: 9, name: "encourage" } },
  { outfit: "cyborg", phase: 1.3, x: -1.15, liveliness: { every: 11, name: "wave" } },
  { outfit: "zombie", phase: 2.1, x: 1.15, liveliness: { every: 12, name: "cheer" } },
  { outfit: "skater-girl", phase: 3.4, x: 2.15, liveliness: { every: 13, name: "wave" } },
];



// The camera looks at the middle of the class; the picture is shifted
// sideways with the lens (filmOffset, in mm of the 35 mm film) rather than by
// moving the camera, so the class sits in the right part of the window, clear
// of the intro's content on the left, and dragging turns around the class.
const TARGET: [number, number, number] = [0, 0.85, -1.5];
const CAMERA: [number, number, number] = [0, 2.9, 9.2];
const FILM_OFFSET = -10;
// How far a drag may turn the view, each way: sideways and up or down.
const TURN_SIDEWAYS = 0.5;
const TURN_UP_DOWN = 0.18;

// Dragging on the scene turns the camera around the class (Three's
// OrbitControls), within limits, easing out after the drag; no zoom (the wheel
// still scrolls the intro) and no panning. A drag is the person moving it, so
// it works under Reduce motion too, without the easing.
function DragToTurn({ moving }: { moving: boolean }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const controls = useRef<OrbitControls | null>(null);

  useEffect(() => {
    camera.filmOffset = FILM_OFFSET;
    camera.updateProjectionMatrix();
    const orbit = new OrbitControls(camera, element);
    orbit.target.set(...TARGET);
    orbit.enableZoom = false;
    orbit.enablePan = false;
    orbit.rotateSpeed = 0.5;
    const start = new Spherical().setFromVector3(new Vector3().subVectors(camera.position, orbit.target));
    orbit.minAzimuthAngle = start.theta - TURN_SIDEWAYS;
    orbit.maxAzimuthAngle = start.theta + TURN_SIDEWAYS;
    orbit.minPolarAngle = start.phi - TURN_UP_DOWN;
    orbit.maxPolarAngle = start.phi + TURN_UP_DOWN;
    const onChange = () => invalidate();
    orbit.addEventListener("change", onChange);
    orbit.update();
    controls.current = orbit;
    invalidate();
    return () => {
      orbit.removeEventListener("change", onChange);
      orbit.dispose();
      controls.current = null;
    };
  }, [camera, element, invalidate]);

  useEffect(() => {
    if (!controls.current) return;
    controls.current.enableDamping = moving;
    // Per frame, and the scene draws about 30 a second (motion.tsx).
    controls.current.dampingFactor = 0.18;
  }, [moving]);

  // Easing out after a drag needs frames of its own.
  useFrame(() => {
    if (controls.current?.update()) invalidate();
  });

  return null;
}

export default function IntroScene({ moving }: { moving: boolean }) {
  const palette = useClassroomPalette();

  return (
    <Canvas
      camera={{ fov: 46, position: CAMERA }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ antialias: true, powerPreference: "low-power" }}
      // Soft shadows, cast only by the neon sign's spotlight (neon-sign.tsx).
      shadows="soft"
    >
      <color args={[palette.background]} attach="background" />
      <fog args={[palette.background, 9, 22]} attach="fog" />
      <DragToTurn moving={moving} />
      <Ticker running={moving} />

      <ambientLight intensity={palette.ambient * 0.6} />
      <hemisphereLight args={["#ffffff", palette.floor, 0.6]} />
      <directionalLight intensity={1.4} position={[4, 7, 5]} />
      <pointLight color={palette.stageEdge} distance={8} intensity={6} position={[0, 1.4, -2]} />

      <Room palette={palette} />
      <NeonSign moving={moving} palette={palette} position={[0, 3.1, -5.1]} />
      <Bench position={[-1.65, 0, 0.4]} />
      {/* The right pair sits on a couch: its middle a little further back,
          so its seat lines up with the bench's. */}
      <Couch position={[1.65, 0, 0.45]} />
      {STUDENTS.map(({ liveliness, outfit, phase, x }) => (
        <Student
          key={outfit}
          liveliness={liveliness}
          moving={moving}
          outfit={outfit}
          phase={phase}
          // Towards the bench's front edge (the stage side), as people sit.
          position={[x, SEAT_HEIGHT, 0.27]}
          rotationY={Math.PI}
        />
      ))}
      <Sparkles colors={palette.sparkles} moving={moving} />
    </Canvas>
  );
}
