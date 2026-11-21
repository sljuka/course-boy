import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferAttribute, BufferGeometry, Color, type Points } from "three";

// A drifting cloud of little lights above the stage (the 3D prototype).
// Still under Reduce motion: they keep the places they started in.

type Props = {
  colors: string[];
  count?: number;
  moving: boolean;
};

const AREA = { x: [-3.5, 3.5], y: [1.4, 4.4], z: [-4.6, -1.8] } as const;

// The same cloud every time: a small fixed sequence, not Math.random.
function pseudoRandom(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function Sparkles({ colors, count = 260, moving }: Props) {
  const points = useRef<Points>(null);

  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const tints = new Float32Array(count * 3);
    const color = new Color();
    for (let index = 0; index < count; index += 1) {
      const pick = (axis: number, [low, high]: readonly [number, number]) => low + pseudoRandom(index * 3 + axis + 1) * (high - low);
      positions.set([pick(0, AREA.x), pick(1, AREA.y), pick(2, AREA.z)], index * 3);
      color.set(colors[index % colors.length]);
      tints.set([color.r, color.g, color.b], index * 3);
    }
    const built = new BufferGeometry();
    built.setAttribute("position", new BufferAttribute(positions, 3));
    built.setAttribute("color", new BufferAttribute(tints, 3));
    return built;
  }, [colors, count]);

  useFrame((_, delta) => {
    if (!moving || !points.current) return;
    const position = points.current.geometry.getAttribute("position") as BufferAttribute;
    const [low, high] = AREA.y;
    for (let index = 0; index < count; index += 1) {
      // Rising slowly, each at its own speed, and starting again at the bottom.
      let y = position.getY(index) + delta * (0.08 + pseudoRandom(index) * 0.12);
      if (y > high) y = low;
      position.setY(index, y);
    }
    position.needsUpdate = true;
    points.current.rotation.y += delta * 0.02;
  });

  return (
    <points geometry={geometry} position={[0, 0, 0]} ref={points}>
      <pointsMaterial depthWrite={false} opacity={0.9} size={0.045} sizeAttenuation transparent vertexColors />
    </points>
  );
}
