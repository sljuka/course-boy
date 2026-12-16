import {
  findCoursePackage,
  listCoursePackages,
  packageDirectoryCandidates,
  readLessonBody,
  readLessonDefinition,
  readSectionDefinitions,
  requestedLocales,
} from "@matko/course/course-reader";
import { joinPath } from "@matko/course/course-files";
import type { Locale } from "@matko/course/locale";

import { phoneCourseFiles as files } from "./course-files";
import { documentPath } from "./paths";

// The courses on the phone, read by @matko/course's reader (SLJ-187), the same
// code the desktop reads them with: which folder holds an imported course
// (release.json → versions/<v>/), its sections and lessons in their order,
// and texts in the student's language, else the course's own. Read-only: the
// phone never edits a course.

export type CourseSummary = { id: string; title: string; description: string };
export type LessonRef = { id: string; title: string };
export type Section = { id: string; title: string; lessons: LessonRef[] };
export type Course = CourseSummary & { sections: Section[] };
export type Lesson = { title: string; markdown: string };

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
            return { id: lessonId, title: pick(lesson.locales, locales, "title", lessonId) };
          }),
        ),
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
  return {
    title: pick(definition.locales, locales, "title", lessonId),
    markdown: await readLessonBody(files, packageDirectoryPath, sectionId, lessonId, locales),
  };
}
