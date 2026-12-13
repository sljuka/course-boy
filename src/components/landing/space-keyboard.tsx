import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";

import { lightFan } from "@/components/landing/space-light-fan";

// The girl's virtual keyboard (the landing-scene prototype, playful sci-fi):
// a glowing see-through keyboard floating flat under her hands, cast by her
// hovering computer from the lens on its side (a faint sheet of light from
// it), in the screen's colours (space-hologram.tsx), its keys lighting up
// as she types.
// She types with both hands in turn, a key every TYPE seconds
// (space-scene.tsx presses her hands to match). No letters on the keys:
// seen from behind they'd be mirrored. Where it floats is marked in the
// computer's model ("keyboard target", under her fingertips).

// Its size (metres), and the keys: how many in each row (the last is the
// space bar, as wide as `SPACE` keys).
const SIZE: [number, number] = [0.34, 0.13];
const ROWS = [10, 10, 9, 1];
const SPACE = 5;
// A key every TYPE seconds, hands in turn (left on even keys, right on odd),
// and how long a key stays lit.
export const TYPE = 0.13;
const LIT = 0.35;
// How bright it is while she types, and while she looks up.
const RESTING = 0.45;

const WIDTH = 512;
const HEIGHT = Math.round((WIDTH * SIZE[1]) / SIZE[0]);
const LINE = "rgba(120, 240, 255, 0.95)";

// A fixed hash, so the keys she presses are the same every time.
function random(seed: number) {
  const x = Math.sin(seed * 78.233 + 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// Each key's rectangle (pixels), row by row.
const KEYS = (() => {
  const margin = 16;
  const gap = 6;
  const rowHeight = (HEIGHT - margin * 2 - gap * (ROWS.length - 1)) / ROWS.length;
  const unit = (WIDTH - margin * 2 - gap * 9) / 10;
  return ROWS.flatMap((count, row) => {
    const span = count === 1 ? SPACE : 1;
    const rowWidth = count * span * unit + (count - 1) * gap;
    const start = (WIDTH - rowWidth) / 2;
    return Array.from({ length: count }, (_, index) => ({
      height: rowHeight,
      // (Left of the middle for her left hand, right of it for her right.)
      left: start + index * (unit * span + gap) + (unit * span) / 2 < WIDTH / 2,
      width: unit * span,
      x: start + index * (unit * span + gap),
      y: margin + row * (rowHeight + gap),
    }));
  });
})();
const LEFT_KEYS = KEYS.flatMap((key, index) => (key.left ? [index] : []));
const RIGHT_KEYS = KEYS.flatMap((key, index) => (key.left ? [] : [index]));

// The key pressed at stroke `n` (by the left hand on even strokes).
function keyAt(n: number) {
  const keys = n % 2 === 0 ? LEFT_KEYS : RIGHT_KEYS;
  return keys[Math.floor(random(n) * keys.length)];
}

function draw(context: CanvasRenderingContext2D, t: number, typing: number) {
  context.clearRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "rgba(40, 170, 230, 0.2)";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = LINE;
  context.lineWidth = 3;
  context.strokeRect(3, 3, WIDTH - 6, HEIGHT - 6);
  // How lit each key is: the last few strokes, fading.
  const lit = new Map<number, number>();
  const now = Math.floor(t / TYPE);
  for (let n = now; n > now - Math.ceil(LIT / TYPE) - 1 && n >= 0; n--) {
    const age = t - n * TYPE;
    if (age >= 0 && age < LIT) lit.set(keyAt(n), Math.max(lit.get(keyAt(n)) ?? 0, (1 - age / LIT) * typing));
  }
  context.lineWidth = 2;
  KEYS.forEach((key, index) => {
    const glow = lit.get(index) ?? 0;
    context.fillStyle = `rgba(120, 240, 255, ${0.08 + 0.6 * glow})`;
    context.fillRect(key.x, key.y, key.width, key.height);
    context.strokeStyle = glow > 0 ? "rgba(220, 255, 255, 1)" : "rgba(120, 240, 255, 0.7)";
    context.strokeRect(key.x, key.y, key.width, key.height);
  });
}

// Its corners (in its own frame, round the edge), for the light to reach.
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
].map(([x, z]) => new Vector3((x * SIZE[0]) / 2, 0, (z * SIZE[1]) / 2));

export function VirtualKeyboard({
  lens,
  lookingUp,
  mark,
  moving,
}: {
  // The computer's side lens, which casts it, and where it floats (both
  // marked in the computer's model, carried with it).
  lens: Object3D | undefined;
  lookingUp: (t: number) => number;
  mark: Object3D | undefined;
  moving: boolean;
}) {
  const board = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const material = new MeshBasicMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      map: texture,
      side: DoubleSide,
      toneMapped: false,
      transparent: true,
    });
    // Flat, its far edge (the picture's top) away from her.
    const geometry = new PlaneGeometry(...SIZE);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new Mesh(geometry, material);
    const fan = lightFan(0.5);
    const at = { corners: CORNERS.map(() => new Vector3()), lens: new Vector3() };
    return { at, context: canvas.getContext("2d"), fan, material, mesh, texture };
  }, []);

  useEffect(
    () => () => {
      board.texture.dispose();
      board.material.dispose();
      board.mesh.geometry.dispose();
      board.fan.dispose();
    },
    [board],
  );

  useFrame((state) => {
    if (!mark) return;
    const t = moving ? state.clock.elapsedTime : 0;
    mark.updateWorldMatrix(true, false);
    mark.getWorldPosition(board.mesh.position);
    mark.getWorldQuaternion(board.mesh.quaternion);
    // Typing, or resting while she looks up at the planet.
    const typing = 1 - Math.min(lookingUp(t) * 4, 1);
    const flicker = 0.92 + 0.08 * Math.sin(t * 19) * Math.sin(t * 6.1);
    board.material.opacity = (RESTING + (1 - RESTING) * typing) * flicker;
    if (lens) {
      board.mesh.updateMatrixWorld();
      lens.getWorldPosition(board.at.lens);
      CORNERS.forEach((corner, index) => board.at.corners[index].copy(corner).applyMatrix4(board.mesh.matrixWorld));
      board.fan.place(board.at.lens, board.at.corners, board.material.opacity);
    }
    if (board.context) {
      draw(board.context, t, typing);
      board.texture.needsUpdate = true;
    }
  });

  return (
    <>
      <primitive object={board.mesh} />
      <primitive object={board.fan.mesh} />
    </>
  );
}
