import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  CatmullRomCurve3,
  ConeGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";

// The girl's wrist hologram (the landing-scene prototype, playful sci-fi):
// a glowing panel floats above her left wrist, turned between her face and the viewer, with
// a little wireframe planet spinning over it, a beam of light from the
// wrist, and a soft glow on her. The panel goes through pages (a scan of the
// planet, a chart, the moon's orbit), slides between them now and then, and
// ripples where her finger taps. While she looks up at the planet it dims.
// No words on it: seen from behind it's mirrored, and shapes read either way.

const HOLO = {
  beam: "#4fe6ff",
  glow: "#5ee8ff",
  line: "rgba(120, 240, 255, 0.95)",
  soft: "rgba(90, 220, 255, 0.35)",
  warm: "rgba(255, 190, 120, 0.9)",
};
// Sizes in metres: the panel, how high over the wrist it floats, and the
// little planet over it.
// The little planet's field lines: how far out each shell of loops reaches
// at its equator (in the planet's radii), how many loops a shell has, and
// how far the field's axis leans from the spin.
const FIELD_SHELLS = [1.7, 2.4, 3.2];
const FIELD_LINES = 6;
const FIELD_TILT = 0.3;
const PANEL: [number, number] = [0.46, 0.29];
const RISE = 0.2;
const GLOBE = 0.07;
// How far it turns from her face towards whoever's watching (0 her, 1 the
// camera), so it reads from behind her too.
const TOWARDS_CAMERA = 0.45;
// How far out from her wrist it's shifted, so her head doesn't hide it.
const OUTWARDS = 0.1;
// Seconds on a page, and to slide to the next.
const PAGE = 6;
const SLIDE = 0.6;
// How often her finger taps (seconds) while she's working on it, and when in
// that time it lands (space-scene.tsx moves her hand to match).
export const TAP = 1.4;
export const TAP_HIT = 0.15;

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

  // A tap: a ring spreading from where her finger touched.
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

// One field line, a dipole's: r = shell · sin²θ, from the planet's surface
// near one pole round to the other, in the plane x–y.
function fieldLine(shell: number) {
  const start = Math.asin(Math.sqrt(1 / shell));
  const points: Vector3[] = [];
  for (let step = 0; step <= 40; step++) {
    const theta = start + ((Math.PI - 2 * start) * step) / 40;
    const radius = GLOBE * shell * Math.sin(theta) ** 2;
    points.push(new Vector3(radius * Math.sin(theta), radius * Math.cos(theta), 0));
  }
  return new CatmullRomCurve3(points);
}

const glowing = (color: string, opacity: number, wireframe = false) =>
  new MeshBasicMaterial({
    blending: AdditiveBlending,
    color,
    depthWrite: false,
    opacity,
    side: DoubleSide,
    toneMapped: false,
    transparent: true,
    wireframe,
  });

export function WristHologram({
  head,
  lookingUp,
  moving,
  wrist,
}: {
  // Her head bone (the panel turns to face it) and what marks her wrist (the
  // notepad, hidden, still held in her left hand).
  head: Object3D | undefined;
  lookingUp: (t: number) => number;
  moving: boolean;
  wrist: Object3D | undefined;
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
    // The beam from the wrist up to the panel: a cone, point down.
    const beamMaterial = glowing(HOLO.beam, 0.18);
    const beam = new Mesh(new ConeGeometry(PANEL[0] * 0.42, RISE - PANEL[1] / 2 + 0.02, 24, 1, true), beamMaterial);
    beam.rotation.x = Math.PI;
    beam.position.y = (RISE - PANEL[1] / 2) / 2;
    // The little planet over the panel, with its magnetic field: loops
    // out of one pole and into the other, round an axis tilted a little
    // from its spin, so they wheel round as it turns.
    const globeMaterial = glowing(HOLO.glow, 0.8, true);
    const globe = new Group();
    globe.add(new Mesh(new SphereGeometry(GLOBE, 14, 10), globeMaterial));
    const field = new Group();
    field.rotation.z = FIELD_TILT;
    const fieldMaterials = FIELD_SHELLS.map(() => glowing(HOLO.glow, 0.6));
    FIELD_SHELLS.forEach((shell, index) => {
      for (let line = 0; line < FIELD_LINES; line++) {
        const loop = new Mesh(new TubeGeometry(fieldLine(shell), 48, GLOBE * 0.025, 4), fieldMaterials[index]);
        loop.rotation.y = ((line + index * 0.5) / FIELD_LINES) * Math.PI * 2;
        field.add(loop);
      }
    });
    globe.add(field);
    globe.position.set(-PANEL[0] * 0.3, RISE + PANEL[1] / 2 + GLOBE * 2.2, 0);
    const light = new PointLight(HOLO.glow, 0.9, 1.5, 2);
    light.position.y = RISE;
    group.add(panel, beam, globe, light);
    return { beamMaterial, context, fieldMaterials, globe, globeMaterial, group, light, panelMaterial, texture };
  }, []);

  useEffect(
    () => () => {
      holo.texture.dispose();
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
      matrix: new Matrix4(),
      offset: undefined as Matrix4 | undefined,
      up: new Vector3(0, 1, 0),
      wrist: new Vector3(),
    }),
    [],
  );
  useFrame((state) => {
    if (!wrist) return;
    const t = moving ? state.clock.elapsedTime : 0;
    const glance = lookingUp(t);
    // On her wrist, and turning with it: placed once from where her wrist
    // is, floating up, turned between her face and the camera as it starts
    // (TOWARDS_CAMERA) and out from her a little, clear of her head; from
    // then on carried by her hand (the notepad's bone), bobbing gently.
    const hand = wrist.parent ?? wrist;
    hand.updateWorldMatrix(true, false);
    if (!temp.offset) {
      wrist.getWorldPosition(temp.wrist);
      holo.group.position.copy(temp.wrist);
      holo.group.quaternion.identity();
      if (head) {
        head.getWorldPosition(temp.face);
        temp.face.lerp(state.camera.position, TOWARDS_CAMERA);
        temp.face.y = temp.wrist.y + RISE;
        holo.group.lookAt(temp.face);
        holo.group.translateX(-OUTWARDS);
      }
      holo.group.updateMatrix();
      temp.offset = hand.matrixWorld.clone().invert().multiply(holo.group.matrix);
    }
    temp.matrix.multiplyMatrices(hand.matrixWorld, temp.offset);
    temp.matrix.decompose(holo.group.position, holo.group.quaternion, holo.group.scale);
    holo.group.position.addScaledVector(temp.up, 0.02 * Math.sin(t * 1.1));
    // A flicker, and dimmer while she looks up at the planet.
    const flicker = 0.92 + 0.08 * Math.sin(t * 23) * Math.sin(t * 7.3);
    const bright = (1 - 0.6 * glance) * flicker;
    holo.panelMaterial.opacity = bright;
    holo.beamMaterial.opacity = 0.18 * bright;
    holo.globeMaterial.opacity = 0.8 * bright;
    holo.light.intensity = 0.9 * bright;
    holo.globe.rotation.y = t * 0.8;
    // Each shell of the field brightens in turn, outwards, like a pulse.
    holo.fieldMaterials.forEach((material, index) => {
      material.opacity = (0.35 + 0.4 * Math.max(0, Math.sin(t * 1.6 - index * 0.9))) * bright;
    });
    holo.globe.position.y = RISE + PANEL[1] / 2 + GLOBE * 2.2 + 0.008 * Math.sin(t * 1.7);
    if (holo.context) {
      drawPanel(holo.context, t, 1 - glance);
      holo.texture.needsUpdate = true;
    }
  });

  return <primitive object={holo.group} />;
}
