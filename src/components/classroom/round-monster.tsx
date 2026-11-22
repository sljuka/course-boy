import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";

import { envelope, hop, useStudentAction, type Liveliness, type StudentAction } from "@/components/classroom/student-actions";

// The course monster, round like its avatar (src/assets/course-monster.png):
// a squashed green ball with darker spots, one big eye that blinks now and
// then, a wide smile with two fangs, two antennae with knobs, stubby arms and
// little feet. Built from simple shapes, and does what the other students do
// (student-actions.ts): breathes, cheers with a hop and its arms up, nods to
// encourage, waves.
//
// Faces +z; its origin is on the seat, where it sits.

const COLORS = {
  body: "#79c46f",
  eye: "#ffffff",
  mouth: "#2b1414",
  pupil: "#1b1b1f",
  spot: "#5fae56",
  tooth: "#ffffff",
} as const;

// The ball's radius and how much it's squashed, in the scene's units.
const RADIUS = 0.42;
const SQUASH = 0.9;
const CENTER_Y = RADIUS * SQUASH - 0.03;

// Darker spots on the ball, as [around (radians, 0 the front), up (−1 to 1), size].
const SPOTS: [number, number, number][] = [
  [0.9, 0.55, 0.05],
  [-0.8, 0.45, 0.045],
  [1.7, 0.1, 0.06],
  [-1.6, -0.15, 0.05],
  [2.6, 0.5, 0.055],
  [-2.5, 0.3, 0.05],
  [3.1, -0.2, 0.06],
  [1.2, -0.45, 0.04],
];

type Props = {
  action?: StudentAction;
  liveliness?: Liveliness;
  moving: boolean;
  phase?: number;
  position?: [number, number, number];
  rotationY?: number;
};

export function RoundMonster({ action, liveliness, moving, phase = 0, position, rotationY = 0 }: Props) {
  const step = useStudentAction({ action, liveliness, moving, phase });
  const figure = useRef<Group>(null);
  const ball = useRef<Group>(null);
  const eye = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);

  const spots = useMemo(
    () =>
      SPOTS.map(([around, up, size]) => {
        const flat = Math.sqrt(1 - up * up);
        const position: [number, number, number] = [
          Math.sin(around) * flat * RADIUS * 0.97,
          up * RADIUS * 0.97,
          Math.cos(around) * flat * RADIUS * 0.97,
        ];
        return { position, size };
      }),
    [],
  );

  useFrame(({ clock }) => {
    if (!figure.current || !ball.current || !eye.current || !leftArm.current || !rightArm.current) return;
    const t = moving ? clock.elapsedTime : 0;
    const { name, progress } = step(t);
    const amount = name ? envelope(progress) : 0;

    // Breathing, and a blink every few seconds.
    const breath = Math.sin(t * 2 + phase) * 0.03;
    ball.current.scale.set(1 - breath / 2, SQUASH * (1 + breath), 1 - breath / 2);
    const blinking = moving && (t + phase * 1.7) % 4.3 < 0.12;
    eye.current.scale.y = blinking ? 0.12 : 1;

    // Arms resting at its sides, a little forward.
    let left = 0.5;
    let right = -0.5;
    let tilt = 0;
    let lift = 0;
    if (name === "cheer") {
      left = 0.5 + amount * 2.2;
      right = -0.5 - amount * 2.2;
      lift = hop(progress, moving);
    } else if (name === "wave") {
      right = -0.5 - amount * (2.2 + 0.35 * Math.sin(t * 12));
    } else if (name === "encourage") {
      tilt = amount * 0.25 * Math.sin(progress * Math.PI * 4);
    }
    leftArm.current.rotation.z = left;
    rightArm.current.rotation.z = right;
    figure.current.position.y = lift;
    figure.current.rotation.x = tilt;
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <group ref={figure}>
        <group position={[0, CENTER_Y, 0]}>
          {/* The ball, its spots squashed along with it. */}
          <group ref={ball}>
            <mesh castShadow>
              <sphereGeometry args={[RADIUS, 32, 24]} />
              <meshStandardMaterial color={COLORS.body} roughness={0.75} />
            </mesh>
            {spots.map(({ position: at, size }, index) => (
              <mesh key={index} position={at}>
                <sphereGeometry args={[size, 12, 8]} />
                <meshStandardMaterial color={COLORS.spot} roughness={0.8} />
              </mesh>
            ))}
          </group>

          {/* One big eye. */}
          <group position={[0, 0.07, RADIUS * 0.8]} ref={eye}>
            <mesh>
              <sphereGeometry args={[0.13, 24, 18]} />
              <meshStandardMaterial color={COLORS.eye} roughness={0.3} />
            </mesh>
            <mesh position={[0.01, -0.01, 0.1]}>
              <sphereGeometry args={[0.06, 16, 12]} />
              <meshStandardMaterial color={COLORS.pupil} roughness={0.2} />
            </mesh>
            <mesh position={[0.035, 0.025, 0.15]}>
              <sphereGeometry args={[0.018, 8, 6]} />
              <meshStandardMaterial color={COLORS.eye} emissive={COLORS.eye} emissiveIntensity={0.4} />
            </mesh>
          </group>

          {/* A wide smile, and two fangs hanging from its top edge. */}
          <mesh position={[0, -0.14, RADIUS * 0.86]} scale={[1.7, 0.75, 0.45]}>
            <sphereGeometry args={[0.07, 18, 12]} />
            <meshStandardMaterial color={COLORS.mouth} roughness={0.6} />
          </mesh>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, -0.115, RADIUS * 0.93]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.018, 0.045, 8]} />
              <meshStandardMaterial color={COLORS.tooth} roughness={0.4} />
            </mesh>
          ))}

          {/* Two antennae leaning out, each with a knob. */}
          {[1, -1].map((side) => (
            <group key={side} position={[side * 0.1, RADIUS * SQUASH * 0.92, 0]} rotation={[0, 0, side * -0.4]}>
              <mesh castShadow position={[0, 0.12, 0]}>
                <cylinderGeometry args={[0.014, 0.018, 0.24, 8]} />
                <meshStandardMaterial color={COLORS.body} roughness={0.75} />
              </mesh>
              <mesh castShadow position={[0, 0.26, 0]}>
                <sphereGeometry args={[0.05, 14, 10]} />
                <meshStandardMaterial color={COLORS.body} roughness={0.75} />
              </mesh>
            </group>
          ))}

          {/* Stubby arms on shoulder pivots. */}
          <Arm side={1} pivot={leftArm} />
          <Arm side={-1} pivot={rightArm} />
        </group>

        {/* Little feet poking out over the seat's front edge. */}
        {[1, -1].map((side) => (
          <mesh castShadow key={side} position={[side * 0.13, -0.02, RADIUS * 0.75]} scale={[1, 0.7, 1.3]}>
            <sphereGeometry args={[0.07, 14, 10]} />
            <meshStandardMaterial color={COLORS.body} roughness={0.75} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Arm({ pivot, side }: { pivot: React.Ref<Group>; side: 1 | -1 }) {
  return (
    <group position={[side * RADIUS * 0.92, -0.02, 0.04]} ref={pivot}>
      <mesh castShadow position={[side * 0.05, -0.09, 0]}>
        <capsuleGeometry args={[0.055, 0.12, 6, 10]} />
        <meshStandardMaterial color={COLORS.body} roughness={0.75} />
      </mesh>
    </group>
  );
}
