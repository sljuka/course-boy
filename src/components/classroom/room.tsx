import { useMemo } from "react";
import { Shape } from "three";

import { DETAIL_COLORS, type ClassroomPalette } from "@/components/classroom/palette";
import { Prop } from "@/components/classroom/prop";

// The calm classroom around the students (the 3D prototype), from simple
// shapes: a floor, a low rounded stage with a glowing edge, a dark back wall
// with two soft light stripes, benches and a low shelf; the plants are
// Kenney's (prop.tsx).
// Faces +z toward the camera; the stage is at the back (−z).

function roundedRect(width: number, depth: number, radius: number): Shape {
  const shape = new Shape();
  const x = -width / 2;
  const y = -depth / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + depth - radius);
  shape.quadraticCurveTo(x + width, y + depth, x + width - radius, y + depth);
  shape.lineTo(x + radius, y + depth);
  shape.quadraticCurveTo(x, y + depth, x, y + depth - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

// A soft dark disc on the floor under something: a shadow without the cost of
// real shadows.
function ContactShadow({ position, size }: { position: [number, number, number]; size: [number, number] }) {
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} scale={[size[0], size[1], 1]}>
      <circleGeometry args={[0.5, 24]} />
      <meshBasicMaterial color={DETAIL_COLORS.shadow} opacity={0.22} transparent depthWrite={false} />
    </mesh>
  );
}

// The benches' seat height: where the students' hips go (intro-scene.tsx).
export const SEAT_HEIGHT = 0.485;

// The top of the stage (its body and its glowing edge): where the presenter
// and the board stand (intro-scene.tsx).
export const STAGE_TOP = 0.475;

// A bench for two: Kenney's cushioned bench, stretched to the width given,
// with its cushion at SEAT_HEIGHT.
export function Bench({ position, width = 2 }: { position: [number, number, number]; width?: number }) {
  return (
    <group position={position}>
      <Prop model="bench" position={[0, 0, 0]} size={[width, SEAT_HEIGHT, 0.46]} smooth />
      <ContactShadow position={[0, 0.005, 0]} size={[width * 1.05, 0.7]} />
    </group>
  );
}

// A couch for two: Poly Haven's leather sofa, sized so its seat is at
// SEAT_HEIGHT (its seat cushion's top is at 0.411 of its 0.71 m), its back to
// the camera and its front to the stage. Its back is low for its seat, so the
// students show over it from behind (Kenney's lounge sofa's hid them).
const COUCH_SEAT_SHARE = 0.411 / 0.71;
export function Couch({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <Prop height={SEAT_HEIGHT / COUCH_SEAT_SHARE} model="couch" position={[0, 0, 0]} rotationY={Math.PI} />
      <ContactShadow position={[0, 0.005, 0]} size={[2.2, 0.95]} />
    </group>
  );
}

// Kenney's wide bookcase, three small plants on top.
function Bookcase({ position }: { position: [number, number, number] }) {
  const height = 1.05;
  return (
    <group position={position}>
      <Prop height={height} model="bookcase" position={[0, 0, 0]} />
      <Prop height={0.34} model="plant-small-1" position={[-0.32, height, 0]} rotationY={0.4} />
      <Prop height={0.3} model="plant-small-2" position={[0, height, 0.02]} />
      <Prop height={0.32} model="plant-small-3" position={[0.32, height, 0]} rotationY={-0.3} />
    </group>
  );
}

export function Room({ palette }: { palette: ClassroomPalette }) {
  const stage = useMemo(() => roundedRect(9, 2.6, 0.9), []);

  return (
    <group>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color={palette.floor} roughness={0.95} />
      </mesh>

      {/* The stage, and its glowing edge. */}
      <group position={[0, 0, -3.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh receiveShadow>
          <extrudeGeometry args={[stage, { bevelEnabled: false, curveSegments: 16, depth: 0.45 }]} />
          <meshStandardMaterial color={palette.stage} roughness={0.9} />
        </mesh>
        <mesh position={[0, 0, 0.45]} scale={[1.006, 1.02, 1]}>
          <extrudeGeometry args={[stage, { bevelEnabled: false, curveSegments: 16, depth: 0.025 }]} />
          <meshStandardMaterial color={palette.stageEdge} emissive={palette.stageEdge} emissiveIntensity={0.6} />
        </mesh>
      </group>

      {/* The back wall, with two soft stripes of light. */}
      <mesh position={[0, 7, -5.2]} receiveShadow>
        <planeGeometry args={[30, 16]} />
        <meshStandardMaterial color={palette.wall} roughness={1} />
      </mesh>
      {[-3.5, 3.2].map((x, index) => (
        <mesh key={x} position={[x, 4.4, -5.15]} rotation={[0, 0, index ? 0.6 : -0.6]}>
          <planeGeometry args={[0.18, 6]} />
          <meshBasicMaterial color={palette.wallLight} />
        </mesh>
      ))}

      {/* A potted succulent on the floor, just behind the left bench's end.
          No shadow disc: on a light floor it reads as a grey ring. */}
      <Prop height={0.85} model="potted-plant" position={[-3.15, 0, -0.15]} rotationY={0.6} />
      <group position={[4.4, 0, -0.8]} rotation={[0, -0.35, 0]}>
        <Bookcase position={[0, 0, 0]} />
      </group>
    </group>
  );
}
