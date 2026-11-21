import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group, Mesh } from "three";

import { DETAIL_COLORS } from "@/components/classroom/palette";

// A chibi student made of simple shapes (the 3D prototype): a big head, a
// small body, arms on shoulder pivots and legs, in a few looks. Its poses are
// computed each frame from the clock, not keyframed: sitting (breathing and
// looking around), waving, cheering (hops with arms up) and encouraging
// (nodding and clapping). Real models replace these later, through packs.
//
// The figure faces +z; its origin is at the hips, on the seat.

export type CharacterLook = "astronaut" | "ponytail" | "buns" | "spiky";
export type CharacterActionName = "wave" | "cheer" | "encourage";
// `key` changes to play the action again (e.g. every answer).
export type CharacterAction = { key: number; name: CharacterActionName };

const ACTION_SECONDS: Record<CharacterActionName, number> = { cheer: 1.4, encourage: 1.6, wave: 1.6 };

const SKIN: Record<CharacterLook, string> = { astronaut: "#f3f1ee", buns: "#8a5a3c", ponytail: "#f4d2b8", spiky: "#f1c9a5" };
// The ponytail girl wears a hoodie, as Matko's "Course girl" avatar does.
const SHIRT: Record<CharacterLook, string> = { astronaut: "#f3f1ee", buns: "#3f9a4f", ponytail: "#8b7fd6", spiky: "#3b3f46" };
const PANTS: Record<CharacterLook, string> = { astronaut: "#e6e3de", buns: "#2b2b2b", ponytail: "#34405e", spiky: "#3a63b8" };

type Props = {
  action?: CharacterAction;
  look: CharacterLook;
  // Whether time passes: false shows one still pose (Reduce motion).
  moving: boolean;
  // Offsets this one's idle movement from the others'.
  phase?: number;
  position?: [number, number, number];
  rotationY?: number;
  standing?: boolean;
  // Waves on its own every so many seconds (the intro); none if unset.
  waveEvery?: number;
};

const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(Math.max(p, 0), 1));

export function Character({ action, look, moving, phase = 0, position, rotationY = 0, standing = false, waveEvery }: Props) {
  const root = useRef<Group>(null);
  const torso = useRef<Mesh>(null);
  const head = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  // When the current action started, on the scene's clock; -1: at the next frame.
  const actionStart = useRef<number | null>(null);

  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    actionStart.current = action ? -1 : null;
    // A still scene draws only when asked: show the new pose.
    invalidate();
  }, [action, invalidate]);

  // The height it was placed at (on the seat), which the hops and the
  // standing pose add to; never replaced, or the figure would sink to the floor.
  const baseY = (position?.[1] ?? 0) + (standing ? 0.42 : 0);

  useFrame(({ clock }) => {
    if (!root.current || !torso.current || !head.current || !leftArm.current || !rightArm.current) return;
    const t = moving ? clock.elapsedTime : 0;
    if (actionStart.current === -1) actionStart.current = t;

    // Which action plays now, and how far into it (0–1). Still: its peak.
    let name: CharacterActionName | null = null;
    let progress = 0;
    if (action && actionStart.current !== null) {
      progress = moving ? (t - actionStart.current) / ACTION_SECONDS[action.name] : 0.3;
      if (progress <= 1) name = action.name;
    }
    if (!name && waveEvery && moving) {
      const cycle = (t + phase * 7) % waveEvery;
      if (cycle < ACTION_SECONDS.wave) {
        name = "wave";
        progress = cycle / ACTION_SECONDS.wave;
      }
    }

    // Idle: breathing, and looking around a little.
    torso.current.scale.y = 1 + 0.025 * Math.sin(t * 2 + phase);
    head.current.rotation.set(0.05 * Math.sin(t * 0.7 + phase), 0.3 * Math.sin(t * 0.45 + phase * 2), 0);
    root.current.position.y = baseY;
    // Arms resting forward on the lap (sitting) or down at the sides.
    let leftX = standing ? 0 : -0.6;
    let rightX = leftX;
    let leftZ = 0.12;
    let rightZ = -0.12;

    if (name === "wave") {
      const up = ease(Math.min(progress * 4, 1)) * ease(Math.min((1 - progress) * 4, 1));
      rightZ = -0.12 - up * 2.5 + up * 0.35 * Math.sin(t * 12);
      rightX = rightX * (1 - up);
    } else if (name === "cheer") {
      const up = ease(Math.min(progress * 5, 1)) * ease(Math.min((1 - progress) * 4, 1));
      leftZ = 0.12 + up * 2.6;
      rightZ = -0.12 - up * 2.6;
      leftX = rightX = leftX * (1 - up);
      root.current.position.y = baseY + (moving ? 0.22 * Math.abs(Math.sin(progress * Math.PI * 2)) : 0.1);
    } else if (name === "encourage") {
      const amount = ease(Math.min(progress * 4, 1)) * ease(Math.min((1 - progress) * 3, 1));
      head.current.rotation.x = amount * 0.3 * Math.sin(progress * Math.PI * 4);
      leftX = rightX = -1.2 * amount + leftX * (1 - amount);
      const clap = moving ? 0.25 * Math.max(0, Math.sin(progress * Math.PI * 6)) : 0.2;
      leftZ = 0.12 - amount * (0.55 - clap);
      rightZ = -0.12 + amount * (0.55 - clap);
    }

    leftArm.current.rotation.set(leftX, 0, leftZ);
    rightArm.current.rotation.set(rightX, 0, rightZ);
  });

  return (
    <group position={position} ref={root} rotation={[0, rotationY, 0]}>
      {/* Body */}
      <mesh position={[0, 0.25, 0]} ref={torso}>
        <capsuleGeometry args={[0.2, 0.18, 8, 16]} />
        <meshStandardMaterial color={SHIRT[look]} roughness={0.8} />
      </mesh>
      <Legs color={PANTS[look]} standing={standing} />
      <Arm color={SHIRT[look]} pivotRef={leftArm} side={1} skin={SKIN[look]} />
      <Arm color={SHIRT[look]} pivotRef={rightArm} side={-1} skin={SKIN[look]} />
      {/* Head */}
      <group position={[0, 0.72, 0]} ref={head}>
        <mesh>
          <sphereGeometry args={[0.3, 28, 20]} />
          <meshStandardMaterial color={SKIN[look]} roughness={0.7} />
        </mesh>
        <Face look={look} />
        <Accessories look={look} />
      </group>
      <Backpack look={look} />
      {look === "ponytail" && <Hood color={SHIRT[look]} />}
    </group>
  );
}

function Arm({ color, pivotRef, side, skin }: { color: string; pivotRef: React.Ref<Group>; side: 1 | -1; skin: string }) {
  return (
    <group position={[side * 0.24, 0.4, 0]} ref={pivotRef}>
      <mesh position={[0, -0.14, 0]}>
        <capsuleGeometry args={[0.07, 0.16, 4, 8]} />
        <meshStandardMaterial color={color} flatShading roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.3, 0]}>
        <sphereGeometry args={[0.07, 8, 6]} />
        <meshStandardMaterial color={skin} flatShading roughness={0.8} />
      </mesh>
    </group>
  );
}

function Legs({ color, standing }: { color: string; standing: boolean }) {
  return (
    <>
      {[1, -1].map((side) => (
        <group key={side} position={[side * 0.1, 0.02, 0]}>
          {/* Thigh: forward along the seat when sitting, down when standing. */}
          <mesh position={standing ? [0, -0.14, 0] : [0, 0, 0.14]} rotation={standing ? [0, 0, 0] : [Math.PI / 2, 0, 0]}>
            <capsuleGeometry args={[0.085, 0.16, 4, 8]} />
            <meshStandardMaterial color={color} flatShading roughness={0.8} />
          </mesh>
          {/* Shin, down from the knee. */}
          <mesh position={standing ? [0, -0.36, 0] : [0, -0.16, 0.28]}>
            <capsuleGeometry args={[0.08, 0.16, 4, 8]} />
            <meshStandardMaterial color={color} flatShading roughness={0.8} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Face({ look }: { look: CharacterLook }) {
  if (look === "astronaut") {
    // A dark visor instead of eyes.
    return (
      <mesh position={[0, 0.02, 0.17]} scale={[1, 0.75, 0.6]}>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color={DETAIL_COLORS.visor} metalness={0.3} roughness={0.25} />
      </mesh>
    );
  }
  return (
    <>
      {[1, -1].map((side) => (
        <mesh key={side} position={[side * 0.1, 0.02, 0.28]}>
          <sphereGeometry args={[0.035, 8, 6]} />
          <meshStandardMaterial color={DETAIL_COLORS.eyes} roughness={0.4} />
        </mesh>
      ))}
      {look === "ponytail" && (
        // A big smile: half a ring, curving down.
        <mesh position={[0, -0.08, 0.285]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.07, 0.014, 6, 16, Math.PI]} />
          <meshStandardMaterial color={DETAIL_COLORS.eyes} roughness={0.4} />
        </mesh>
      )}
    </>
  );
}

// The hoodie's hood, lying on the back below the neck.
function Hood({ color }: { color: string }) {
  return (
    <mesh position={[0, 0.47, -0.13]} rotation={[Math.PI / 2 - 0.5, 0, 0]} scale={[1, 1, 0.7]}>
      <torusGeometry args={[0.15, 0.065, 8, 18]} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

function Accessories({ look }: { look: CharacterLook }) {
  switch (look) {
    case "astronaut":
      // Ear pieces on the helmet.
      return (
        <>
          {[1, -1].map((side) => (
            <mesh key={side} position={[side * 0.3, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.08, 0.08, 0.06, 12]} />
              <meshStandardMaterial color={DETAIL_COLORS.helmetEar} flatShading />
            </mesh>
          ))}
        </>
      );
    case "ponytail":
      // Matko's "Course girl": hair over the top and back, side-swept bangs,
      // and a high ponytail with a scrunchie, swinging out behind.
      return (
        <>
          <mesh rotation={[-0.45, 0, 0]}>
            <sphereGeometry args={[0.318, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color={DETAIL_COLORS.ponytailHair} roughness={0.75} />
          </mesh>
          <mesh position={[0.06, 0.17, 0.16]} rotation={[0.55, 0, -0.35]} scale={[1.05, 0.32, 0.55]}>
            <sphereGeometry args={[0.24, 20, 14]} />
            <meshStandardMaterial color={DETAIL_COLORS.ponytailHair} roughness={0.75} />
          </mesh>
          {/* Locks framing the face, down to the cheeks. */}
          {[1, -1].map((side) => (
            <mesh key={side} position={[side * 0.255, -0.02, 0.1]} rotation={[0.15, 0, side * -0.12]}>
              <capsuleGeometry args={[0.055, 0.2, 8, 12]} />
              <meshStandardMaterial color={DETAIL_COLORS.ponytailHair} roughness={0.75} />
            </mesh>
          ))}
          {/* The scrunchie, high at the back, and the ponytail curving out
              beside the head and down: a chain of shrinking spheres, so it
              shows from the front and from behind. */}
          <mesh position={[0.17, 0.21, -0.2]} rotation={[0.5, 0.9, 0]}>
            <torusGeometry args={[0.065, 0.03, 8, 16]} />
            <meshStandardMaterial color={DETAIL_COLORS.scrunchie} roughness={0.6} />
          </mesh>
          {PONYTAIL.map(([x, y, z, radius]) => (
            <mesh key={`${x}-${y}`} position={[x, y, z]}>
              <sphereGeometry args={[radius, 16, 12]} />
              <meshStandardMaterial color={DETAIL_COLORS.ponytailHair} roughness={0.75} />
            </mesh>
          ))}
        </>
      );
    case "buns":
      return (
        <>
          <mesh rotation={[-0.5, 0, 0]}>
            <sphereGeometry args={[0.315, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={DETAIL_COLORS.bunsHair} roughness={0.8} />
          </mesh>
          {[1, -1].map((side) => (
            <mesh key={side} position={[side * 0.2, 0.25, -0.02]}>
              <sphereGeometry args={[0.11, 16, 12]} />
              <meshStandardMaterial color={DETAIL_COLORS.bunsHair} roughness={0.8} />
            </mesh>
          ))}
        </>
      );
    case "spiky":
      return (
        <>
          <mesh rotation={[-0.35, 0, 0]}>
            <sphereGeometry args={[0.315, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color={DETAIL_COLORS.spikyHair} roughness={0.8} />
          </mesh>
          {[
            [0, 0.3, 0.05, 0],
            [0.12, 0.27, -0.02, -0.5],
            [-0.12, 0.27, -0.02, 0.5],
            [0, 0.24, -0.15, 0],
          ].map(([x, y, z, tilt]) => (
            <mesh key={`${x}-${z}`} position={[x, y, z]} rotation={[z < 0 ? -0.6 : 0.2, 0, tilt]}>
              <coneGeometry args={[0.08, 0.18, 6]} />
              <meshStandardMaterial color={DETAIL_COLORS.spikyHair} flatShading />
            </mesh>
          ))}
        </>
      );
  }
}

// The ponytail's spheres, from the scrunchie out and down: [x, y, z, radius].
const PONYTAIL: [number, number, number, number][] = [
  [0.26, 0.2, -0.24, 0.1],
  [0.35, 0.14, -0.25, 0.098],
  [0.42, 0.05, -0.23, 0.088],
  [0.45, -0.06, -0.2, 0.074],
  [0.45, -0.16, -0.16, 0.058],
  [0.43, -0.24, -0.13, 0.04],
];

function Backpack({ look }: { look: CharacterLook }) {
  if (look !== "astronaut" && look !== "buns") return null;
  const color = look === "astronaut" ? "#e7e4df" : "#6e5a48";
  return (
    <mesh position={[0, 0.3, -0.25]}>
      <boxGeometry args={[0.34, 0.36, 0.14]} />
      <meshStandardMaterial color={color} flatShading roughness={0.9} />
    </mesh>
  );
}
