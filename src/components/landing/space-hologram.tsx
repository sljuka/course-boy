import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  Vector3,
} from "three";

import { lightFan } from "@/components/landing/space-light-fan";

// The girl's hologram screen (the landing-scene prototype, playful sci-fi):
// a glowing panel cast up from the lens on top of her hovering computer (a
// faint sheet of light from it), above the virtual keyboard she types on
// (space-keyboard.tsx), upright over the computer and facing her, and a
// soft glow on her. The panel goes through pages (a scan of the
// planet, a chart, the moon's orbit), slides between them now and then, and
// ripples now and then, as if she pressed enter. While she looks up at the
// planet it dims.
// No words on it: seen from behind it's mirrored, and shapes read either way.

const HOLO = {
  glow: "#5ee8ff",
  line: "rgba(120, 240, 255, 0.95)",
  soft: "rgba(90, 220, 255, 0.35)",
  warm: "rgba(255, 190, 120, 0.9)",
};
// Sizes in metres: the panel, and how high over the computer's lens its
// middle floats (at her eyes).
const PANEL: [number, number] = [0.46, 0.29];
const RISE = 0.34;
// Seconds on a page, and to slide to the next.
const PAGE = 6;
const SLIDE = 0.6;
// How often it ripples (seconds), as if she'd pressed enter, and when in
// that time.
const TAP = 1.4;
const TAP_HIT = 0.15;

const WIDTH = 512;
const HEIGHT = Math.round((WIDTH * PANEL[1]) / PANEL[0]);

// One page of the panel, drawn at `x` (pixels; it slides) at time t.
function drawPage(context: CanvasRenderingContext2D, page: number, x: number, t: number) {
  context.save();
  context.translate(x, 0);
  context.strokeStyle = HOLO.line;
  context.fillStyle = HOLO.line;
  context.lineWidth = 3;
  const middle = HEIGHT / 2;
  if (page === 0) {
    // The planet scan: a disc with its bands, a sweep going down it, and
    // readings beside it as bars.
    context.beginPath();
    context.arc(150, middle, 90, 0, Math.PI * 2);
    context.stroke();
    for (let band = -3; band <= 3; band++) {
      const y = middle + band * 24;
      const half = Math.sqrt(Math.max(0, 90 ** 2 - (band * 24) ** 2));
      context.globalAlpha = 0.45;
      context.beginPath();
      context.moveTo(150 - half, y);
      context.lineTo(150 + half, y);
      context.stroke();
    }
    context.globalAlpha = 1;
    const sweep = middle - 90 + ((t * 40) % 180);
    context.fillStyle = HOLO.warm;
    context.fillRect(55, sweep - 2, 190, 4);
    context.fillStyle = HOLO.line;
    for (let row = 0; row < 5; row++) {
      const length = 60 + 90 * (0.5 + 0.5 * Math.sin(t * 0.8 + row * 1.7));
      context.fillRect(290, 70 + row * 36, length, 14);
    }
  } else if (page === 1) {
    // A chart drawing itself: a wavy line over a grid.
    context.globalAlpha = 0.3;
    for (let column = 0; column <= 8; column++) {
      context.beginPath();
      context.moveTo(40 + column * 54, 40);
      context.lineTo(40 + column * 54, HEIGHT - 40);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.beginPath();
    const drawn = Math.min(1, (t % PAGE) / (PAGE * 0.6));
    for (let step = 0; step <= 100 * drawn; step++) {
      const px = 40 + step * 4.32;
      const py = middle - 60 * Math.sin(step * 0.09) * Math.cos(step * 0.031) - 10 * Math.sin(step * 0.4);
      if (step === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.stroke();
  } else {
    // The moon's orbit: the planet in the middle, a dashed ellipse, and the
    // moon going round it with a trail.
    context.beginPath();
    context.arc(WIDTH / 2, middle, 38, 0, Math.PI * 2);
    context.fill();
    context.setLineDash([10, 10]);
    context.beginPath();
    context.ellipse(WIDTH / 2, middle, 190, 95, -0.15, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    for (let trail = 0; trail < 8; trail++) {
      const angle = t * 0.9 - trail * 0.12;
      const mx = WIDTH / 2 + 190 * Math.cos(angle) * Math.cos(-0.15) - 95 * Math.sin(angle) * Math.sin(-0.15);
      const my = middle + 190 * Math.cos(angle) * Math.sin(-0.15) + 95 * Math.sin(angle) * Math.cos(-0.15);
      context.globalAlpha = 1 - trail / 8;
      context.fillStyle = trail === 0 ? HOLO.warm : HOLO.line;
      context.beginPath();
      context.arc(mx, my, trail === 0 ? 14 : 8 - trail * 0.6, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }
  context.restore();
}

// The panel's frame, its glow, the page (sliding to the next now and then),
// a faint scan line and the ripple of a tap.
function drawPanel(context: CanvasRenderingContext2D, t: number, tapping: number) {
  context.clearRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "rgba(40, 170, 230, 0.26)";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.strokeStyle = HOLO.line;
  context.lineWidth = 5;
  context.strokeRect(6, 6, WIDTH - 12, HEIGHT - 12);
  // Corner marks.
  context.lineWidth = 9;
  for (const [cx, cy, dx, dy] of [
    [6, 6, 1, 1],
    [WIDTH - 6, 6, -1, 1],
    [6, HEIGHT - 6, 1, -1],
    [WIDTH - 6, HEIGHT - 6, -1, -1],
  ]) {
    context.beginPath();
    context.moveTo(cx, cy + dy * 30);
    context.lineTo(cx, cy);
    context.lineTo(cx + dx * 30, cy);
    context.stroke();
  }

  const page = Math.floor(t / PAGE);
  const into = t - page * PAGE;
  const slide = Math.min(1, into / SLIDE);
  const eased = slide * slide * (3 - 2 * slide);
  context.save();
  context.beginPath();
  context.rect(10, 10, WIDTH - 20, HEIGHT - 20);
  context.clip();
  if (slide < 1) drawPage(context, (page + 2) % 3, -WIDTH * eased, t);
  drawPage(context, page % 3, WIDTH * (1 - eased), t);
  context.restore();

  // The scan line drifting down the panel.
  context.fillStyle = HOLO.soft;
  context.fillRect(10, 10 + ((t * 60) % (HEIGHT - 20)), WIDTH - 20, 3);

  // Enter pressed: a ring spreading over it.
  if (tapping > 0) {
    const tap = Math.floor((t - TAP_HIT) / TAP);
    const since = (t - TAP_HIT - tap * TAP) / 0.7;
    if (since < 1) {
      const tx = WIDTH * (0.35 + 0.4 * ((tap * 0.618) % 1));
      const ty = HEIGHT * (0.3 + 0.4 * ((tap * 0.382) % 1));
      context.globalAlpha = (1 - since) * tapping;
      context.strokeStyle = HOLO.warm;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(tx, ty, 8 + since * 50, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
  }
}

// The panel's corners (in its group's frame, round the edge), for the
// light to reach.
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
].map(([x, y]) => new Vector3((x * PANEL[0]) / 2, RISE + (y * PANEL[1]) / 2, 0));

export function HoloScreen({
  head,
  lens,
  lookingUp,
  moving,
}: {
  // Her head bone (the panel faces it) and the lens on top of her
  // computer, which casts it (marked in the computer's model, carried with
  // it).
  head: Object3D | undefined;
  lens: Object3D | undefined;
  lookingUp: (t: number) => number;
  moving: boolean;
}) {
  const holo = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext("2d");
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;

    const group = new Group();
    const panelMaterial = new MeshBasicMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      map: texture,
      side: DoubleSide,
      toneMapped: false,
      transparent: true,
    });
    const panel = new Mesh(new PlaneGeometry(...PANEL), panelMaterial);
    panel.position.y = RISE;
    const light = new PointLight(HOLO.glow, 0.9, 1.5, 2);
    light.position.y = RISE;
    group.add(panel, light);
    const fan = lightFan(0.22);
    const at = { corners: CORNERS.map(() => new Vector3()), lens: new Vector3() };
    return { at, context, fan, group, light, panelMaterial, texture };
  }, []);

  useEffect(
    () => () => {
      holo.texture.dispose();
      holo.fan.dispose();
      holo.group.traverse((object) => {
        const mesh = object as Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          (mesh.material as MeshBasicMaterial).dispose();
        }
      });
    },
    [holo],
  );

  const temp = useMemo(
    () => ({
      face: new Vector3(),
      up: new Vector3(0, 1, 0),
    }),
    [],
  );
  useFrame((state) => {
    if (!lens) return;
    const t = moving ? state.clock.elapsedTime : 0;
    const glance = lookingUp(t);
    // Straight up from the lens, upright whatever the computer does, and
    // turned (about the upright only) to face her: it's her screen, so from
    // behind her it's seen from the back. Bobbing gently.
    lens.updateWorldMatrix(true, false);
    lens.getWorldPosition(holo.group.position);
    holo.group.quaternion.identity();
    if (head) {
      head.getWorldPosition(temp.face);
      temp.face.y = holo.group.position.y;
      holo.group.lookAt(temp.face);
    }
    holo.group.position.addScaledVector(temp.up, 0.02 * Math.sin(t * 1.1));
    // A flicker, and dimmer while she looks up at the planet.
    const flicker = 0.92 + 0.08 * Math.sin(t * 23) * Math.sin(t * 7.3);
    const bright = (1 - 0.6 * glance) * flicker;
    holo.panelMaterial.opacity = bright;
    holo.group.updateMatrixWorld();
    lens.getWorldPosition(holo.at.lens);
    CORNERS.forEach((corner, index) => holo.at.corners[index].copy(corner).applyMatrix4(holo.group.matrixWorld));
    holo.fan.place(holo.at.lens, holo.at.corners, bright);
    holo.light.intensity = 0.9 * bright;
    if (holo.context) {
      drawPanel(holo.context, t, 1 - glance);
      holo.texture.needsUpdate = true;
    }
  });

  return (
    <>
      <primitive object={holo.group} />
      <primitive object={holo.fan.mesh} />
    </>
  );
}
