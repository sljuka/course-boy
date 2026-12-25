import { describe, expect, it } from "vitest";

import { createStructureId, slugForTitle } from "./course-order";

describe("createStructureId", () => {
  it("is the kind, the title's slug and a random part, with no number for its place", async () => {
    const id = await createStructureId("lesson", slugForTitle("Sabiranje do 100", "untitled-lesson"), async () => false);

    expect(id).toMatch(/^lesson-sabiranje-do-100-[a-z0-9]{4}$/);
  });

  it("tries again while the id is taken", async () => {
    const taken = new Set<string>();
    let tries = 0;
    const id = await createStructureId("section", "intro", async (candidate) => {
      tries += 1;
      if (tries < 3) {
        taken.add(candidate);
        return true;
      }
      return false;
    });

    expect(tries).toBe(3);
    expect(taken.has(id)).toBe(false);
  });

  it("keeps slugs short, and falls back for a title with no letters", () => {
    expect(slugForTitle("a".repeat(100), "x")).toHaveLength(40);
    expect(slugForTitle("???", "untitled-test")).toBe("untitled-test");
  });
});
