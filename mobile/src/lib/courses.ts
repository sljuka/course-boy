import { Directory, File, Paths } from "expo-file-system";

import { orderIds } from "./order-ids";

// Copy of the desktop's course reading (manifest, release.json, sections and
// lessons in order), to be replaced by @matko/course (SLJ-187).
//
// Reads imported courses from the phone's courses/ folder, in the package
// format the desktop writes (docs/contracts.md): an imported course's files
// are in versions/<v>/ (named by release.json's publishedVersion), else in
// the course's own folder. Read-only: the phone never edits a course.

export type CourseSummary = { id: string; title: string; description: string };
export type LessonRef = { id: string; title: string };
export type Section = { id: string; title: string; lessons: LessonRef[] };
export type Course = CourseSummary & { locale: string; sections: Section[] };
export type Lesson = { title: string; markdown: string };

type Localized = { locales?: Record<string, { title?: string; description?: string } | undefined> };

const SECTION_FOLDER = /^section-[a-z0-9-]+$/;
const LESSON_FILE = /^lesson-[a-z0-9-]+\.json$/;

function readJson<T>(file: File): T {
  return JSON.parse(file.textSync()) as T;
}

function coursesFolder(): Directory {
  return new Directory(Paths.document, "courses");
}

// The folder holding the course's files: the published version's, if any.
function courseBase(courseId: string): Directory {
  const course = new Directory(coursesFolder(), courseId);
  const release = new File(course, "release.json");
  const version = release.exists ? readJson<{ publishedVersion?: string }>(release).publishedVersion : undefined;
  return version ? new Directory(course, "versions", version) : course;
}

type Manifest = Localized & { defaultLocale: string; sectionIds?: unknown };

function readManifest(courseId: string): Manifest | null {
  const file = new File(courseBase(courseId), "course.json");
  return file.exists ? readJson<Manifest>(file) : null;
}

function text(item: Localized, locale: string, field: "title" | "description", fallback: string): string {
  return item.locales?.[locale]?.[field] ?? fallback;
}

export function listCourses(): CourseSummary[] {
  const folder = coursesFolder();
  if (!folder.exists) return [];
  return folder
    .list()
    .filter((entry): entry is Directory => entry instanceof Directory)
    .flatMap((entry) => {
      const manifest = readManifest(entry.name);
      if (!manifest) return [];
      const locale = manifest.defaultLocale;
      return [{ id: entry.name, title: text(manifest, locale, "title", entry.name), description: text(manifest, locale, "description", "") }];
    })
    .sort((left, right) => left.title.localeCompare(right.title));
}

export function readCourse(courseId: string): Course | null {
  const manifest = readManifest(courseId);
  if (!manifest) return null;
  const locale = manifest.defaultLocale;
  const base = courseBase(courseId);
  const sectionFolders = base
    .list()
    .filter((entry): entry is Directory => entry instanceof Directory && SECTION_FOLDER.test(entry.name))
    .map((entry) => entry.name);

  const sections = orderIds(manifest.sectionIds, sectionFolders).map((sectionId): Section => {
    const folder = new Directory(base, sectionId);
    const section = readJson<Localized & { lessonIds?: unknown }>(new File(folder, "section.json"));
    const lessonIds = folder
      .list()
      .filter((entry): entry is File => entry instanceof File && LESSON_FILE.test(entry.name))
      .map((entry) => entry.name.replace(/\.json$/, ""));
    const lessons = orderIds(section.lessonIds, lessonIds).map((lessonId) => ({
      id: lessonId,
      title: text(readJson<Localized>(new File(folder, `${lessonId}.json`)), locale, "title", lessonId),
    }));
    return { id: sectionId, title: text(section, locale, "title", sectionId), lessons };
  });

  return {
    id: courseId,
    title: text(manifest, locale, "title", courseId),
    description: text(manifest, locale, "description", ""),
    locale,
    sections,
  };
}

export function readLesson(courseId: string, sectionId: string, lessonId: string): Lesson | null {
  const manifest = readManifest(courseId);
  if (!manifest) return null;
  const locale = manifest.defaultLocale;
  const folder = new Directory(courseBase(courseId), sectionId);
  const meta = new File(folder, `${lessonId}.json`);
  if (!meta.exists) return null;
  const body = new File(folder, "locales", locale, `${lessonId}.md`);
  return {
    title: text(readJson<Localized>(meta), locale, "title", lessonId),
    markdown: body.exists ? body.textSync() : "",
  };
}
