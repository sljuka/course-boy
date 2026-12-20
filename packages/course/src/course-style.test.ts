import { describe, expect, it } from "vitest";

import { courseFontFamily, fontNameFromFilename, parseCourseStyle } from "./course-style";

describe("parseCourseStyle", () => {
  it("keeps a large first letter and a font in the course's assets", () => {
    expect(
      parseCourseStyle({
        firstLetter: "large",
        font: { file: "eb-garamond-0123456789abcdef.woff2", name: " EB Garamond ", use: ["text", "headings", "bogus"] },
      }),
    ).toEqual({
      firstLetter: "large",
      font: { file: "eb-garamond-0123456789abcdef.woff2", name: "EB Garamond", use: ["headings", "text"] },
    });
  });

  it("drops what it doesn't understand instead of failing", () => {
    expect(parseCourseStyle(undefined)).toBeNull();
    expect(parseCourseStyle("serif")).toBeNull();
    expect(parseCourseStyle({ firstLetter: "huge" })).toBeNull();
    // Not a font, or not a bare filename in assets/.
    expect(parseCourseStyle({ font: { file: "cat.png", name: "Cat", use: [] } })).toBeNull();
    expect(parseCourseStyle({ font: { file: "../secret.ttf", name: "x", use: [] } })).toBeNull();
    expect(parseCourseStyle({ firstLetter: "large", font: { file: "a/b.ttf" } })).toEqual({ firstLetter: "large" });
  });

  it("names a font by its file when it has no name", () => {
    expect(parseCourseStyle({ font: { file: "x-0123456789abcdef.otf" } })).toEqual({
      font: { file: "x-0123456789abcdef.otf", name: "x-0123456789abcdef.otf", use: [] },
    });
  });
});

describe("fontNameFromFilename", () => {
  it("reads the name from the usual file names", () => {
    expect(fontNameFromFilename("EBGaramond-VariableFont_wght.ttf")).toBe("EB Garamond");
    expect(fontNameFromFilename("CormorantGaramond-Regular.ttf")).toBe("Cormorant Garamond");
    expect(fontNameFromFilename("OldStandardTT-Regular.ttf")).toBe("Old Standard TT");
    expect(fontNameFromFilename("Monomakh-Regular.ttf")).toBe("Monomakh");
  });
});

describe("courseFontFamily", () => {
  it("is the course's own, and the file's", () => {
    expect(courseFontFamily("abcdefghijklmnop", "monomakh-regular-e96b1813f46aebb8.ttf")).toBe(
      "matko-course-abcdefghijklmnop-monomakh-regular-e96b1813f46aebb8-ttf",
    );
  });
});
