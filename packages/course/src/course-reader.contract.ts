import { describe, expect, it } from "vitest";

import type { CourseFiles } from "./course-files";
import {
  listCoursePackages,
  readLessonBody,
  readSectionDefinitions,
  readSectionIntro,
  readTestDefinition,
} from "./course-reader";

// What every device's `CourseFiles` must do for course reading to behave the
// same on it (SLJ-187): run by course-reader.test.ts against the in-memory
// files, and by each device's own test against its adapter
// (electron/node-course-files.test.ts; the phone's in SLJ-187 step 5).
//
// `setUp` puts the files (path relative to the courses folder → text) on the
// device and returns its `CourseFiles` and the courses folder's path.
export type SetUpCourseFiles = (contents: Record<string, string>) => Promise<{ files: CourseFiles; root: string }>;

function manifest(id: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    builtin: false,
    defaultLocale: "en",
    id,
    locales: { en: { description: "", title: `Course ${id}` }, sr: { description: "", title: `Kurs ${id}` } },
    slug: id,
    supportedLocales: ["en", "sr"],
    version: "1.0",
    ...extra,
  });
}

function section(id: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ id, locales: { en: { title: id } }, slug: id, ...extra });
}

function lesson(id: string) {
  return JSON.stringify({ id, locales: { en: { description: "", title: id } }, slug: id });
}

const exercise = {
  kind: "numeric",
  locales: { en: { prompt: "{{a}} + 1" } },
  solution: { formula: "a + 1", precision: 0 },
  tags: [],
  variables: { a: { max: 10, min: 1, type: "integer" } },
};

export function courseReaderContract(name: string, setUp: SetUpCourseFiles): void {
  describe(`course reading through ${name}`, () => {
    it("reports a missing file or folder as null", async () => {
      const { files, root } = await setUp({ "a/b.txt": "hi" });

      expect(await files.readText(`${root}/a/b.txt`)).toBe("hi");
      expect(await files.readText(`${root}/a/none.txt`)).toBeNull();
      expect(await files.readText(`${root}/none/b.txt`)).toBeNull();
      expect(await files.list(`${root}/none`)).toBeNull();
      expect(await files.list(`${root}/a`)).toEqual([{ kind: "file", name: "b.txt" }]);
    });

    it("lists the courses, skipping hidden folders and folders without a valid course", async () => {
      const { files, root } = await setUp({
        ".update-x/course.json": manifest("hidden"),
        "broken/course.json": "{ not json",
        "invalid/course.json": JSON.stringify({ id: "invalid" }),
        "one/course.json": manifest("one"),
        "two/draft/course.json": manifest("two", { status: "draft" }),
      });
      const ids = (await listCoursePackages(files, root)).map((coursePackage) => coursePackage.manifest.id).sort();

      expect(ids).toEqual(["one", "two"]);
    });

    it("reads draft/ first, then the version in use, then the root", async () => {
      const { files, root } = await setUp({
        "imported/course.json": manifest("imported", { version: "1.0" }),
        "imported/release.json": JSON.stringify({ publishedVersion: "2.0" }),
        "imported/versions/1.0/course.json": manifest("imported", { version: "1.0" }),
        "imported/versions/2.0/course.json": manifest("imported", { version: "2.0" }),
        "own/course.json": manifest("own", { version: "1.0" }),
        "own/draft/course.json": manifest("own", { status: "draft", version: "1.1" }),
        // Not a version number, so never a folder name.
        "unsafe/course.json": manifest("unsafe", { version: "1.0" }),
        "unsafe/release.json": JSON.stringify({ publishedVersion: "../own" }),
      });
      const found = Object.fromEntries(
        (await listCoursePackages(files, root)).map((coursePackage) => [
          coursePackage.manifest.id,
          coursePackage.packageDirectoryPath.slice(root.length + 1),
        ]),
      );

      expect(found).toEqual({ imported: "imported/versions/2.0", own: "own/draft", unsafe: "unsafe" });
    });

    it("orders sections, lessons and tests by their lists, then unlisted ones by their number", async () => {
      const { files, root } = await setUp({
        "c/course.json": manifest("c", { sectionIds: ["section-b-xxxx", "section-gone-zzzz"] }),
        "c/section-02-old/lesson-01-a.json": lesson("lesson-01-a"),
        "c/section-02-old/section.json": section("section-02-old"),
        "c/section-b-xxxx/lesson-02-b.json": lesson("lesson-02-b"),
        "c/section-b-xxxx/lesson-10-c.json": lesson("lesson-10-c"),
        "c/section-b-xxxx/lesson-z-yyyy.json": lesson("lesson-z-yyyy"),
        "c/section-b-xxxx/section-test-q-wwww.json": lesson("section-test-q-wwww"),
        "c/section-b-xxxx/section.json": section("section-b-xxxx", { lessonIds: ["lesson-z-yyyy"] }),
        "c/section-b-xxxx/test-02-b.json": JSON.stringify({ exercises: [exercise], template: "" }),
      });
      const [coursePackage] = await listCoursePackages(files, root);
      const sections = await readSectionDefinitions(files, coursePackage);

      expect(sections.map((item) => item.id)).toEqual(["section-b-xxxx", "section-02-old"]);
      expect(sections[0].lessonIds).toEqual(["lesson-z-yyyy", "lesson-02-b", "lesson-10-c"]);
      expect(sections[0].testIds).toEqual(["section-test-q-wwww"]);
    });

    it("refuses a published course with an empty section, but not a draft", async () => {
      const { files, root } = await setUp({
        "draft/draft/course.json": manifest("draft", { status: "draft" }),
        "draft/draft/section-01-a/section.json": section("section-01-a"),
        "published/course.json": manifest("published"),
        "published/section-01-a/section.json": section("section-01-a"),
      });
      const coursePackages = await listCoursePackages(files, root);
      const byId = (id: string) => coursePackages.find((coursePackage) => coursePackage.manifest.id === id)!;

      await expect(readSectionDefinitions(files, byId("published"))).rejects.toThrow(/does not contain any lessons/);
      expect(await readSectionDefinitions(files, byId("draft"))).toMatchObject([{ lessonIds: [], testIds: [] }]);
    });

    it("reads a lesson and an intro in the first language they're written in", async () => {
      const { files, root } = await setUp({
        "c/section-01-a/locales/en/intro.md": "Intro",
        "c/section-01-a/locales/en/lesson-01-a.md": "# English",
        "c/section-01-a/locales/sr/lesson-01-a.md": "# Srpski",
      });
      const course = `${root}/c`;

      expect(await readLessonBody(files, course, "section-01-a", "lesson-01-a", ["sr", "en"])).toBe("# Srpski");
      expect(await readLessonBody(files, course, "section-01-a", "lesson-01-a", ["sr-Cyrl", "en"])).toBe("# English");
      expect(await readLessonBody(files, course, "section-01-a", "lesson-09-none", ["en"])).toBe("");
      expect(await readSectionIntro(files, course, "section-01-a", ["sr", "en"])).toBe("Intro");
      expect(await readSectionIntro(files, course, "section-09-none", ["en"])).toBeNull();
    });

    it("refuses a test without exercises", async () => {
      const { files, root } = await setUp({
        "c/section-01-a/test-01-a.json": JSON.stringify({ exercises: [exercise], template: "" }),
        "c/section-01-a/test-02-b.json": JSON.stringify({ exercises: [], template: "" }),
      });
      const course = `${root}/c`;

      expect((await readTestDefinition(files, course, "section-01-a", "test-01-a")).exercises).toHaveLength(1);
      await expect(readTestDefinition(files, course, "section-01-a", "test-02-b")).rejects.toThrow(/Invalid/);
      await expect(readTestDefinition(files, course, "section-01-a", "test-03-c")).rejects.toThrow(/Missing/);
    });
  });
}
