import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { type PerspectiveCamera, Spherical, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import type { Expression } from "@/components/classroom/face";
import { Ticker } from "@/components/classroom/motion";
import { useClassroomPalette } from "@/components/classroom/palette";
import { NeonSign } from "@/components/classroom/neon-sign";
import { BENCH_HEIGHT, Bench, Couch, Room, SEAT_HEIGHT, STAGE_TOP } from "@/components/classroom/room";
import { StageLight } from "@/components/classroom/stage-light";
import {
  ORIGINALS,
  Student,
  type Glance,
  type Routine,
  type StudentActionName,
  type StudentClip,
  type StudentOutfit,
} from "@/components/classroom/student";

// The intro's classroom (the 3D prototype): dancers on the stage and
// students in a lounge's seats, seen from behind, facing them. Loaded
// on its own (classroom-background.tsx), so Three.js is only downloaded where
// a classroom is shown.

type Seated = {
  glance?: Glance;
  liveliness?: { every: number; name: StudentActionName };
  loop?: StudentClip;
  routines?: Routine[];
  outfit: StudentOutfit;
  phase: number;
  x: number;
};


// Matko's personas (student.tsx): the course boy, bot and monster and a
// classmate watch from their seats. Now and then one waves, nods or cheers, so
// the class feels alive.
//
// Laid out like a lounge, not a classroom: each seat is turned a little
// towards the stage's middle and set at its own depth. A seat's students are
// placed in the seat's own frame and turn with it.
const SEATS: { kind: "bench" | "couch"; position: [number, number, number]; turn: number; students: Seated[] }[] = [
  {
    kind: "bench",
    position: [-1.75, 0, 0.75],
    students: [
      // Next to the bot, who chats with her; now and then points ahead.
      {
        outfit: "classmate",
        phase: 0.7,
        routines: [{ clip: "point", every: 45, first: 12 }],
        x: -0.5,
      },
      // Sits cross-legged, turned to her, breathing (`sit-crossed`, which
      // seats it), and now and then chats with her (`talk`).
      {
        loop: "sit-crossed",
        outfit: "course-bot",
        phase: 1.3,
        routines: [{ clip: "talk", every: 30, first: 3 }],
        x: 0.5,
      },
    ],
    turn: -0.4,
  },
  {
    kind: "couch",
    position: [1.8, 0, 0.1],
    students: [
      { liveliness: { every: 12, name: "cheer" }, outfit: "course-monster", phase: 2.1, x: -0.45 },
      {
        // Every minute and a half, in turn: stands up and claps, then
        // (seated) disapproves (clips.glb).
        outfit: "course-boy",
        phase: 0,
        routines: [
          { clip: "clap", every: 180, first: 8, standing: true },
          { clip: "disapprove", every: 180, first: 98 },
        ],
        x: 0.45,
      },
    ],
    turn: 0.4,
  },
];

// The dancers on the stage talk and now and then dance, together: one
// of these at random (with its length, s), each time after 5 s of talk.
const PRESENTER_DANCES: { clip: StudentClip; seconds: number }[] = [
  { clip: "hip-hop-dance-1", seconds: 17 },
  { clip: "hip-hop-dance-2", seconds: 5.2 },
  { clip: "hip-hop-dance-3", seconds: 6.4 },
  { clip: "breakdance-freeze", seconds: 5 },
  { clip: "breakdance-footwork", seconds: 3.2 },
  { clip: "salsa-dance", seconds: 4.5 },
  { clip: "jazz-dance-1", seconds: 5.5 },
  { clip: "jazz-dance-2", seconds: 2.3 },
];
const TALK_BETWEEN: [number, number] = [5, 5];
// How long before a dance's end she starts easing out of it (HOLD_OUT in
// student.tsx), so it fades as it finishes.
const EASE_OUT = 1.2;

// The dance the dancers hold now, if any: picked at random after a random
// stretch of talk, held for its length. None while the scene is still.
function useStageDance(moving: boolean): StudentClip | undefined {
  const [dance, setDance] = useState<StudentClip | undefined>();
  useEffect(() => {
    if (!moving) {
      setDance(undefined);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const talk = () => {
      setDance(undefined);
      const [shortest, longest] = TALK_BETWEEN;
      timer = setTimeout(dance, (shortest + Math.random() * (longest - shortest)) * 1000);
    };
    const dance = () => {
      const pick = PRESENTER_DANCES[Math.floor(Math.random() * PRESENTER_DANCES.length)];
      setDance(pick.clip);
      timer = setTimeout(talk, Math.max(pick.seconds - EASE_OUT, 1) * 1000);
    };
    talk();
    return () => clearTimeout(timer);
  }, [moving]);
  return dance;
}

// Between dances, the dancers with a face (face.ts) go through its
// expressions, each for EXPRESSION_SECONDS, carrying on where they left off;
// dancing, they grin.
const STAGE_EXPRESSIONS: Expression[] = ["talk", "smile", "oh", "talk", "frown", "grin"];
const EXPRESSION_SECONDS = 1.8;

function useStageExpression(moving: boolean, dancing: boolean): Expression | undefined {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!moving || dancing) return;
    const timer = setInterval(() => setIndex((now) => (now + 1) % STAGE_EXPRESSIONS.length), EXPRESSION_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [dancing, moving]);
  return moving && !dancing ? STAGE_EXPRESSIONS[index] : undefined;
}

// How far apart the dancers stand on the stage, side by side.
const DANCER_SPACING = 1.1;

// How far towards a seat's front edge (the stage side) its students sit, in
// its own frame, as people do.
const FRONT: Record<"bench" | "couch", number> = { bench: -0.03, couch: -0.18 };



// The camera looks at the middle of the class; the picture is shifted
// sideways with the lens (filmOffset, in mm of the 35 mm film) rather than by
// moving the camera, so the class sits in the right part of the window, clear
// of the intro's content on the left, and dragging turns around the class.
const TARGET: [number, number, number] = [0, 0.85, -1.5];
const CAMERA: [number, number, number] = [0, 2.9, 9.2];
const FILM_OFFSET = -10;
// How far a drag may turn the view, each way: sideways (about 150°, round to
// the audience's faces) and up or down.
const TURN_SIDEWAYS = 2.6;
const TURN_UP_DOWN = 0.18;
// Turned further than NEAR_FROM, the camera eases in towards the audience
// until FULLY_NEAR: it turns around them (AUDIENCE) at NEAR_DISTANCE, standing
// on the stage beside the dancers, instead of around the whole class from
// afar, which would take it through the back wall. The lens shift (which keeps
// the class clear of the intro's text) fades out on the way.
const AUDIENCE = new Vector3(0, 0.85, 0.4);
const NEAR_DISTANCE = 5.6;
// Near, the camera turns around a point this much higher than the audience
// and looks down at them: over the dancers' heads, not beside them.
const NEAR_RAISE = 1.6;
// The share of the lens shift kept near, so the audience stays right of the
// intro's text.
const NEAR_FILM = 0.95;
const NEAR_FROM = 0.5;
const FULLY_NEAR = 2.2;

// Zooming (the wheel or a trackpad pinch over the scene): from the full view
// (0) to close on the stage (1), where the camera is ZOOM_CLOSEST of its
// distance away and looks at STAGE_VIEW. ZOOM_STEP is how far one wheel notch
// (100 px of scrolling) goes.
const STAGE_VIEW = new Vector3(-0.1, 1.45, -3.0);
const ZOOM_CLOSEST = 0.38;
const ZOOM_STEP = 0.12;

const smoothstep = (x: number) => {
  const clamped = Math.min(Math.max(x, 0), 1);
  return clamped * clamped * (3 - 2 * clamped);
};

// Dragging on the scene turns the camera around the class (Three's
// OrbitControls), within limits, easing out after the drag; the wheel or a
// pinch over the scene zooms towards the stage (ours, not OrbitControls'); no
// panning. A drag is the person moving it, so
// it works under Reduce motion too, without the easing.
function DragToTurn({ moving }: { moving: boolean }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const element = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const controls = useRef<OrbitControls | null>(null);
  // Where the view starts: its turn, its centre and distance.
  const start = useRef({ distance: 0, theta: 0 });
  const center = useRef(new Vector3());
  const look = useRef(new Vector3());
  const offset = useRef(new Spherical());
  // How far zoomed in (0–1): where the wheel asks for, and where the view is
  // on its way there (eased, unless Reduce motion).
  const zoomGoal = useRef(0);
  const zoom = useRef(0);

  useEffect(() => {
    camera.filmOffset = FILM_OFFSET;
    camera.updateProjectionMatrix();
    const orbit = new OrbitControls(camera, element);
    orbit.target.set(...TARGET);
    orbit.enableZoom = false;
    orbit.enablePan = false;
    orbit.rotateSpeed = 0.5;
    const initial = new Spherical().setFromVector3(new Vector3().subVectors(camera.position, orbit.target));
    start.current = { distance: initial.radius, theta: initial.theta };
    orbit.minAzimuthAngle = initial.theta - TURN_SIDEWAYS;
    orbit.maxAzimuthAngle = initial.theta + TURN_SIDEWAYS;
    orbit.minPolarAngle = initial.phi - TURN_UP_DOWN;
    orbit.maxPolarAngle = initial.phi + TURN_UP_DOWN;
    const onChange = () => invalidate();
    orbit.addEventListener("change", onChange);
    // The wheel over the scene zooms instead of scrolling the page; a pinch
    // arrives as a wheel event with ctrlKey, and zooms faster.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const step = (-event.deltaY / 100) * ZOOM_STEP * (event.ctrlKey ? 3 : 1);
      zoomGoal.current = Math.min(1, Math.max(0, zoomGoal.current + step));
      invalidate();
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    orbit.update();
    controls.current = orbit;
    invalidate();
    return () => {
      orbit.removeEventListener("change", onChange);
      element.removeEventListener("wheel", onWheel);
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

  // Easing out after a drag needs frames of its own. After each update, the
  // camera is placed again at the same turn and height, around the centre and
  // at the distance that turn calls for (see AUDIENCE).
  useFrame(() => {
    const orbit = controls.current;
    if (!orbit) return;
    let changed = orbit.update();
    const gap = zoomGoal.current - zoom.current;
    if (Math.abs(gap) > 0.001) {
      zoom.current = moving ? zoom.current + gap * 0.2 : zoomGoal.current;
      changed = true;
    } else zoom.current = zoomGoal.current;
    const zoomed = smoothstep(zoom.current);
    const turned = Math.abs(orbit.getAzimuthalAngle() - start.current.theta);
    const near = smoothstep((turned - NEAR_FROM) / (FULLY_NEAR - NEAR_FROM));
    look.current.set(...TARGET).lerp(AUDIENCE, near).lerp(STAGE_VIEW, zoomed);
    center.current.copy(look.current).setY(look.current.y + NEAR_RAISE * near);
    offset.current.set(
      (start.current.distance + (NEAR_DISTANCE - start.current.distance) * near) * (1 - (1 - ZOOM_CLOSEST) * zoomed),
      orbit.getPolarAngle(),
      orbit.getAzimuthalAngle(),
    );
    orbit.target.copy(center.current);
    camera.position.setFromSpherical(offset.current).add(center.current);
    camera.lookAt(look.current);
    // Zoomed in, the lens shift mostly stays: the stage keeps clear of the
    // intro's text.
    const film = FILM_OFFSET * (1 - (1 - NEAR_FILM) * near) * (1 - 0.15 * zoomed);
    if (camera.filmOffset !== film) {
      camera.filmOffset = film;
      camera.updateProjectionMatrix();
    }
    if (changed) invalidate();
  });

  return null;
}

export default function IntroScene({ moving }: { moving: boolean }) {
  const palette = useClassroomPalette();
  const dance = useStageDance(moving);
  const expression = useStageExpression(moving, dance !== undefined);

  return (
    <Canvas
      camera={{ fov: 46, position: CAMERA }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ antialias: true, powerPreference: "low-power" }}
      // Soft shadows, cast only by the stage light (stage-light.tsx).
      shadows="soft"
    >
      <color args={[palette.background]} attach="background" />
      <fog args={[palette.background, 9, 22]} attach="fog" />
      <DragToTurn moving={moving} />
      <Ticker running={moving} />

      <ambientLight intensity={palette.ambient * 0.6} />
      <hemisphereLight args={["#ffffff", palette.floor, 0.6]} />
      <directionalLight intensity={0.6} position={[4, 7, 5]} />
      <pointLight color={palette.stageEdge} distance={8} intensity={6} position={[0, 1.4, -2]} />

      <Room palette={palette} />
      {/* Smaller, to the side (its glow lights scale with it). */}
      <group position={[2.4, 2.75, -5.1]} scale={0.55}>
        <NeonSign moving={moving} palette={palette} position={[0, 0, 0]} />
      </group>
      <StageLight />
      {SEATS.map(({ kind, position, students, turn }) => (
        <group key={kind} position={position} rotation={[0, turn, 0]}>
          {kind === "bench" ? <Bench position={[0, 0, 0]} /> : <Couch position={[0, 0, 0]} />}
          {students.map(({ glance, liveliness, loop, outfit, phase, routines, x }) => (
            <Student
              glance={glance}
              key={outfit}
              liveliness={liveliness}
              loop={loop}
              routines={routines}
              moving={moving}
              outfit={outfit}
              phase={phase}
              position={[x, kind === "bench" ? BENCH_HEIGHT : SEAT_HEIGHT, FRONT[kind]]}
              rotationY={Math.PI}
              stretched={kind === "bench"}
            />
          ))}
        </group>
      ))}
      {/* The dancers, in the middle of the stage and spaced out, facing the
          audience: models for comparison, present only when their files are
          (local only): Mixamo's own and generated trials. */}
      {ORIGINALS.map((outfit, index) => (
        <Student
          expression={expression}
          hold={dance}
          key={outfit}
          loop="stand-talk-mixamo"
          moving={moving}
          outfit={outfit}
          phase={index * 0.9}
          position={[(index - (ORIGINALS.length - 1) / 2) * DANCER_SPACING, STAGE_TOP, -3.0]}
          rotationY={0}
          standing
        />
      ))}
    </Canvas>
  );
}
