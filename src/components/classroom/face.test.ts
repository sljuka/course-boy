import { describe, expect, it } from "vitest";
import { Group, Mesh } from "three";

import { createFace } from "@/components/classroom/face";

// A body with a mouth: a mesh with the mouth's shapes, by index.
function bodyWithMouth() {
  const mouth = new Mesh();
  mouth.morphTargetDictionary = { frown: 4, grin: 1, oh: 3, smile: 0, talk: 2 };
  mouth.morphTargetInfluences = [0, 0, 0, 0, 0];
  const body = new Group();
  body.add(mouth);
  return { body, influences: mouth.morphTargetInfluences };
}

describe("createFace", () => {
  it("leaves a body without a face alone", () => {
    expect(createFace(new Group().add(new Mesh()))).toBeNull();
  });

  it("shows the expression at once when still", () => {
    const { body, influences } = bodyWithMouth();
    createFace(body)?.update(0, "grin", false);
    expect(influences).toEqual([0, 1, 0, 0, 0]);
  });

  it("eases from one expression to the next while moving", () => {
    const { body, influences } = bodyWithMouth();
    const face = createFace(body);
    face?.update(0, "smile", true);
    face?.update(0.05, "frown", true);
    expect(influences[4]).toBeGreaterThan(0);
    expect(influences[4]).toBeLessThan(1);
    expect(influences[0]).toBeGreaterThan(0);
    for (let t = 0.1; t < 0.6; t += 0.05) face?.update(t, "frown", true);
    expect(influences[4]).toBeCloseTo(1);
    expect(influences[0]).toBeCloseTo(0);
  });

  it("talks with a friendly mouth, held part open when still", () => {
    const { body, influences } = bodyWithMouth();
    createFace(body)?.update(0, "talk", false);
    expect(influences[2]).toBeCloseTo(0.3);
    expect(influences[0]).toBeCloseTo(0.4);
  });
});
