import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, type Points, ShaderMaterial } from "three";

// The space scene's stars (the landing-scene prototype), drawn live over the
// sky picture (which has none of its own): tiny dots, soft blurry blobs and
// a few four-pointed sparkles, white-blue to lavender. Each pulses slowly at
// its own pace, brighter and dimmer; some fade right out and come back,
// some barely change. One draw call: the pulsing is worked out on the GPU
// from the time, so it costs nothing per star. With motion off they hold
// still.

// How many of each kind, how big (pixels across, at the screen's own
// density), and how far each kind's brightness may fall (1 fades out).
const KINDS = [
  { count: 5000, dim: [0.3, 1], size: [2, 4] },
  { count: 700, dim: [0.2, 0.7], size: [7, 20] },
  { count: 260, dim: [0.4, 1], size: [12, 24] },
] as const;
// The palette: white-blue, blue and lavender.
const COLOURS = ["#e6eeff", "#a9c4ff", "#c8b4ff", "#8fb2ff"];
// How far out they are (inside the sky's sphere), and how slow a pulse can
// be (seconds, shortest and longest).
const RADIUS = 4000;
const PULSE: [number, number] = [4, 14];

// A fixed hash, so every launch has the same stars.
function random(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const vertexShader = /* glsl */ `
  attribute float size;
  attribute float kind;
  attribute vec3 tint;
  attribute vec3 pulse; // speed (radians/s), phase, how far it dims
  uniform float time;
  uniform float pixelRatio;
  varying float vKind;
  varying vec3 vTint;
  varying float vBright;
  void main() {
    vKind = kind;
    vTint = tint;
    // Slow and mostly bright, with a deeper, shorter dip: eased so stars
    // linger at their brightest and fade only now and then.
    float wave = 0.5 + 0.5 * sin(time * pulse.x + pulse.y);
    vBright = 1.0 - pulse.z * pow(1.0 - wave, 1.6);
    gl_PointSize = size * pixelRatio;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying float vKind;
  varying vec3 vTint;
  varying float vBright;
  void main() {
    vec2 uv = gl_PointCoord * 2.0 - 1.0;
    float r = length(uv);
    float alpha;
    if (vKind < 0.5) {
      // A tiny dot.
      alpha = smoothstep(1.0, 0.3, r);
    } else if (vKind < 1.5) {
      // A soft blob, blurry at its edge.
      alpha = 0.55 * exp(-r * r * 4.0);
    } else {
      // A sparkle: a small core and four thin rays.
      vec2 d = abs(uv);
      float rays = max(exp(-d.y * 18.0) * (1.0 - d.x), exp(-d.x * 18.0) * (1.0 - d.y));
      alpha = clamp(exp(-r * r * 30.0) + rays, 0.0, 1.0);
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(vTint * vBright, alpha * vBright);
  }
`;

export function Stars({ moving }: { moving: boolean }) {
  const camera = useThree((state) => state.camera);
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const points = useRef<Points>(null);

  const { geometry, material } = useMemo(() => {
    const total = KINDS.reduce((sum, kind) => sum + kind.count, 0);
    const position = new Float32Array(total * 3);
    const size = new Float32Array(total);
    const kind = new Float32Array(total);
    const tint = new Float32Array(total * 3);
    const pulse = new Float32Array(total * 3);
    const colour = new Color();
    let index = 0;
    KINDS.forEach((each, kindIndex) => {
      for (let n = 0; n < each.count; n++, index++) {
        const seed = index * 7.13 + 1;
        // Evenly over the sphere.
        const up = random(seed) * 2 - 1;
        const round = random(seed + 1) * Math.PI * 2;
        const across = Math.sqrt(1 - up * up);
        position.set([RADIUS * across * Math.cos(round), RADIUS * up, RADIUS * across * Math.sin(round)], index * 3);
        // Mostly small: sizes lean to the low end.
        size[index] = each.size[0] + (each.size[1] - each.size[0]) * random(seed + 2) ** 2;
        kind[index] = kindIndex;
        colour.set(COLOURS[Math.floor(random(seed + 3) * COLOURS.length)]).convertSRGBToLinear();
        tint.set([colour.r, colour.g, colour.b], index * 3);
        const period = PULSE[0] + (PULSE[1] - PULSE[0]) * random(seed + 4);
        pulse.set(
          [(Math.PI * 2) / period, random(seed + 5) * Math.PI * 2, each.dim[0] + (each.dim[1] - each.dim[0]) * random(seed + 6)],
          index * 3,
        );
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("size", new BufferAttribute(size, 1));
    geometry.setAttribute("kind", new BufferAttribute(kind, 1));
    geometry.setAttribute("tint", new BufferAttribute(tint, 3));
    geometry.setAttribute("pulse", new BufferAttribute(pulse, 3));
    const material = new ShaderMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      fragmentShader,
      transparent: true,
      uniforms: { pixelRatio: { value: 1 }, time: { value: 0 } },
      vertexShader,
    });
    return { geometry, material };
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame((state) => {
    // Like the sky, they stay at infinity: they move with the camera.
    points.current?.position.copy(camera.position);
    material.uniforms.time.value = moving ? state.clock.elapsedTime : 0;
    material.uniforms.pixelRatio.value = pixelRatio;
  });

  return <points frustumCulled={false} geometry={geometry} material={material} ref={points} renderOrder={0} />;
}
