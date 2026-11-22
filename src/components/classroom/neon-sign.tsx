import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  CanvasTexture,
  NormalBlending,
  SRGBColorSpace,
  type Mesh,
  type MeshBasicMaterial,
  type PointLight,
  type SpotLight,
} from "three";

import pacifico from "@/assets/fonts/pacifico/Pacifico-Regular.ttf?url";
import type { ClassroomPalette } from "@/components/classroom/palette";

// A neon "Matko" in cursive on the back wall, above the stage (the 3D
// prototype), and the pink light it gives the room. Drawn into a canvas the
// way CSS neon text is: a pale core, then layers of coloured glow, in Pacifico
// (OFL; src/assets/fonts/pacifico). Now and then it flickers, as neon does;
// never under Reduce motion.
//
// Two lights: a soft point light for the glow on the room, and a spotlight
// aimed at the class that casts the scene's only shadows (the students' fall
// towards the camera, across the benches). One shadow map, rendered only on
// the frames the scene draws anyway.

const FAMILY = "MatkoNeon";
const WORD = "Matko";
const CANVAS = { height: 640, width: 2048 };
// Its size on the wall, in the scene's units (keeping the canvas's shape).
const WIDTH = 6;
const HEIGHT = (WIDTH * CANVAS.height) / CANVAS.width;
const LIGHT_INTENSITY = 6;
const SPOT_INTENSITY = 22;
// Where the spotlight points, in the scene: the middle of the class.
const SPOT_TARGET: [number, number, number] = [0, 0.4, 0.4];

let fontLoading: Promise<void> | null = null;
function loadFont(): Promise<void> {
  fontLoading ??= new FontFace(FAMILY, `url(${pacifico})`).load().then((face) => {
    document.fonts.add(face);
  });
  return fontLoading;
}

function drawSign(palette: ClassroomPalette): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS.width;
  canvas.height = CANVAS.height;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.font = `280px ${FAMILY}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const x = CANVAS.width / 2;
  const y = CANVAS.height / 2;
  // Wide, faint glow first, then tighter and brighter, then the core.
  for (const [blur, alpha] of [
    [110, 0.9],
    [70, 1],
    [40, 1],
    [20, 1],
  ] as const) {
    context.shadowColor = palette.neonGlow;
    context.shadowBlur = blur;
    context.globalAlpha = alpha;
    context.fillStyle = palette.neonGlow;
    context.fillText(WORD, x, y);
  }
  context.globalAlpha = 1;
  context.shadowBlur = 6;
  context.shadowColor = palette.neonCore;
  context.fillStyle = palette.neonCore;
  context.fillText(WORD, x, y);
  return canvas;
}

export function NeonSign({ moving, palette, position }: { moving: boolean; palette: ClassroomPalette; position: [number, number, number] }) {
  const invalidate = useThree((state) => state.invalidate);
  const [fontReady, setFontReady] = useState(false);
  const sign = useRef<Mesh>(null);
  const light = useRef<PointLight>(null);
  const spot = useRef<SpotLight>(null);
  const scene = useThree((state) => state.scene);

  // A spotlight aims at its target, which must be in the scene.
  useEffect(() => {
    const target = spot.current?.target;
    if (!target) return;
    target.position.set(...SPOT_TARGET);
    scene.add(target);
    invalidate();
    return () => {
      scene.remove(target);
    };
  }, [invalidate, scene]);
  const nextFlicker = useRef(6);

  useEffect(() => {
    let active = true;
    loadFont()
      .then(() => {
        if (active) setFontReady(true);
      })
      // Without the font there's no sign; the room is the same otherwise.
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const texture = useMemo(() => {
    if (!fontReady) return null;
    const made = new CanvasTexture(drawSign(palette));
    made.colorSpace = SRGBColorSpace;
    return made;
  }, [fontReady, palette]);

  useEffect(() => {
    invalidate();
    return () => texture?.dispose();
  }, [invalidate, texture]);

  // A flicker every 7 to 12 seconds: two quick dips in brightness.
  useFrame(({ clock }) => {
    const material = sign.current?.material as MeshBasicMaterial | undefined;
    if (!material || !light.current) return;
    let brightness = 1;
    const t = clock.elapsedTime;
    if (moving) {
      if (t > nextFlicker.current + 0.35) nextFlicker.current = t + 7 + ((t * 7.3) % 5);
      const since = t - nextFlicker.current;
      if (since > 0 && since < 0.35) brightness = since < 0.08 || (since > 0.18 && since < 0.24) ? 0.45 : 1;
    }
    material.opacity = brightness;
    light.current.intensity = LIGHT_INTENSITY * brightness;
    if (spot.current) spot.current.intensity = SPOT_INTENSITY * brightness;
  });

  return (
    <group position={position}>
      {texture && (
        <mesh ref={sign}>
          <planeGeometry args={[WIDTH, HEIGHT]} />
          <meshBasicMaterial
            blending={palette.neonAdditive ? AdditiveBlending : NormalBlending}
            depthWrite={false}
            map={texture}
            toneMapped={false}
            transparent
          />
        </mesh>
      )}
      {/* The room lit pink from the sign: the stage and the class's backs. */}
      <pointLight color={palette.neonGlow} decay={1.6} distance={10} intensity={texture ? LIGHT_INTENSITY : 0} position={[0, -0.6, 1.2]} ref={light} />
      <spotLight
        angle={0.75}
        castShadow
        color={palette.neonGlow}
        decay={1.2}
        distance={16}
        intensity={texture ? SPOT_INTENSITY : 0}
        penumbra={0.7}
        position={[0, -0.3, 0.9]}
        ref={spot}
        shadow-bias={-0.0004}
        shadow-camera-far={16}
        shadow-camera-near={0.5}
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.02}
        shadow-radius={4}
      />
    </group>
  );
}
