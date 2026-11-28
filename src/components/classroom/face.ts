import type { Mesh, Object3D } from "three";

// A character's face, for the bodies made with one (the generated girl): eyes
// and a mouth as their own meshes, with shapes (morph targets) made in
// Blender. The eyes have "blink"; the mouth rests neutral, with "smile",
// "grin", "talk" (open, as on a syllable), "oh" and "frown". Each frame the
// face blinks now and then and eases towards an expression; a body without
// these shapes is left as it is.

export type Expression = "neutral" | "smile" | "grin" | "talk" | "oh" | "frown";

const MOUTH_SHAPES = ["smile", "grin", "talk", "oh", "frown"] as const;
type MouthShape = (typeof MOUTH_SHAPES)[number];
const EXPRESSIONS: Expression[] = ["neutral", "smile", "grin", "talk", "oh", "frown"];

// Where one shape's weight is written: a mesh's morph target, by its index.
type Slot = { index: number; influences: number[] };

// A blink: how long it takes (s), and the shortest and longest wait between
// two (s).
const BLINK_SECONDS = 0.14;
const BLINK_WAIT = [2, 6] as const;
// How long the face takes to change expression (s).
const EXPRESSION_SECONDS = 0.15;
// Talking, the mouth opens and closes about this often (per second).
const SYLLABLES = 2.6;

export type Face = {
  // Poses the face at `t` (scene time, s). Still (Reduce motion), the eyes
  // stay open and the mouth holds the expression.
  update: (t: number, expression: Expression, moving: boolean) => void;
};

export function createFace(model: Object3D): Face | null {
  const slots = new Map<string, Slot[]>();
  model.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
    for (const [name, index] of Object.entries(mesh.morphTargetDictionary)) {
      slots.set(name, [...(slots.get(name) ?? []), { index, influences: mesh.morphTargetInfluences }]);
    }
  });
  if (!slots.has("blink") && !MOUTH_SHAPES.some((shape) => slots.has(shape))) return null;

  const write = (name: string, weight: number) => {
    for (const { index, influences } of slots.get(name) ?? []) influences[index] = weight;
  };
  // How much of each expression shows (0–1, adding up to 1), eased.
  const mix = new Map<Expression, number>(EXPRESSIONS.map((expression) => [expression, expression === "smile" ? 1 : 0]));
  let nextBlink: number | null = null;
  let last = 0;

  return {
    update(t, expression, moving) {
      const dt = Math.min(Math.max(t - last, 0), 0.1);
      last = t;
      // Towards the expression: it grows, the others fade.
      const step = moving ? dt / EXPRESSION_SECONDS : 1;
      for (const each of EXPRESSIONS) {
        const now = mix.get(each) ?? 0;
        mix.set(each, each === expression ? Math.min(1, now + step) : Math.max(0, now - step));
      }
      const total = [...mix.values()].reduce((sum, weight) => sum + weight, 0) || 1;
      const weights: Record<MouthShape, number> = { frown: 0, grin: 0, oh: 0, smile: 0, talk: 0 };
      for (const [each, amount] of mix) {
        const share = amount / total;
        if (each === "neutral") continue;
        if (each === "talk") {
          // Talking: a friendly mouth, opening on syllables.
          weights.talk += share * (moving ? talking(t) : 0.3);
          weights.smile += share * 0.4;
        } else weights[each] += share;
      }
      for (const shape of MOUTH_SHAPES) write(shape, weights[shape]);
      const blinking = moving ? blink(t) : 0;
      write("blink", blinking);
    },
  };

  // How far closed the eyes are at `t` (0–1): a blink now and then, every
  // BLINK_WAIT apart.
  function blink(t: number) {
    const wait = () => BLINK_WAIT[0] + Math.random() * (BLINK_WAIT[1] - BLINK_WAIT[0]);
    // First, and after the scene's clock started over, the first blink is a
    // wait away.
    if (nextBlink === null || nextBlink - t > BLINK_WAIT[1]) nextBlink = t + wait();
    const since = t - nextBlink;
    if (since < 0) return 0;
    if (since > BLINK_SECONDS) {
      nextBlink = t + wait();
      return 0;
    }
    return Math.sin((Math.PI * since) / BLINK_SECONDS);
  }
}

// How far open the mouth is while talking (0–1): syllables at an uneven
// pace, with short pauses between phrases.
function talking(t: number) {
  const syllable = 0.5 - 0.5 * Math.cos(2 * Math.PI * SYLLABLES * t + 0.8 * Math.sin(1.3 * t));
  const phrase = Math.min(1, Math.max(0, (Math.sin(0.9 * t) + 0.6) / 0.4));
  return 0.15 + 0.85 * syllable * phrase;
}
