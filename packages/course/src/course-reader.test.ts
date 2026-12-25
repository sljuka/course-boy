import { describe, expect, it } from "vitest";

import { joinPath, memoryCourseFiles } from "./course-files";
import { courseReaderContract } from "./course-reader.contract";
import { requestedLocales } from "./course-reader";

courseReaderContract("files in memory", async (contents) => ({
  files: memoryCourseFiles(
    Object.fromEntries(Object.entries(contents).map(([path, text]) => [`/courses/${path}`, text])),
  ),
  root: "/courses",
}));

describe("joinPath", () => {
  it("joins with one slash, keeping a leading one", () => {
    expect(joinPath("/courses/", "c", "draft/")).toBe("/courses/c/draft");
    expect(joinPath("C:\\data\\courses", "c")).toBe("C:\\data\\courses/c");
  });
});

describe("requestedLocales", () => {
  it("is the reader's language, then the course's, without repeats", () => {
    expect(requestedLocales("sr", "en")).toEqual(["sr", "en"]);
    expect(requestedLocales("en", "en")).toEqual(["en"]);
    expect(requestedLocales(undefined, "en")).toEqual(["en"]);
  });
});
