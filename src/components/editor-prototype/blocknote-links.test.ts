import { describe, expect, it } from "vitest";
import { VALID_LINK_PROTOCOLS } from "@blocknote/core/extensions";

import { blockNoteLinkOptions, repairAppLinks } from "@/components/editor-prototype/blocknote-links";

describe("app links in BlockNote", () => {
  it("keeps BlockNote's link field from putting https:// in front of them", () => {
    expect(VALID_LINK_PROTOCOLS).toContain("znamo");
    expect(blockNoteLinkOptions.isValidLink("znamo://lesson/lesson-01")).toBe(true);
  });

  it("mends links the link field broke, and leaves web links alone", () => {
    expect(repairAppLinks("[Pauze](https://znamo://lesson/lesson-pauze-8oty)")).toBe(
      "[Pauze](znamo://lesson/lesson-pauze-8oty)",
    );
    expect(repairAppLinks("[A](HTTP://znamo://course/abc) [B](https://example.com/znamo://x)")).toBe(
      "[A](znamo://course/abc) [B](https://example.com/znamo://x)",
    );
  });
});
