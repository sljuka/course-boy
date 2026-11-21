import { useMemo } from "react";
import { Shape } from "three";

import { DETAIL_COLORS, type ClassroomPalette } from "@/components/classroom/palette";

// The calm classroom around the students (the 3D prototype), from simple
// shapes: a floor, a low rounded stage with a glowing edge, a dark back wall
// with two soft light stripes, benches, potted plants and a low shelf.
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

export function Bench({ palette, position, width = 2 }: { palette: ClassroomPalette; position: [number, number, number]; width?: number }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[width, 0.07, 0.42]} />
        <meshStandardMaterial color={palette.wood} flatShading roughness={0.7} />
      </mesh>
      {[1, -1].map((side) => (
        <group key={side} position={[side * (width / 2 - 0.12), 0, 0]}>
          {[0.17, -0.17].map((z) => (
            <mesh key={z} position={[0, 0.21, z]}>
              <boxGeometry args={[0.04, 0.42, 0.04]} />
              <meshStandardMaterial color={palette.metal} metalness={0.5} roughness={0.35} />
            </mesh>
          ))}
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[0.04, 0.04, 0.38]} />
            <meshStandardMaterial color={palette.metal} metalness={0.5} roughness={0.35} />
          </mesh>
        </group>
      ))}
      <ContactShadow position={[0, 0.005, 0]} size={[width * 1.05, 0.7]} />
    </group>
  );
}

function Plant({ palette, position, scale = 1 }: { palette: ClassroomPalette; position: [number, number, number]; scale?: number }) {
  // Long leaves fanning out of the pot, like a snake plant.
  const leaves = [-0.5, -0.25, 0, 0.25, 0.5, 0.15, -0.15];
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.3, 0.22, 0.5, 14]} />
        <meshStandardMaterial color={palette.pot} flatShading roughness={0.8} />
      </mesh>
      {leaves.map((tilt, index) => (
        <mesh key={index} position={[tilt * 0.3, 0.85 + (index % 3) * 0.08, (index % 2 ? 0.06 : -0.06)]} rotation={[index % 2 ? 0.15 : -0.15, 0, tilt]}>
          <coneGeometry args={[0.07, 1.05 - (index % 3) * 0.15, 4]} />
          <meshStandardMaterial color={palette.leaf} flatShading roughness={0.7} />
        </mesh>
      ))}
      <ContactShadow position={[0, 0.005, 0]} size={[0.8, 0.8]} />
    </group>
  );
}

function Shelf({ palette, position }: { palette: ClassroomPalette; position: [number, number, number] }) {
  const width = 1.8;
  const height = 0.9;
  return (
    <group position={position}>
      {/* The frame and its cubbies. */}
      {[0, height / 2, height].map((y) => (
        <mesh key={y} position={[0, y + 0.02, 0]}>
          <boxGeometry args={[width, 0.04, 0.4]} />
          <meshStandardMaterial color={palette.wood} flatShading roughness={0.7} />
        </mesh>
      ))}
      {[-width / 2, -width / 6, width / 6, width / 2].map((x) => (
        <mesh key={x} position={[x, height / 2, 0]}>
          <boxGeometry args={[0.04, height, 0.4]} />
          <meshStandardMaterial color={palette.wood} flatShading roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, height / 2, -0.19]}>
        <boxGeometry args={[width, height, 0.02]} />
        <meshStandardMaterial color={palette.wood} flatShading roughness={0.8} />
      </mesh>
      {/* A book lying in one cubby, and two small plants on top. */}
      <mesh position={[0.3, 0.07, 0.05]} rotation={[0, 0.4, 0]}>
        <boxGeometry args={[0.22, 0.05, 0.16]} />
        <meshStandardMaterial color={DETAIL_COLORS.book} flatShading />
      </mesh>
      <Plant palette={palette} position={[-0.5, height + 0.04, 0]} scale={0.35} />
      <Plant palette={palette} position={[0.55, height + 0.04, 0]} scale={0.3} />
      <ContactShadow position={[0, 0.005, 0]} size={[width * 1.1, 0.7]} />
    </group>
  );
}

export function Room({ palette }: { palette: ClassroomPalette }) {
  const stage = useMemo(() => roundedRect(9, 2.6, 0.9), []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color={palette.floor} roughness={0.95} />
      </mesh>

      {/* The stage, and its glowing edge. */}
      <group position={[0, 0, -3.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <extrudeGeometry args={[stage, { bevelEnabled: false, curveSegments: 16, depth: 0.45 }]} />
          <meshStandardMaterial color={palette.stage} roughness={0.9} />
        </mesh>
        <mesh position={[0, 0, 0.45]} scale={[1.006, 1.02, 1]}>
          <extrudeGeometry args={[stage, { bevelEnabled: false, curveSegments: 16, depth: 0.025 }]} />
          <meshStandardMaterial color={palette.stageEdge} emissive={palette.stageEdge} emissiveIntensity={0.6} />
        </mesh>
      </group>

      {/* The back wall, with two soft stripes of light. */}
      <mesh position={[0, 7, -5.2]}>
        <planeGeometry args={[30, 16]} />
        <meshStandardMaterial color={palette.wall} roughness={1} />
      </mesh>
      {[-3.5, 3.2].map((x, index) => (
        <mesh key={x} position={[x, 4.4, -5.15]} rotation={[0, 0, index ? 0.6 : -0.6]}>
          <planeGeometry args={[0.18, 6]} />
          <meshBasicMaterial color={palette.wallLight} />
        </mesh>
      ))}

      <Plant palette={palette} position={[-4.3, 0, 1.6]} scale={1.15} />
      <Shelf palette={palette} position={[4.6, 0, -0.6]} />
    </group>
  );
}
