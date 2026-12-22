import type { CourseTest, SharedTestDefinition } from "@matko/course/course-package";
import { isSharedTestDefinition } from "@matko/course/course-package-guards";
import type { GradeBand } from "@matko/course/grade-bands";
import {
  type CoursePackage,
  findCoursePackage,
  listCoursePackages,
  packageDirectoryCandidates,
  readLessonBody,
  readLessonDefinition,
  readSectionDefinitions,
  readSectionTestDefinition,
  requestedLocales,
} from "@matko/course/course-reader";
import { joinPath } from "@matko/course/course-files";
import { resolveLessonIdForTest, resolveTestIdForLesson } from "@matko/course/course-test-id";
import { resolveSharedTestForPlayer } from "@matko/course/exercise-kinds/registry";
import type { Locale } from "@matko/course/locale";

import { phoneCourseFiles as files } from "./course-files";
import { documentPath } from "./paths";

// The courses on the phone, read by @matko/course's reader (SLJ-187), the same
// code the desktop reads them with: which folder holds an imported course
// (release.json → versions/<v>/), its sections and lessons in their order,
// and texts in the student's language, else the course's own. Read-only: the
// phone never edits a course.

export type CourseSummary = { id: string; title: string; description: string };
// `testId`: the lesson's own test (test-<…>), when it has one with questions.
export type LessonRef = { id: string; title: string; testId?: string };
// A test that stands on its own in a section (section-test-<…>), after the
// section's lessons, as on the desktop.
export type TestRef = { id: string; title: string };
export type Section = { id: string; title: string; lessons: LessonRef[]; tests: TestRef[] };
export type Course = CourseSummary & { sections: Section[] };
export type Lesson = { title: string; markdown: string; testId?: string };
// A test to take: its questions in the student's language, and every test of
// the course for a final test that draws on the others (SLJ-136).
export type Test = { title: string; test: CourseTest; courseTests: CourseTest[]; courseGradeBands?: GradeBand[]; assetsPath: string };

type Localized = Partial<Record<Locale, { title?: string; description?: string } | undefined>>;

function coursesRoot(): string {
  return joinPath(documentPath(), "courses");
}

// The first of `locales` with a non-empty text, else `fallback`.
function pick(localized: Localized, locales: Locale[], field: "title" | "description", fallback: string): string {
  for (const locale of locales) {
    const value = localized[locale]?.[field];
    if (value) return value;
  }
  return fallback;
}

// A test file with at least one question, else null (missing, or a test the
// teacher hasn't filled yet: a student never sees an empty test).
async function readPlayableTest(packageDirectoryPath: string, sectionId: string, testId: string): Promise<SharedTestDefinition | null> {
  const text = await files.readText(joinPath(packageDirectoryPath, sectionId, `${testId}.json`)).catch(() => null);
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return isSharedTestDefinition(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function openCourse(courseId: string) {
  const courseRootPath = joinPath(coursesRoot(), courseId);
  return findCoursePackage(files, await packageDirectoryCandidates(files, courseRootPath));
}

export async function listCourses(language: Locale): Promise<CourseSummary[]> {
  const packages = await listCoursePackages(files, coursesRoot());
  return packages
    .map(({ manifest, courseRootPath }) => {
      const locales = requestedLocales(language, manifest.defaultLocale);
      return {
        // The folder's name: what the course's routes open it by.
        id: courseRootPath.slice(courseRootPath.lastIndexOf("/") + 1),
        title: pick(manifest.locales, locales, "title", manifest.id),
        description: pick(manifest.locales, locales, "description", ""),
      };
    })
    .sort((left, right) => left.title.localeCompare(right.title));
}

export async function readCourse(courseId: string, language: Locale): Promise<Course | null> {
  const coursePackage = await openCourse(courseId);
  if (!coursePackage) return null;
  const { manifest, packageDirectoryPath } = coursePackage;
  const locales = requestedLocales(language, manifest.defaultLocale);
  const sections = await readSectionDefinitions(files, coursePackage);

  return {
    id: courseId,
    title: pick(manifest.locales, locales, "title", manifest.id),
    description: pick(manifest.locales, locales, "description", ""),
    sections: await Promise.all(
      sections.map(async (section) => ({
        id: section.id,
        title: pick(section.locales, locales, "title", section.id),
        lessons: await Promise.all(
          section.lessonIds.map(async (lessonId) => {
            const lesson = await readLessonDefinition(files, packageDirectoryPath, section.id, lessonId);
            const testId = resolveTestIdForLesson(lessonId);
            const hasTest = (await readPlayableTest(packageDirectoryPath, section.id, testId)) !== null;
            return { id: lessonId, title: pick(lesson.locales, locales, "title", lessonId), ...(hasTest ? { testId } : {}) };
          }),
        ),
        tests: (
          await Promise.all(
            section.testIds.map(async (testId) => {
              if (!(await readPlayableTest(packageDirectoryPath, section.id, testId))) return null;
              const stored = await readSectionTestDefinition(files, packageDirectoryPath, section.id, testId).catch(() => null);
              return { id: testId, title: stored ? pick(stored.locales, locales, "title", testId) : testId };
            }),
          )
        ).filter((test): test is TestRef => test !== null),
      })),
    ),
  };
}

export async function readLesson(courseId: string, sectionId: string, lessonId: string, language: Locale): Promise<Lesson | null> {
  const coursePackage = await openCourse(courseId);
  if (!coursePackage) return null;
  const { manifest, packageDirectoryPath } = coursePackage;
  const locales = requestedLocales(language, manifest.defaultLocale);
  const definition = await readLessonDefinition(files, packageDirectoryPath, sectionId, lessonId).catch(() => null);
  if (!definition) return null;
  const testId = resolveTestIdForLesson(lessonId);
  const hasTest = (await readPlayableTest(packageDirectoryPath, sectionId, testId)) !== null;
  return {
    title: pick(definition.locales, locales, "title", lessonId),
    markdown: await readLessonBody(files, packageDirectoryPath, sectionId, lessonId, locales),
    ...(hasTest ? { testId } : {}),
  };
}

// Every test of the course with questions, in course order (each section's
// lesson tests, then its own tests), resolved to the student's language.
async function readCourseTests(courseId: string, coursePackage: CoursePackage, locales: Locale[]): Promise<{ sectionId: string; testId: string; test: CourseTest }[]> {
  const { packageDirectoryPath } = coursePackage;
  const sections = await readSectionDefinitions(files, coursePackage);
  const ids = sections.flatMap((section) => [
    ...section.lessonIds.map((lessonId) => ({ sectionId: section.id, testId: resolveTestIdForLesson(lessonId) })),
    ...section.testIds.map((testId) => ({ sectionId: section.id, testId })),
  ]);
  const tests = await Promise.all(
    ids.map(async ({ sectionId, testId }) => {
      const shared = await readPlayableTest(packageDirectoryPath, sectionId, testId);
      return shared ? { sectionId, testId, test: resolveSharedTestForPlayer(shared, locales, testId, courseId) } : null;
    }),
  );
  return tests.filter((test) => test !== null);
}

// A lesson's test (titled by its lesson) or a section's own test.
export async function readTest(courseId: string, sectionId: string, testId: string, language: Locale): Promise<Test | null> {
  const coursePackage = await openCourse(courseId);
  if (!coursePackage) return null;
  const { manifest, packageDirectoryPath } = coursePackage;
  const locales = requestedLocales(language, manifest.defaultLocale);
  const courseTests = await readCourseTests(courseId, coursePackage, locales);
  const own = courseTests.find((entry) => entry.sectionId === sectionId && entry.testId === testId);
  if (!own) return null;

  const isLessonTest = testId.startsWith("test-");
  const titled = isLessonTest
    ? await readLessonDefinition(files, packageDirectoryPath, sectionId, resolveLessonIdForTest(testId)).catch(() => null)
    : await readSectionTestDefinition(files, packageDirectoryPath, sectionId, testId).catch(() => null);

  return {
    title: titled ? pick(titled.locales, locales, "title", testId) : testId,
    test: own.test,
    courseTests: courseTests.map((entry) => entry.test),
    ...(manifest.gradeBands ? { courseGradeBands: manifest.gradeBands } : {}),
    assetsPath: joinPath(packageDirectoryPath, "assets"),
  };
}
