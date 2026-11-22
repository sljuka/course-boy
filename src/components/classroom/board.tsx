import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { SRGBColorSpace, TextureLoader } from "three";

import europe from "@/assets/region-picker-example-europe.svg?url";

// A whiteboard on an easel on the stage (the 3D prototype), showing what the
// presenter is talking about: for now a map from the app's own assets; later
// the presenting character's own image, from its course (SLJ-239).

const BOARD = { height: 1.1, width: 1.7 };
// The image's shape (the map's: 800 × 520), fitted inside the board's margin.
const IMAGE_WIDTH = 1.5;
const IMAGE_HEIGHT = (IMAGE_WIDTH * 520) / 800;
const COLORS = { frame: "#b9bec6", leg: "#8a6a4a", surface: "#fbfbf8" } as const;

export function Board({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const map = useLoader(TextureLoader, europe);
  const texture = useMemo(() => {
    map.colorSpace = SRGBColorSpace;
    return map;
  }, [map]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* The board, leaning back a little on its easel. */}
      <group position={[0, 1.2, 0]} rotation={[-0.08, 0, 0]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[BOARD.width + 0.08, BOARD.height + 0.08, 0.04]} />
          <meshStandardMaterial color={COLORS.frame} metalness={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.021]}>
          <planeGeometry args={[BOARD.width, BOARD.height]} />
          <meshStandardMaterial color={COLORS.surface} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.023]}>
          <planeGeometry args={[IMAGE_WIDTH, IMAGE_HEIGHT]} />
          <meshStandardMaterial map={texture} roughness={0.7} transparent />
        </mesh>
      </group>
      {/* Three legs, all behind the board: two at its sides, one further
          back. */}
      {[-0.75, 0.75].map((x) => (
        <mesh castShadow key={x} position={[x, 0.85, -0.08]} rotation={[0.08, 0, x > 0 ? -0.06 : 0.06]}>
          <cylinderGeometry args={[0.025, 0.03, 1.7, 8]} />
          <meshStandardMaterial color={COLORS.leg} roughness={0.7} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.8, -0.35]} rotation={[-0.35, 0, 0]}>
        <cylinderGeometry args={[0.025, 0.03, 1.7, 8]} />
        <meshStandardMaterial color={COLORS.leg} roughness={0.7} />
      </mesh>
    </group>
  );
}
