import type { CourseManifest, SharedTestDefinition } from "./course-package";
import { joinPath, type CourseFiles } from "./course-files";
import { lessonFilePattern, orderIds, sectionDirectoryPattern, sectionTestFilePattern } from "./course-order";
import {
  isRawCourseManifest,
  isSharedLessonDefinition,
  isSharedTestDefinition,
  isStoredSectionDefinition,
  isStoredSectionTestDefinition,
  normalizeCourseManifest,
  type SharedLessonDefinition,
  type SharedSectionDefinition,
  type StoredSectionTestDefinition,
} from "./course-package-guards";
import { isCourseVersion } from "./course-versioning";
import type { Locale } from "./locale";

// Reading one course from disk, the same on every device (SLJ-187): which
// folder holds the course, its manifest, its sections, lessons and tests in
// their order, and a lesson's text in the reader's language. Through
// `CourseFiles`, so it doesn't know whose file system it is. The format is in
// docs/contracts.md.
//
// A course's folder (its root) holds:
// - draft/: the teacher's own course, what the editor and preview read;
// - versions/<v>/: the versions, and release.json naming the one in use
//   (`publishedVersion`): what a student reads (SLJ-40);
// - else the files at the root (the bundled course, and an imported course
//   from before versions/).

// The languages to read a text in, in order: the reader's, then the course's
// own (its default), without repeats.
export function requestedLocales(preferredLocale: Locale | undefined, defaultLocale: Locale): Locale[] {
  return [preferredLocale, defaultLocale].filter(
    (locale, index, locales): locale is Locale => Boolean(locale) && locales.indexOf(locale) === index,
  );
}

// A JSON file that must be there and must pass `guard`; throws otherwise.
export async function readJson<T>(
  files: CourseFiles,
  path: string,
  guard: (value: unknown) => value is T,
): Promise<T> {
  const text = await files.readText(path);

  if (text === null) {
    throw new Error(`Missing file ${path}`);
  }

  const value = JSON.parse(text) as unknown;

  if (!guard(value)) {
    throw new Error(`Invalid JSON structure in ${path}`);
  }

  return value;
}

// The version in use, from the root's release.json: null if there's none, or
// it isn't a real version number (it becomes a folder name).
export async function readPublishedVersion(files: CourseFiles, courseRootPath: string): Promise<string | null> {
  try {
    const text = await files.readText(joinPath(courseRootPath, "release.json"));
    const publishedVersion = text === null ? null : (JSON.parse(text) as { publishedVersion?: unknown }).publishedVersion;

    return isCourseVersion(publishedVersion) ? publishedVersion : null;
  } catch {
    return null;
  }
}

// Where a course's files may be, in the order they're preferred: draft/, the
// version in use, the root.
export async function packageDirectoryCandidates(files: CourseFiles, courseRootPath: string): Promise<string[]> {
  const publishedVersion = await readPublishedVersion(files, courseRootPath);

  return [
    joinPath(courseRootPath, "draft"),
    ...(publishedVersion ? [joinPath(courseRootPath, "versions", publishedVersion)] : []),
    courseRootPath,
  ];
}

// The folder's course.json, checked and with its defaults filled in; null if
// there's none or it isn't a valid manifest.
export async function readCourseManifest(
  files: CourseFiles,
  packageDirectoryPath: string,
): Promise<CourseManifest | null> {
  try {
    return normalizeCourseManifest(
      await readJson(files, joinPath(packageDirectoryPath, "course.json"), isRawCourseManifest),
    );
  } catch {
    return null;
  }
}

export type CoursePackage = { manifest: CourseManifest; packageDirectoryPath: string };

// The first of `candidates` holding a valid course.json.
export async function findCoursePackage(files: CourseFiles, candidates: string[]): Promise<CoursePackage | null> {
  for (const packageDirectoryPath of candidates) {
    const manifest = await readCourseManifest(files, packageDirectoryPath);

    if (manifest) {
      return { manifest, packageDirectoryPath };
    }
  }

  return null;
}

// The courses in a courses folder: each folder (but hidden ones, which are a
// download or an update being put together) with a course in it.
export async function listCoursePackages(
  files: CourseFiles,
  coursesRootPath: string,
): Promise<Array<CoursePackage & { courseRootPath: string }>> {
  const entries = (await files.list(coursesRootPath)) ?? [];
  const found = await Promise.all(
    entries
      .filter((entry) => entry.kind === "directory" && !entry.name.startsWith("."))
      .map(async (entry) => {
        const courseRootPath = joinPath(coursesRootPath, entry.name);
        const coursePackage = await findCoursePackage(files, await packageDirectoryCandidates(files, courseRootPath));

        return coursePackage ? { ...coursePackage, courseRootPath } : null;
      }),
  );

  return found.filter((coursePackage) => coursePackage !== null);
}

async function namesMatching(
  files: CourseFiles,
  directoryPath: string,
  kind: "directory" | "file",
  pattern: RegExp,
): Promise<string[]> {
  return ((await files.list(directoryPath)) ?? [])
    .filter((entry) => entry.kind === kind && pattern.test(entry.name))
    .map((entry) => entry.name.replace(/\.json$/, ""));
}

// A section's section.json with its lessons and tests in their order. A
// published section must have at least one of them; a draft may be empty.
export async function readSectionDefinition(
  files: CourseFiles,
  coursePackage: CoursePackage,
  sectionId: string,
): Promise<SharedSectionDefinition> {
  const sectionDirectoryPath = joinPath(coursePackage.packageDirectoryPath, sectionId);
  const storedSection = await readJson(files, joinPath(sectionDirectoryPath, "section.json"), isStoredSectionDefinition);
  const lessonIds = orderIds(
    storedSection.lessonIds,
    await namesMatching(files, sectionDirectoryPath, "file", lessonFilePattern),
  );
  const testIds = orderIds(
    storedSection.testIds,
    await namesMatching(files, sectionDirectoryPath, "file", sectionTestFilePattern),
  );

  if (lessonIds.length === 0 && testIds.length === 0 && coursePackage.manifest.status !== "draft") {
    throw new Error(`Section "${sectionId}" does not contain any lessons or tests`);
  }

  return { ...storedSection, lessonIds, testIds };
}

// The course's sections in their order. A published course must have at
// least one; a draft may have none.
export async function readSectionDefinitions(
  files: CourseFiles,
  coursePackage: CoursePackage,
): Promise<SharedSectionDefinition[]> {
  const { manifest, packageDirectoryPath } = coursePackage;

  if ((await files.list(packageDirectoryPath)) === null) {
    throw new Error(`Unable to read sections for course "${manifest.id}"`);
  }

  const sectionIds = await namesMatching(files, packageDirectoryPath, "directory", sectionDirectoryPattern);

  if (sectionIds.length === 0) {
    if (manifest.status === "draft") {
      return [];
    }

    throw new Error(`Course "${manifest.id}" does not contain any sections`);
  }

  return Promise.all(
    orderIds(manifest.sectionIds, sectionIds).map((sectionId) => readSectionDefinition(files, coursePackage, sectionId)),
  );
}

// A lesson's <lessonId>.json: its titles and descriptions, icon and template.
export function readLessonDefinition(
  files: CourseFiles,
  packageDirectoryPath: string,
  sectionId: string,
  lessonId: string,
): Promise<SharedLessonDefinition> {
  return readJson(files, joinPath(packageDirectoryPath, sectionId, `${lessonId}.json`), isSharedLessonDefinition);
}

// A test's exercises: a lesson's test (test-<…>.json) or a standalone test's
// file once it has any. Throws if the file is missing or has no exercises.
export function readTestDefinition(
  files: CourseFiles,
  packageDirectoryPath: string,
  sectionId: string,
  testId: string,
): Promise<SharedTestDefinition> {
  return readJson(files, joinPath(packageDirectoryPath, sectionId, `${testId}.json`), isSharedTestDefinition);
}

// A standalone test's section-test-<…>.json: its titles (and, when it has
// exercises, those too: check with `isSharedTestDefinition`).
export function readSectionTestDefinition(
  files: CourseFiles,
  packageDirectoryPath: string,
  sectionId: string,
  testId: string,
): Promise<StoredSectionTestDefinition> {
  return readJson(files, joinPath(packageDirectoryPath, sectionId, `${testId}.json`), isStoredSectionTestDefinition);
}


// The first of `locales` with the file locales/<locale>/<filename> in the
// section, or null.
async function readLocalizedText(
  files: CourseFiles,
  packageDirectoryPath: string,
  sectionId: string,
  filename: string,
  locales: Locale[],
): Promise<string | null> {
  for (const locale of locales) {
    const text = await files
      .readText(joinPath(packageDirectoryPath, sectionId, "locales", locale, filename))
      .catch(() => null);

    if (text !== null) {
      return text;
    }
  }

  return null;
}

// A lesson's text (markdown with block markers), in the first of `locales`
// it's written in; "" if none.
export async function readLessonBody(
  files: CourseFiles,
  packageDirectoryPath: string,
  sectionId: string,
  lessonId: string,
  locales: Locale[],
): Promise<string> {
  return (await readLocalizedText(files, packageDirectoryPath, sectionId, `${lessonId}.md`, locales)) ?? "";
}

// The section intro (SLJ-45): locales/<lang>/intro.md, the lesson body format.
export const SECTION_INTRO_FILENAME = "intro.md";

export function readSectionIntro(
  files: CourseFiles,
  packageDirectoryPath: string,
  sectionId: string,
  locales: Locale[],
): Promise<string | null> {
  return readLocalizedText(files, packageDirectoryPath, sectionId, SECTION_INTRO_FILENAME, locales);
}
