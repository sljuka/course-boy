import { describe, expect, it } from "vitest";

import { resolveReduceMotion } from "@/lib/reduced-motion";

describe("resolveReduceMotion", () => {
  it("follows the computer's setting until the person chooses", () => {
    expect(resolveReduceMotion(undefined, true)).toBe(true);
    expect(resolveReduceMotion(undefined, false)).toBe(false);
  });

  it("lets the person's choice win either way", () => {
    expect(resolveReduceMotion(false, true)).toBe(false);
    expect(resolveReduceMotion(true, false)).toBe(true);
  });
});
