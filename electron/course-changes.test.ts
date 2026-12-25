import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resolveTestIdForLesson } from "@znamo/course/course-test-id";

import { computeChangedItemIds, computeCourseChanges, findMissingAssets } from "./course-changes";
import {
  createLocalCourseDraft,
  createLocalCourseLesson,
  createLocalCourseSection,
  createLocalCourseSectionTest,
  cutLocalCourseVersion,
  deleteLocalCourseLesson,
  deleteLocalCourseSection,
  ensureLocalCoursesRoot,
  removeLocalCourseSectionIntro,
  updateLocalCourseDraftMetadata,
  updateLocalCourseLessonContent,
  updateLocalCourseLessonTest,
  updateLocalCourseSection,
  updateLocalCourseSectionIntro,
  uploadCourseAssetFromBytes,
} from "./course-paths";

let userDataDir = "";

vi.mock("electron", () => ({
  app: { getName: () => "znamo", getPath: () => userDataDir },
  dialog: { showOpenDialog: vi.fn() },
}));

process.env.APP_ROOT = process.cwd();

beforeEach(async () => {
  userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), "znamo-course-changes-"));
});

afterEach(async () => {
  await fs.rm(userDataDir, { force: true, recursive: true });
});

// A course with one section and one lesson, cut once: the baseline.
async function seedCutCourse() {
  const { courseId } = await createLocalCourseDraft({
    defaultLocale: "en",
    locales: { en: { description: "", title: "Numbers" } },
    supportedLocales: ["en"],
  });
  const { sectionId } = await createLocalCourseSection({ courseId, title: "Basics" });
  const { lessonId } = await createLocalCourseLesson({ courseId, sectionId, title: "Addition" });
  const { version } = await cutLocalCourseVersion({ courseId, releaseType: "minor" });
  const courseRoot = path.join(await ensureLocalCoursesRoot(), courseId);

  return {
    changes: () =>
      computeCourseChanges(path.join(courseRoot, "draft"), path.join(courseRoot, "versions", version)),
    courseId,
    draftDir: path.join(courseRoot, "draft"),
    lessonId,
    sectionId,
  };
}

describe("computeCourseChanges", () => {
  it("is empty right after a cut, and before any version exists", async () => {
    const course = await seedCutCourse();

    expect(await course.changes()).toEqual([]);
    expect(await computeCourseChanges(course.draftDir, null)).toEqual([]);
  });

  it("doesn't call a section edited when only its list of lessons changed, and lists in course order", async () => {
    const course = await seedCutCourse();

    // "Zulu" after "Addition", and "Algebra" after "Basics": the course's order, not the names'.
    await createLocalCourseLesson({ courseId: course.courseId, sectionId: course.sectionId, title: "Zulu" });
    await createLocalCourseSection({ courseId: course.courseId, title: "Algebra" });
    await deleteLocalCourseLesson({ courseId: course.courseId, lessonId: course.lessonId, sectionId: course.sectionId });

    expect(await course.changes()).toEqual([
      { kind: "added", section: "Basics", target: "lesson", title: "Zulu" },
      // Removed ones come after the ones still there.
      { kind: "removed", section: "Basics", target: "lesson", title: "Addition" },
      { kind: "added", target: "section", title: "Algebra" },
    ]);
  });

  it("names added, edited and removed lessons and sections by their titles", async () => {
    const course = await seedCutCourse();

    await updateLocalCourseLessonContent({
      courseId: course.courseId,
      lessonId: course.lessonId,
      locales: { en: { body: "New text" } },
      sectionId: course.sectionId,
    });
    await createLocalCourseLesson({ courseId: course.courseId, sectionId: course.sectionId, title: "Subtraction" });
    await createLocalCourseSection({ courseId: course.courseId, title: "Fractions" });
    await updateLocalCourseSection({
      courseId: course.courseId,
      locales: { en: { description: "Start here", title: "Basics" } },
      sectionId: course.sectionId,
    });

    expect(await course.changes()).toEqual([
      { kind: "edited", target: "section", title: "Basics" },
      { kind: "edited", section: "Basics", target: "lesson", title: "Addition" },
      { kind: "added", section: "Basics", target: "lesson", title: "Subtraction" },
      { kind: "added", target: "section", title: "Fractions" },
    ]);

    await deleteLocalCourseLesson({
      courseId: course.courseId,
      lessonId: course.lessonId,
      sectionId: course.sectionId,
    });

    expect(await course.changes()).toContainEqual({
      kind: "removed",
      section: "Basics",
      target: "lesson",
      title: "Addition",
    });
  });

  // A standalone section test is `section-test-NN-slug.json`, unlike a lesson's
  // `test-NN-slug.json`; it was once missed, so adding an exercise to it
  // showed "No changes" while the draft badge (rightly) saw one.
  it("names added and edited standalone section tests", async () => {
    const course = await seedCutCourse();
    const { testId } = await createLocalCourseSectionTest({
      courseId: course.courseId,
      sectionId: course.sectionId,
      title: "Final quiz",
    });

    expect(await course.changes()).toEqual([
      { kind: "added", section: "Basics", target: "test", title: "Final quiz" },
    ]);

    await cutLocalCourseVersion({ courseId: course.courseId, releaseType: "minor" });
    const courseRoot = path.dirname(course.draftDir);
    const testFile = path.join(course.draftDir, (await fs.readdir(course.draftDir)).find((name) => name.startsWith("section-"))!, `${testId}.json`);
    const test = JSON.parse(await fs.readFile(testFile, "utf8"));
    await fs.writeFile(`${testFile}.tmp`, JSON.stringify({ ...test, exercises: [{ kind: "region-picker" }] }));
    await fs.rename(`${testFile}.tmp`, testFile);
    const newest = (await fs.readdir(path.join(courseRoot, "versions"))).sort().at(-1)!;

    expect(
      await computeCourseChanges(course.draftDir, path.join(courseRoot, "versions", newest)),
    ).toEqual([{ kind: "edited", section: "Basics", target: "test", title: "Final quiz" }]);
  });

  it("lists course-level edits and language changes", async () => {
    const course = await seedCutCourse();

    await updateLocalCourseDraftMetadata({
      contentRating: "mature-themes",
      courseId: course.courseId,
      defaultLocale: "en",
      descriptiveTags: [],
      locales: { en: { description: "All about numbers", title: "Numbers 2" }, sr: { description: "", title: "Brojevi" } },
      supportedLocales: ["en", "sr"],
    });

    expect(await course.changes()).toEqual([
      { field: "title", kind: "edited", target: "course" },
      { field: "description", kind: "edited", target: "course" },
      { kind: "added", locale: "sr", target: "language" },
      { field: "contentRating", kind: "edited", target: "course" },
    ]);
  });

  it("reports a new language as one change, not as a title or description edit", async () => {
    const course = await seedCutCourse();

    await updateLocalCourseDraftMetadata({
      contentRating: "all-ages",
      courseId: course.courseId,
      defaultLocale: "en",
      descriptiveTags: [],
      locales: { en: { description: "", title: "Numbers" }, sr: { description: "Opis", title: "Brojevi" } },
      supportedLocales: ["en", "sr"],
    });

    expect(await course.changes()).toEqual([{ kind: "added", locale: "sr", target: "language" }]);
  });

  // SLJ-135: the course's grade bands are kept highest first, kept when a
  // save doesn't send them, dropped by null (the defaults), refused when
  // invalid, and listed as one change.
  it("stores grade bands, keeps them when not sent, and lists them as one change", async () => {
    const course = await seedCutCourse();
    const save = (gradeBands?: unknown) =>
      updateLocalCourseDraftMetadata({
        contentRating: "all-ages",
        courseId: course.courseId,
        defaultLocale: "en",
        descriptiveTags: [],
        locales: { en: { description: "", title: "Numbers" } },
        supportedLocales: ["en"],
        ...(gradeBands === undefined ? {} : { gradeBands: gradeBands as never }),
      });
    const stored = async () =>
      JSON.parse(await fs.readFile(path.join(course.draftDir, "course.json"), "utf8")).gradeBands;

    await save([
      { color: "blue", min: 0 },
      { color: "gold", min: 90 },
    ]);
    expect(await stored()).toEqual([
      { color: "gold", min: 90 },
      { color: "blue", min: 0 },
    ]);
    await save();
    expect(await stored()).toHaveLength(2);
    expect(await course.changes()).toEqual([{ field: "gradeBands", kind: "edited", target: "course" }]);

    await expect(save([{ color: "pink", min: 50 }])).rejects.toThrow("Invalid grade bands");
    await save(null);
    expect(await stored()).toBeUndefined();
  });

  // SLJ-258: how lessons look is kept when a save doesn't send it, written
  // only as far as the app understands it, dropped by null, and one change.
  it("stores the lesson style, keeps it when not sent, and lists it as one change", async () => {
    const course = await seedCutCourse();
    const save = (style?: unknown) =>
      updateLocalCourseDraftMetadata({
        contentRating: "all-ages",
        courseId: course.courseId,
        defaultLocale: "en",
        descriptiveTags: [],
        locales: { en: { description: "", title: "Numbers" } },
        supportedLocales: ["en"],
        ...(style === undefined ? {} : { style: style as never }),
      });
    const stored = async () =>
      JSON.parse(await fs.readFile(path.join(course.draftDir, "course.json"), "utf8")).style;

    await save({
      firstLetter: "large",
      font: { file: "serif-0123456789abcdef.woff2", name: "Serif", use: ["periods", "headings", "sparkles"] },
      sparkles: true,
    });
    expect(await stored()).toEqual({
      firstLetter: "large",
      font: { file: "serif-0123456789abcdef.woff2", name: "Serif", use: ["headings", "periods"] },
    });
    await save();
    expect((await stored()).firstLetter).toBe("large");
    expect(await course.changes()).toEqual([{ field: "style", kind: "edited", target: "course" }]);

    await save(null);
    expect(await stored()).toBeUndefined();
  });

  // SLJ-37: mnemonics live in each language's metadata; saving keeps only
  // valid rows, keeps them across saves that don't send them, and a change is
  // its own entry when cutting a version.
  it("stores valid mnemonics, keeps them when not sent, and lists them as one change", async () => {
    const course = await seedCutCourse();
    const save = (mnemonics?: unknown) =>
      updateLocalCourseDraftMetadata({
        contentRating: "all-ages",
        courseId: course.courseId,
        defaultLocale: "en",
        descriptiveTags: [],
        locales: {
          en: {
            description: "",
            title: "Numbers",
            ...(mnemonics === undefined ? {} : { mnemonics: mnemonics as never }),
          },
        },
        supportedLocales: ["en"],
      });
    const stored = async () =>
      JSON.parse(await fs.readFile(path.join(course.draftDir, "course.json"), "utf8")).locales.en.mnemonics;

    await save([
      { aliases: ["sevens", ""], mnemonic: " 7️⃣🎲 ", showFirst: 2, term: " Seven " },
      { mnemonic: "", term: "half typed" },
    ]);
    expect(await stored()).toEqual([{ aliases: ["sevens"], mnemonic: "7️⃣🎲", showFirst: 2, term: "Seven" }]);
    expect(await course.changes()).toEqual([{ field: "mnemonics", kind: "edited", target: "course" }]);

    await save();
    expect(await stored()).toHaveLength(1);

    await save([]);
    expect(await stored()).toBeUndefined();
    expect(await course.changes()).toEqual([]);
  });

  it("counts files added to the content", async () => {
    const course = await seedCutCourse();
    const { path: filename } = await uploadCourseAssetFromBytes({
      courseId: course.courseId,
      data: new TextEncoder().encode("<svg/>").buffer,
      filename: "diagram.svg",
      kind: "image",
    });

    await updateLocalCourseLessonContent({
      courseId: course.courseId,
      lessonId: course.lessonId,
      locales: { en: { body: `![Diagram](${filename})` } },
      sectionId: course.sectionId,
    });

    expect(await course.changes()).toContainEqual({ count: 1, kind: "added", target: "files" });
  });
});

describe("section intro changes (SLJ-45)", () => {
  it("names an intro added, edited and removed, not as a section edit", async () => {
    const course = await seedCutCourse();
    const writeIntro = (body: string) =>
      updateLocalCourseSectionIntro({ courseId: course.courseId, locales: { en: { body } }, sectionId: course.sectionId });

    await writeIntro("[znamo-block]: <> (markdown)\nWelcome.");
    expect(await course.changes()).toEqual([{ kind: "added", section: "Basics", target: "section-intro" }]);

    // Committed, then edited.
    await cutLocalCourseVersion({ courseId: course.courseId, releaseType: "minor" });
    const courseRoot = path.join(await ensureLocalCoursesRoot(), course.courseId);
    const changesSince = (version: string) =>
      computeCourseChanges(path.join(courseRoot, "draft"), path.join(courseRoot, "versions", version));
    await writeIntro("[znamo-block]: <> (markdown)\nWelcome back.");
    expect(await changesSince("0.3")).toEqual([{ kind: "edited", section: "Basics", target: "section-intro" }]);

    await removeLocalCourseSectionIntro({ courseId: course.courseId, sectionId: course.sectionId });
    expect(await changesSince("0.3")).toEqual([{ kind: "removed", section: "Basics", target: "section-intro" }]);
  });

  it("says a missing file is used in the section's intro", async () => {
    const course = await seedCutCourse();

    await updateLocalCourseSectionIntro({
      courseId: course.courseId,
      locales: { en: { body: "![Gone](diagram-0123456789abcdef.svg)" } },
      sectionId: course.sectionId,
    });

    expect(await findMissingAssets(course.draftDir)).toEqual([
      { filename: "diagram-0123456789abcdef.svg", location: { section: "Basics", target: "section-intro" } },
    ]);
  });
});

describe("findMissingAssets", () => {
  it("reports a referenced file that isn't in assets/, with where it's used", async () => {
    const course = await seedCutCourse();

    expect(await findMissingAssets(course.draftDir)).toEqual([]);

    await updateLocalCourseLessonContent({
      courseId: course.courseId,
      lessonId: course.lessonId,
      locales: { en: { body: "![Gone](diagram-0123456789abcdef.svg)" } },
      sectionId: course.sectionId,
    });

    expect(await findMissingAssets(course.draftDir)).toEqual([
      {
        filename: "diagram-0123456789abcdef.svg",
        location: { section: "Basics", target: "lesson", title: "Addition" },
      },
    ]);
  });
});

// SLJ-56: an exercise's image or video is referenced from its test's JSON by
// bare filename, like any other asset, so committing keeps it and the
// missing-files check sees it, with no code of its own.
describe("exercise media", () => {
  function testWithMedia(assetFilename: string) {
    return {
      exercises: [
        {
          kind: "numeric" as const,
          locales: { en: { mediaAlt: "Three apples", prompt: "How many apples?" } },
          media: { assetFilename, kind: "image" as const },
          solution: { formula: "3", precision: 0 },
          tags: [],
          variables: {},
        },
      ],
      template: "default",
    };
  }

  it("keeps the file when a version is committed, and reports it when it's missing", async () => {
    const course = await seedCutCourse();
    const { path: filename } = await uploadCourseAssetFromBytes({
      courseId: course.courseId,
      data: new TextEncoder().encode("not really a png").buffer,
      filename: "apples.png",
      kind: "image",
    });

    await updateLocalCourseLessonTest({
      courseId: course.courseId,
      lessonId: course.lessonId,
      sectionId: course.sectionId,
      test: testWithMedia(filename),
    });
    const { version } = await cutLocalCourseVersion({ courseId: course.courseId, releaseType: "minor" });

    await expect(fs.access(path.join(path.dirname(course.draftDir), "versions", version, "assets", filename))).resolves.toBeUndefined();
    await expect(fs.access(path.join(course.draftDir, "assets", filename))).resolves.toBeUndefined();
    expect(await findMissingAssets(course.draftDir)).toEqual([]);

    await updateLocalCourseLessonTest({
      courseId: course.courseId,
      lessonId: course.lessonId,
      sectionId: course.sectionId,
      test: testWithMedia("gone-0123456789abcdef.png"),
    });

    expect(await findMissingAssets(course.draftDir)).toEqual([
      { filename: "gone-0123456789abcdef.png", location: { section: "Basics", target: "test", title: "Addition" } },
    ]);
  });

  it("refuses to save media that names a path instead of a course file", async () => {
    const course = await seedCutCourse();

    await expect(
      updateLocalCourseLessonTest({
        courseId: course.courseId,
        lessonId: course.lessonId,
        sectionId: course.sectionId,
        test: testWithMedia("../../secret.png"),
      }),
    ).rejects.toThrow("Test data is invalid");
  });
});

describe("computeChangedItemIds (SLJ-157)", () => {
  async function seedWithVersionPath() {
    const course = await seedCutCourse();
    const courseRoot = path.dirname(course.draftDir);
    const newestVersion = async () =>
      path.join(courseRoot, "versions", (await fs.readdir(path.join(courseRoot, "versions"))).sort().at(-1)!);

    return { ...course, changedIds: async () => computeChangedItemIds(course.draftDir, await newestVersion()) };
  }

  it("marks nothing right after a cut, and before any version exists", async () => {
    const course = await seedWithVersionPath();
    const none = {
      course: false,
      courseChangedInside: false,
      lessonIds: [],
      sectionIds: [],
      sectionIdsChangedInside: [],
      testIds: [],
    };

    expect(await course.changedIds()).toEqual(none);
    expect(await computeChangedItemIds(course.draftDir, null)).toEqual(none);
  });

  it("names edited and added items by id, and not a section whose only change is a new lesson", async () => {
    const course = await seedWithVersionPath();

    await updateLocalCourseLessonContent({
      courseId: course.courseId,
      lessonId: course.lessonId,
      locales: { en: { body: "New text" } },
      sectionId: course.sectionId,
    });
    const { lessonId: secondId } = await createLocalCourseLesson({
      courseId: course.courseId,
      sectionId: course.sectionId,
      title: "Subtraction",
    });
    const { sectionId: newSectionId } = await createLocalCourseSection({ courseId: course.courseId, title: "Fractions" });
    // Same title as the edited lesson: told apart by id.
    const { lessonId: newSectionLessonId } = await createLocalCourseLesson({
      courseId: course.courseId,
      sectionId: newSectionId,
      title: "Addition",
    });
    const { testId } = await createLocalCourseSectionTest({
      courseId: course.courseId,
      sectionId: course.sectionId,
      title: "Final quiz",
    });

    expect(await course.changedIds()).toEqual({
      course: false,
      // A new section changes the course's list of sections.
      courseChangedInside: true,
      lessonIds: [course.lessonId, secondId, newSectionLessonId].sort(),
      sectionIds: [newSectionId],
      // Lessons and a test added: the section's lists changed.
      sectionIdsChangedInside: [course.sectionId],
      testIds: [testId],
    });
  });

  it("marks a section for its own edits and its intro, and the course for its own", async () => {
    const course = await seedWithVersionPath();

    await updateLocalCourseSectionIntro({
      courseId: course.courseId,
      locales: { en: { body: "[znamo-block]: <> (markdown)\nWelcome." } },
      sectionId: course.sectionId,
    });
    expect((await course.changedIds()).sectionIds).toEqual([course.sectionId]);

    await cutLocalCourseVersion({ courseId: course.courseId, releaseType: "minor" });
    await updateLocalCourseSection({
      courseId: course.courseId,
      locales: { en: { description: "Start here", title: "Basics" } },
      sectionId: course.sectionId,
    });
    await updateLocalCourseDraftMetadata({
      contentRating: "all-ages",
      courseId: course.courseId,
      defaultLocale: "en",
      descriptiveTags: [],
      locales: { en: { description: "All about numbers", title: "Numbers" } },
      supportedLocales: ["en"],
    });

    expect(await course.changedIds()).toEqual({
      course: true,
      courseChangedInside: false,
      lessonIds: [],
      sectionIds: [course.sectionId],
      sectionIdsChangedInside: [],
      testIds: [],
    });
  });

  it("doesn't look at media: a new file marks nothing", async () => {
    const course = await seedWithVersionPath();

    await uploadCourseAssetFromBytes({
      courseId: course.courseId,
      data: new TextEncoder().encode("<svg/>").buffer,
      filename: "diagram.svg",
      kind: "image",
    });

    expect(await course.changedIds()).toMatchObject({ course: false, lessonIds: [], sectionIds: [], testIds: [] });
  });

  it("marks the section when a lesson is removed or its lessons are reordered, and the course for a section", async () => {
    const course = await seedWithVersionPath();
    await createLocalCourseLesson({ courseId: course.courseId, sectionId: course.sectionId, title: "Subtraction" });
    const { sectionId: otherSectionId } = await createLocalCourseSection({ courseId: course.courseId, title: "Fractions" });
    await createLocalCourseLesson({ courseId: course.courseId, sectionId: otherSectionId, title: "Halves" });
    await cutLocalCourseVersion({ courseId: course.courseId, releaseType: "minor" });

    await deleteLocalCourseLesson({ courseId: course.courseId, lessonId: course.lessonId, sectionId: course.sectionId });
    expect(await course.changedIds()).toMatchObject({
      courseChangedInside: false,
      lessonIds: [],
      sectionIds: [],
      sectionIdsChangedInside: [course.sectionId],
    });

    // Committed, then reordered (by hand: the app has no reorder yet).
    await createLocalCourseLesson({ courseId: course.courseId, sectionId: course.sectionId, title: "Addition" });
    await cutLocalCourseVersion({ courseId: course.courseId, releaseType: "minor" });
    const sectionFile = path.join(course.draftDir, course.sectionId, "section.json");
    const section = JSON.parse(await fs.readFile(sectionFile, "utf8"));
    const versionsDir = path.join(path.dirname(course.draftDir), "versions");
    const newest = (await fs.readdir(versionsDir)).sort().at(-1)!;
    const committed = JSON.parse(await fs.readFile(path.join(versionsDir, newest, course.sectionId, "section.json"), "utf8"));
    expect(committed.lessonIds).toHaveLength(2);
    // Written as the app writes (a new file renamed into place): the cut
    // hard-links unchanged files, so writing in place would change the version too.
    const writeSection = async (json: unknown) => {
      await fs.writeFile(`${sectionFile}.tmp`, JSON.stringify(json));
      await fs.rename(`${sectionFile}.tmp`, sectionFile);
    };
    await writeSection({ ...section, lessonIds: [...committed.lessonIds].reverse() });
    expect(await course.changedIds()).toMatchObject({
      lessonIds: [],
      sectionIds: [],
      sectionIdsChangedInside: [course.sectionId],
    });

    // A section removed: the course.
    await writeSection(committed);
    await deleteLocalCourseSection({ courseId: course.courseId, sectionId: otherSectionId });
    expect(await course.changedIds()).toMatchObject({
      courseChangedInside: true,
      sectionIds: [],
      sectionIdsChangedInside: [],
    });
  });

  it("ignores an autosave's file in flight", async () => {
    const course = await seedWithVersionPath();
    const sectionDir = path.join(course.draftDir, course.sectionId);

    await fs.writeFile(path.join(sectionDir, "section.json.tmp-1-2"), "{}");
    await fs.writeFile(path.join(sectionDir, `${course.lessonId}.json.tmp-1-2`), "{}");

    expect(await course.changedIds()).toMatchObject({ lessonIds: [], sectionIds: [], sectionIdsChangedInside: [] });
  });

  it("marks a lesson's test by its test id", async () => {
    const course = await seedWithVersionPath();
    const testId = resolveTestIdForLesson(course.lessonId);
    const sectionDir = path.join(course.draftDir, (await fs.readdir(course.draftDir)).find((name) => name.startsWith("section-"))!);

    await fs.writeFile(path.join(sectionDir, `${testId}.json`), JSON.stringify({ exercises: [], id: testId }));

    expect((await course.changedIds()).testIds).toEqual([testId]);
  });
});
