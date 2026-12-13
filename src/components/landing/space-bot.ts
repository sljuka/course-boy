import { BoxGeometry, Mesh, MeshBasicMaterial, type Object3D, PointLight, PropertyBinding, Vector3 } from "three";

// The bot in the ship's window (the landing-scene prototype): it works at
// its desk, head bowed, arms down at the keys, with round eyes that blink
// now and then. Every WORK seconds it looks up, its eyes turn to happy arcs,
// it waves out of the window, and goes back to work (botMoment).

// Its eyes, both modelled in Blender on its face and skinned to its head:
// the happy arcs (a material of its head) and round eyes (their own mesh,
// with a "blink" shape).
const ARC_EYES = "course-bot Eye";
// Named for the space scene's copy of the bot, or for course-bot.glb's once
// they're modelled there.
const ROUND_EYES = ["space course-bot round eyes", "course-bot round eyes"].map((name) =>
  PropertyBinding.sanitizeNodeName(name),
);
// A blink: how long it takes (s), and the shortest and longest wait between
// two (s).
const BLINK_SECONDS = 0.16;
const BLINK_WAIT: [number, number] = [2.5, 6];

// The bot's two pairs of eyes: the arcs and the round ones, and where the
// round ones' blink is written. Nothing if the model has neither.
export function botEyes(rig: Object3D | undefined) {
  if (!rig) return undefined;
  let arcs: Mesh | undefined;
  let round: Mesh | undefined;
  rig.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    // (The round eyes share the arcs' material: told apart by name.)
    if (ROUND_EYES.includes(mesh.name)) round = mesh;
    else if (!Array.isArray(mesh.material) && mesh.material.name === ARC_EYES) arcs = mesh;
  });
  if (!arcs || !round) return undefined;
  const blink = round.morphTargetDictionary?.blink;
  return {
    arcs,
    blink: blink === undefined ? undefined : { index: blink, influences: round.morphTargetInfluences ?? [] },
    round,
  };
}

// How far closed its round eyes are at time t (0–1): a quick blink now and
// then, at waits drawn from a fixed hash, so every launch blinks the same.
export function blinking(t: number) {
  let start = 0;
  for (let blink = 0; ; blink++) {
    const x = Math.sin(blink * 12.9898 + 4.1) * 43758.5453;
    start += BLINK_WAIT[0] + (BLINK_WAIT[1] - BLINK_WAIT[0]) * (x - Math.floor(x));
    if (t < start) return 0;
    if (t < start + BLINK_SECONDS) return Math.sin(((t - start) / BLINK_SECONDS) * Math.PI);
    start += BLINK_SECONDS;
  }
}

// The bot's rhythm: it works for WORK seconds, then, in order (seconds
// from when it stops working):
// - looks up from its laptop, with its round eyes, and looks out a while;
// - its eyes turn to happy arcs;
// - it waves: raises its arm, waves and lowers it again (the "bot wave"
//   clip, made in Blender, which starts here);
// - its eyes go round again, and it looks back down to work.
const WORK = 14;
const STEPS = {
  lookUp: [0, 0.8],
  happy: [2.8, 6.9],
  wave: 3.0,
  lookDown: [7.0, 7.8],
} as const;
const SEQUENCE = STEPS.lookDown[1];
const ease = (x: number) => {
  const clamped = Math.min(Math.max(x, 0), 1);
  return clamped * clamped * (3 - 2 * clamped);
};
const between = (since: number, [from, to]: readonly [number, number]) => ease((since - from) / (to - from));

// Where the bot is in its rhythm at time t: how far its head is up (0–1,
// eased), whether its eyes are the happy arcs, and how far into its wave it
// is (seconds; before it, negative).
export function botMoment(t: number) {
  const since = (t % (WORK + SEQUENCE)) - WORK;
  if (since < 0) return { happy: false, look: 0, wave: -1 };
  return {
    wave: since - STEPS.wave,
    happy: since >= STEPS.happy[0] && since < STEPS.happy[1],
    look: between(since, STEPS.lookUp) - between(since, STEPS.lookDown),
  };
}

// Its desk, just below the window's sill: a laptop with its lid up, facing
// it, so from outside only the lid's back shows; and the screen's cool light
// on its face. Placed from its head (`forward` out of the window), on the
// rig so it stays with it. Gives the light, to dim while it waves.
export function desk(rig: Object3D | undefined, head: Object3D | undefined) {
  if (!rig || !head) return undefined;
  rig.updateWorldMatrix(true, true);
  const up = new Vector3(0, 1, 0);
  const forward = rig.getWorldDirection(new Vector3()).projectOnPlane(up).normalize();
  const at = head.getWorldPosition(new Vector3());
  const lid = new Mesh(new BoxGeometry(0.26, 0.17, 0.012), new MeshBasicMaterial({ color: LAPTOP }));
  lid.position.copy(at).addScaledVector(forward, LAPTOP_AHEAD).addScaledVector(up, LAPTOP_DOWN);
  lid.lookAt(lid.position.clone().sub(forward));
  lid.rotateX(-0.25);
  const glow = new PointLight(SCREEN_LIGHT, SCREEN_GLOW, 0.6, 2);
  glow.position.copy(lid.position).addScaledVector(forward, -0.05).addScaledVector(up, 0.05);
  rig.attach(lid);
  rig.attach(glow);
  return glow;
}
const LAPTOP = "#3a3f4a";
const SCREEN_LIGHT = "#9fd8ff";
// Where the laptop is from its head (metres): ahead, and down.
const LAPTOP_AHEAD = 0.2;
const LAPTOP_DOWN = -0.28;
// How bright the screen's light on its face is.
export const SCREEN_GLOW = 0.06;
