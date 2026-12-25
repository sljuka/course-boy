import fs from "node:fs/promises";
import path from "node:path";

import { parseCourseStyle } from "@znamo/course/course-style";
import type {
  CourseTest,
  CourseDistribution,
  CourseLesson,
  CourseSectionPreview,
  CourseSectionTest,
  CourseDetails,
  CourseDiskUsage,
  CourseManifest,
  CoursePreviewItem,
  CourseSummary,
  CourseVersionBadge,
  CourseVersionHistory,
  CourseVersionHistoryEntry,
  LessonPreview,
  LocalizedCourseMetadata,
  SharedTestDefinition,
} from "@znamo/course/course-package";
import { resolveTestIdForLesson } from "@znamo/course/course-test-id";
import type { Locale } from "../src/lib/i18n";
import { publishersFromSource, type CoursePublisher } from "@znamo/course/publishers";
import {
  compareCourseVersions,
  parseCourseVersion,
  type CourseVersionReleaseType,
} from "@znamo/course/course-versioning";
import {
  findMostRecentSnapshot,
  readVersionFileHashes,
  hashFileContents,
  isBundledSeedCourseId,
  listFilesRecursively,
} from "./course-paths";
import { readChangelog } from "./course-changes";
import { createReferencedFilesFilter, getCourseAssetUsage } from "./course-asset-usage";
import { isValidCourseId } from "@znamo/course/course-id";
import { resolveSharedTestForPlayer } from "@znamo/course/exercise-kinds/registry";
import { promptGaps, titleGaps, writtenLocales } from "@znamo/course/course-gaps";
import {
  isCourseVersionReleaseType,
  isRawCourseManifest,
  isSharedTestDefinition,
  normalizeCourseManifest,
  type SharedLessonDefinition,
  type SharedSectionDefinition,
  type StoredSectionTestDefinition,
} from "@znamo/course/course-package-guards";
import {
  listCoursePackages,
  packageDirectoryCandidates,
  readJson,
  readLessonBody,
  readLessonDefinition,
  readSectionDefinitions,
  readSectionIntro,
  SECTION_INTRO_FILENAME,
  readSectionTestDefinition,
  readTestDefinition,
  requestedLocales as localesToRead,
} from "@znamo/course/course-reader";
import { nodeCourseFiles } from "./node-course-files";

type CourseRecord = {
  courseRootPath: string;
  distribution: CourseDistribution;
  manifest: CourseManifest;
  packageDirectoryPath: string;
};

const allowedIconExtensions = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);
const iconMimeTypes: Record<string, string> = {
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

// Whose course this is on this device, from the folder layout alone (see
// `CourseDistribution`). Never read from course.json: a package's own claim
// would travel with every copy and be wrong everywhere but its author's machine
// (an imported course used to arrive saying "local" and land in My courses).
export function resolveCourseDistribution(
  courseId: string,
  courseRootPath: string,
  packageDirectoryPath: string,
): CourseDistribution {
  if (packageDirectoryPath === path.join(courseRootPath, "draft")) {
    return "local";
  }

  // The built-in course is "bundled" while it's the copy shipped with the app
  // (at its root); once installed as a published course (versions/, SLJ-115)
  // it's imported like any other, and `isBuiltIn` says it's the built-in one.
  return isBundledSeedCourseId(courseId) && packageDirectoryPath === courseRootPath ? "bundled" : "imported";
}

// Where a course's readable package is, in order of preference:
// - draft/ (the teacher's own course: what the editor and preview read),
// - versions/<release.json's publishedVersion>/ (an imported course, SLJ-40;
//   the teacher's own courses have a draft/, so never get here),
// - the root (the bundled seed, and an imported course not migrated yet).
export async function resolvePackageDirectoryCandidates(courseRootPath: string): Promise<string[]> {
  return (await packageDirectoryCandidates(nodeCourseFiles, courseRootPath)).map((candidate) => path.normalize(candidate));
}

// Hidden folders are never courses: they're a download or an update still
// being put together (`.import-staging-*`, `.recover-*`, `.update-*`),
// holding a course.json of their own (see `listCoursePackages`).
async function listCourseRecords(rootDirectoryPath: string): Promise<CourseRecord[]> {
  const coursePackages = await listCoursePackages(nodeCourseFiles, rootDirectoryPath);

  return coursePackages.map((coursePackage) => {
    // The reader joins with "/"; Windows paths are compared with "\".
    const courseRootPath = path.normalize(coursePackage.courseRootPath);
    const packageDirectoryPath = path.normalize(coursePackage.packageDirectoryPath);

    return {
      courseRootPath,
      distribution: resolveCourseDistribution(coursePackage.manifest.id, courseRootPath, packageDirectoryPath),
      manifest: coursePackage.manifest,
      packageDirectoryPath,
    };
  });
}

async function readLocalizedCourseMetadata(
  courseRecord: CourseRecord,
  preferredLocale?: Locale,
): Promise<LocalizedCourseMetadata> {
  const requestedLocales = localesToRead(preferredLocale, courseRecord.manifest.defaultLocale);

  for (const locale of requestedLocales) {
    const metadata = courseRecord.manifest.locales[locale];

    if (metadata) {
      return metadata;
    }
  }

  throw new Error(
    `Missing localized metadata for course "${courseRecord.manifest.id}"`,
  );
}

function readSharedLessonDefinition(
  courseRecord: CourseRecord,
  sectionId: string,
  lessonId: string,
): Promise<SharedLessonDefinition> {
  return readLessonDefinition(nodeCourseFiles, courseRecord.packageDirectoryPath, sectionId, lessonId);
}

function readSharedTestDefinition(
  courseRecord: CourseRecord,
  sectionId: string,
  testId: string,
): Promise<SharedTestDefinition> {
  return readTestDefinition(nodeCourseFiles, courseRecord.packageDirectoryPath, sectionId, testId);
}

function readSharedSectionTestDefinition(
  courseRecord: CourseRecord,
  sectionId: string,
  testId: string,
): Promise<StoredSectionTestDefinition> {
  return readSectionTestDefinition(nodeCourseFiles, courseRecord.packageDirectoryPath, sectionId, testId);
}

async function readCourseSectionTest(
  courseRecord: CourseRecord,
  sectionId: string,
  testId: string,
  preferredLocale?: Locale,
): Promise<CourseSectionTest> {
  const sharedSectionTest = await readSharedSectionTestDefinition(
    courseRecord,
    sectionId,
    testId,
  );
  const requestedLocales = localesToRead(preferredLocale, courseRecord.manifest.defaultLocale);
  // An empty title is a missing translation: fall back like a missing one.
  const matchedLocale = requestedLocales.find(
    (locale) => sharedSectionTest.locales[locale]?.title?.trim(),
  );
  const preview: LessonPreview = matchedLocale
    ? {
        description: sharedSectionTest.locales[matchedLocale].description,
        id: testId,
        iconUrl: null,
        title: sharedSectionTest.locales[matchedLocale].title,
      }
    : {
        description: "",
        id: testId,
        iconUrl: null,
        title: sharedSectionTest.slug.replace(/-/g, " "),
      };

  // The same file carries both the standalone test's identity (validated
  // above) and its content once the author has saved at least one exercise —
  // `isSharedTestDefinition` only checks for the content fields, so it's safe
  // to probe the same already-read object a second time.
  const test = isSharedTestDefinition(sharedSectionTest)
    ? resolveSharedTestForPlayer(sharedSectionTest, requestedLocales, testId, courseRecord.manifest.id)
    : null;

  const checked = writtenLocales(courseRecord.manifest.supportedLocales, courseRecord.manifest.serbianScript);
  const gaps = [
    ...titleGaps(sharedSectionTest.locales, checked),
    ...(isSharedTestDefinition(sharedSectionTest) ? promptGaps(sharedSectionTest.exercises, checked) : []),
  ];

  return { ...preview, gaps, locales: sharedSectionTest.locales, test };
}

async function readLessonPreview(
  courseRecord: CourseRecord,
  sectionId: string,
  lessonId: string,
  preferredLocale?: Locale,
): Promise<LessonPreview> {
  const sharedLesson = await readSharedLessonDefinition(courseRecord, sectionId, lessonId);
  const requestedLocales = localesToRead(preferredLocale, courseRecord.manifest.defaultLocale);

  for (const locale of requestedLocales) {
    const lessonMetadata = sharedLesson.locales[locale];
    // An empty title is a missing translation: try the next language.
    if (lessonMetadata?.title?.trim()) {
      return {
        description: lessonMetadata.description,
        id: lessonId,
        iconUrl: await resolveLessonIconUrl(courseRecord, sharedLesson.icon),
        title: lessonMetadata.title,
      };
    }
  }

  return {
    description: "",
    id: lessonId,
    iconUrl: await resolveLessonIconUrl(courseRecord, sharedLesson.icon),
    title: sharedLesson.slug.replace(/-/g, " "),
  };
}

function readLocalizedLessonBody(
  courseRecord: CourseRecord,
  sectionId: string,
  lessonId: string,
  preferredLocale?: Locale,
): Promise<string> {
  return readLessonBody(
    nodeCourseFiles,
    courseRecord.packageDirectoryPath,
    sectionId,
    lessonId,
    localesToRead(preferredLocale, courseRecord.manifest.defaultLocale),
  );
}

async function readLessonTest(
  courseRecord: CourseRecord,
  sectionId: string,
  testId: string,
  preferredLocale?: Locale,
): Promise<CourseTest | null> {
  const sharedTest = await readSharedTestDefinition(courseRecord, sectionId, testId);
  const requestedLocales = localesToRead(preferredLocale, courseRecord.manifest.defaultLocale);

  // `sharedTest` passed `isSharedTestDefinition` to get here, so every
  // exercise's kind is always resolvable — `resolveSharedTestForPlayer`
  // throwing here would mean that validation gate has a bug.
  return resolveSharedTestForPlayer(sharedTest, requestedLocales, testId, courseRecord.manifest.id);
}

async function readCourseLesson(
  courseRecord: CourseRecord,
  sectionId: string,
  lessonId: string,
  preferredLocale?: Locale,
): Promise<CourseLesson> {
  const preview = await readLessonPreview(courseRecord, sectionId, lessonId, preferredLocale);
  const testId = resolveTestIdForLesson(lessonId);
  const [body, test, sharedLesson, sharedTest] = await Promise.all([
    readLocalizedLessonBody(courseRecord, sectionId, lessonId, preferredLocale),
    readLessonTest(courseRecord, sectionId, testId, preferredLocale).catch(() => null),
    readSharedLessonDefinition(courseRecord, sectionId, lessonId).catch(() => null),
    readSharedTestDefinition(courseRecord, sectionId, testId).catch(() => null),
  ]);
  const checked = writtenLocales(courseRecord.manifest.supportedLocales, courseRecord.manifest.serbianScript);

  return {
    ...preview,
    body,
    gaps: titleGaps(sharedLesson?.locales, checked),
    locales: sharedLesson?.locales,
    test,
    testGaps: sharedTest ? promptGaps(sharedTest.exercises, checked) : [],
  };
}

async function resolveLessonIconUrl(
  courseRecord: CourseRecord,
  relativeIconPath?: string,
): Promise<string | null> {
  if (!relativeIconPath) {
    return null;
  }

  const normalizedIconPath = path.normalize(relativeIconPath);
  const resolvedIconPath = path.resolve(
    courseRecord.packageDirectoryPath,
    normalizedIconPath,
  );
  const relativeToCourseRoot = path.relative(
    courseRecord.packageDirectoryPath,
    resolvedIconPath,
  );

  if (
    relativeToCourseRoot.startsWith("..") ||
    path.isAbsolute(relativeToCourseRoot) ||
    !allowedIconExtensions.has(path.extname(resolvedIconPath).toLowerCase())
  ) {
    return null;
  }

  try {
    const extension = path.extname(resolvedIconPath).toLowerCase();
    const mimeType = iconMimeTypes[extension];

    if (!mimeType) {
      return null;
    }

    const fileContents = await fs.readFile(resolvedIconPath);
    return `data:${mimeType};base64,${fileContents.toString("base64")}`;
  } catch {
    return null;
  }
}

async function readLessonPreviews(
  courseRecord: CourseRecord,
  sections: SharedSectionDefinition[],
  preferredLocale?: Locale,
): Promise<LessonPreview[]> {
  return Promise.all(
    sections
      .flatMap((section) =>
        section.lessonIds.map((lessonId) => ({
          lessonId,
          sectionId: section.id,
        })),
      )
      .slice(0, 6)
      .map(({ lessonId, sectionId }) =>
        readLessonPreview(courseRecord, sectionId, lessonId, preferredLocale),
      ),
  );
}

async function hasLessonTest(
  courseRecord: CourseRecord,
  sectionId: string,
  lessonId: string,
): Promise<boolean> {
  const testId = resolveTestIdForLesson(lessonId);

  try {
    await fs.access(
      path.join(courseRecord.packageDirectoryPath, sectionId, `${testId}.json`),
    );
    return true;
  } catch {
    return false;
  }
}

async function readCoursePreviewItems(
  courseRecord: CourseRecord,
  sections: SharedSectionDefinition[],
  preferredLocale?: Locale,
): Promise<CoursePreviewItem[]> {
  const previewItems = await Promise.all([
    ...sections.flatMap((section) =>
      section.lessonIds.map(async (lessonId) => {
        const [lessonPreview, lessonHasTest] = await Promise.all([
          readLessonPreview(courseRecord, section.id, lessonId, preferredLocale),
          hasLessonTest(courseRecord, section.id, lessonId),
        ]);

        return [
          {
            ...lessonPreview,
            kind: "lesson" as const,
          },
          ...(lessonHasTest
            ? [
                {
                  iconUrl: null,
                  id: resolveTestIdForLesson(lessonId),
                  kind: "test" as const,
                  title: resolveTestIdForLesson(lessonId),
                },
              ]
            : []),
        ];
      }),
    ),
    ...sections.flatMap((section) =>
      section.testIds.map(async (testId) => {
        const sectionTest = await readCourseSectionTest(
          courseRecord,
          section.id,
          testId,
          preferredLocale,
        );

        return [
          {
            iconUrl: sectionTest.iconUrl,
            id: sectionTest.id,
            kind: "test" as const,
            title: sectionTest.title,
          },
        ];
      }),
    ),
  ]);

  return previewItems.flat();
}

// How many of a course's lessons and tests a course card previews.
const PREVIEW_ITEM_LIMIT = 6;

function formatSectionTitle(sectionSlug: string): string {
  return sectionSlug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function readLocalizedSectionIntro(
  courseRecord: CourseRecord,
  sectionId: string,
  preferredLocale?: Locale,
): Promise<string | null> {
  return readSectionIntro(
    nodeCourseFiles,
    courseRecord.packageDirectoryPath,
    sectionId,
    localesToRead(preferredLocale, courseRecord.manifest.defaultLocale),
  );
}

// Your own course: whether any committed version (versions/<v>/) has an intro
// for this section, in any language.
async function isSectionIntroInCommittedVersion(courseRecord: CourseRecord, sectionId: string): Promise<boolean> {
  const versionsPath = path.join(courseRecord.courseRootPath, "versions");
  const versions = await fs.readdir(versionsPath).catch(() => [] as string[]);

  for (const version of versions) {
    const localesPath = path.join(versionsPath, version, sectionId, "locales");
    const locales = await fs.readdir(localesPath).catch(() => [] as string[]);

    for (const locale of locales) {
      const exists = await fs
        .access(path.join(localesPath, locale, SECTION_INTRO_FILENAME))
        .then(() => true, () => false);
      if (exists) return true;
    }
  }

  return false;
}

async function readCourseSections(
  courseRecord: CourseRecord,
  sections: SharedSectionDefinition[],
  preferredLocale?: Locale,
): Promise<CourseSectionPreview[]> {
  return Promise.all(
    sections.map(async (section) => {
      const requestedLocales = localesToRead(preferredLocale, courseRecord.manifest.defaultLocale);
      // An empty title is a missing translation: fall back like a missing one.
      const localizedSectionMetadata =
        requestedLocales
          .map((locale) => section.locales[locale])
          .find((metadata) => Boolean(metadata?.title?.trim())) ?? null;

      return {
        description: localizedSectionMetadata?.description,
        gaps: titleGaps(
          section.locales,
          writtenLocales(courseRecord.manifest.supportedLocales, courseRecord.manifest.serbianScript),
        ),
        id: section.id,
        intro: await readLocalizedSectionIntro(courseRecord, section.id, preferredLocale),
        ...(courseRecord.distribution === "local"
          ? { introInCommittedVersion: await isSectionIntroInCommittedVersion(courseRecord, section.id) }
          : {}),
        lessons: await Promise.all(
          section.lessonIds.map((lessonId) =>
            readCourseLesson(courseRecord, section.id, lessonId, preferredLocale),
          ),
        ),
        locales: section.locales,
        tests: await Promise.all(
          section.testIds.map((testId) =>
            readCourseSectionTest(courseRecord, section.id, testId, preferredLocale),
          ),
        ),
        title: localizedSectionMetadata?.title ?? formatSectionTitle(section.slug),
      };
    }),
  );
}

async function readCourseLessonIds(
  sections: SharedSectionDefinition[],
): Promise<string[]> {
  return [...new Set(sections.flatMap((section) => section.lessonIds))];
}

function readSharedSectionDefinitions(courseRecord: CourseRecord): Promise<SharedSectionDefinition[]> {
  return readSectionDefinitions(nodeCourseFiles, courseRecord);
}

async function hashDirectoryContents(
  directoryPath: string,
  includeFile: (relativePath: string) => boolean,
): Promise<Record<string, string>> {
  const filePaths = await listFilesRecursively(directoryPath);
  const entries = await Promise.all(
    filePaths
      .map((filePath) => [filePath, path.relative(directoryPath, filePath)] as const)
      .filter(([, relativePath]) => includeFile(relativePath))
      .map(async ([filePath, relativePath]) => {
        return [relativePath, await hashFileContents(filePath)] as const;
      }),
  );

  return Object.fromEntries(entries);
}

// Excluded from the draft-vs-cut-version file-hash comparison:
// `version-meta.json` and `changelog.json` only exist inside
// `versions/<x.y>/`, never in `draft/`; `course.json` is compared separately by
// `areManifestContentsEqual`, because it mixes content (titles, languages,
// tags) with bookkeeping every draft write or cut changes.
const VERSION_BADGE_COMPARISON_EXCLUDED_FILES = new Set([
  "changelog.json",
  "course.json",
  "version-meta.json",
]);

// course.json fields that record *when* or *which version*, not what the
// course says. `updatedAt` changes on every draft write; the others change on
// cut, revert or publish.
const MANIFEST_BOOKKEEPING_FIELDS = new Set(["status", "updatedAt", "version", "versionInfo"]);

// Serializes a manifest without its bookkeeping fields, with keys sorted at
// every level so key order never counts as a difference.
function serializeManifestContent(value: unknown): string {
  const normalize = (node: unknown, isRoot: boolean): unknown => {
    if (Array.isArray(node)) {
      return node.map((item) => normalize(item, false));
    }

    if (node && typeof node === "object") {
      return Object.fromEntries(
        Object.entries(node as Record<string, unknown>)
          .filter(([key]) => !(isRoot && MANIFEST_BOOKKEEPING_FIELDS.has(key)))
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, child]) => [key, normalize(child, false)]),
      );
    }

    return node;
  };

  return JSON.stringify(normalize(value, true));
}

async function areManifestContentsEqual(
  leftDirectoryPath: string,
  rightDirectoryPath: string,
): Promise<boolean> {
  const readManifest = async (directoryPath: string) =>
    JSON.parse(await fs.readFile(path.join(directoryPath, "course.json"), "utf8")) as unknown;

  return (
    serializeManifestContent(await readManifest(leftDirectoryPath)) ===
    serializeManifestContent(await readManifest(rightDirectoryPath))
  );
}

function areFileHashesEqual(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const leftKeys = Object.keys(left).filter(
    (key) => !VERSION_BADGE_COMPARISON_EXCLUDED_FILES.has(key),
  );
  const rightKeys = Object.keys(right).filter(
    (key) => !VERSION_BADGE_COMPARISON_EXCLUDED_FILES.has(key),
  );

  return (
    leftKeys.length === rightKeys.length && leftKeys.every((key) => left[key] === right[key])
  );
}

/**
 * A "local" course's badge reflects whether its draft has diverged from the
 * last cut version — see `CourseVersionBadge` in packages/course/src/course-package.ts.
 * A "bundled" course (no draft/ to diverge) is always at its version.
 */
async function computeCourseVersionBadge(courseRecord: CourseRecord): Promise<CourseVersionBadge> {
  const draftDirectoryPath = path.join(courseRecord.courseRootPath, "draft");

  if (courseRecord.packageDirectoryPath !== draftDirectoryPath) {
    return { kind: "version", version: courseRecord.manifest.version };
  }

  const versionsDirectoryPath = path.join(courseRecord.courseRootPath, "versions");
  const mostRecentSnapshot = await findMostRecentSnapshot(versionsDirectoryPath);

  if (!mostRecentSnapshot) {
    return { kind: "draft" };
  }

  return (await isDraftSameAsVersion(draftDirectoryPath, mostRecentSnapshot))
    ? { kind: "version", version: courseRecord.manifest.version }
    : { kind: "draft" };
}

// Whether the draft's content equals a cut version's: the same files a cut
// would copy (unreferenced assets are left out of versions, so they must not
// count as a draft change either), and the same course.json content.
async function isDraftSameAsVersion(
  draftDirectoryPath: string,
  version: { directoryPath: string; fileHashes: Record<string, string> },
): Promise<boolean> {
  const draftAssetUsage = await getCourseAssetUsage(draftDirectoryPath);
  const draftFileHashes = await hashDirectoryContents(
    draftDirectoryPath,
    createReferencedFilesFilter(draftAssetUsage),
  );

  return (
    areFileHashesEqual(draftFileHashes, version.fileHashes) &&
    (await areManifestContentsEqual(draftDirectoryPath, version.directoryPath))
  );
}

// Who an imported course says published it (its source.json, next to the
// course.json it's read from); none for one without it (the built-in course
// before it's published).
async function readPublishedBy(packageDirectoryPath: string): Promise<CoursePublisher[]> {
  try {
    return publishersFromSource(JSON.parse(await fs.readFile(path.join(packageDirectoryPath, "source.json"), "utf8")));
  } catch {
    return [];
  }
}

async function toCourseSummary(
  courseRecord: CourseRecord,
  localizedCourseMetadata: LocalizedCourseMetadata,
  lessonPreviews: LessonPreview[],
  // Every lesson and test, in order: the first few are previewed, all of
  // them are the steps the student's progress counts (SLJ-50).
  items: CoursePreviewItem[],
): Promise<CourseSummary> {
  return {
    contentRating: courseRecord.manifest.contentRating,
    defaultLocale: courseRecord.manifest.defaultLocale,
    descriptiveTags: courseRecord.manifest.descriptiveTags ?? [],
    description: localizedCourseMetadata.description,
    distribution: courseRecord.distribution,
    id: courseRecord.manifest.id,
    isBuiltIn: courseRecord.distribution !== "local" && isBundledSeedCourseId(courseRecord.manifest.id),
    lessonPreviews,
    previewItems: items.slice(0, PREVIEW_ITEM_LIMIT),
    stepIds: items.map((item) => item.id),
    lastCutAt:
      courseRecord.distribution === "local" ? await readLastCutAt(courseRecord.courseRootPath) : null,
    publishedVersion:
      courseRecord.distribution === "local"
        ? (await readCourseReleaseState(courseRecord.courseRootPath)).publishedVersion
        : null,
    publishedBy: courseRecord.distribution === "local" ? [] : await readPublishedBy(courseRecord.packageDirectoryPath),
    status: courseRecord.manifest.status,
    supportedLocales: courseRecord.manifest.supportedLocales,
    title: localizedCourseMetadata.title,
    updatedAt: courseRecord.manifest.updatedAt ?? null,
    versionBadge: await computeCourseVersionBadge(courseRecord),
    version: courseRecord.manifest.version,
  };
}

export async function listCourses(
  rootDirectoryPath: string,
  preferredLocale?: Locale,
): Promise<CourseSummary[]> {
  const courseRecords = await listCourseRecords(rootDirectoryPath);

  const courseSummaries = await Promise.all(
    courseRecords.map(async (courseRecord) => {
      const localizedCourseMetadata = await readLocalizedCourseMetadata(
        courseRecord,
        preferredLocale,
      );
      const sections = await readSharedSectionDefinitions(courseRecord);
      const lessonPreviews = await readLessonPreviews(courseRecord, sections, preferredLocale);
      const previewItems = await readCoursePreviewItems(
        courseRecord,
        sections,
        preferredLocale,
      );

      return toCourseSummary(
        courseRecord,
        localizedCourseMetadata,
        lessonPreviews,
        previewItems,
      );
    }),
  );

  return courseSummaries.sort((leftCourse, rightCourse) =>
    leftCourse.id.localeCompare(rightCourse.id),
  );
}

export async function getCourseDetails(
  rootDirectoryPath: string,
  courseId: string,
  preferredLocale?: Locale,
): Promise<CourseDetails | null> {
  const courseRecords = await listCourseRecords(rootDirectoryPath);
  const courseRecord =
    courseRecords.find((record) => record.manifest.id === courseId) ?? null;

  if (!courseRecord) {
    return null;
  }

  const localizedCourseMetadata = await readLocalizedCourseMetadata(
    courseRecord,
    preferredLocale,
  );
  const sharedSections = await readSharedSectionDefinitions(courseRecord);
  const sectionIds = sharedSections.map((section) => section.id);
  const lessonIds = await readCourseLessonIds(sharedSections);
  const sections = await readCourseSections(courseRecord, sharedSections, preferredLocale);
  const previewItems = await readCoursePreviewItems(
    courseRecord,
    sharedSections,
    preferredLocale,
  );

  return {
    ...(await toCourseSummary(
      courseRecord,
      localizedCourseMetadata,
      sections.flatMap((section) =>
        section.lessons.map(({ body: _body, test: _test, ...preview }) => preview),
      ),
      previewItems,
    )),
    builtin: courseRecord.manifest.builtin,
    courseIndex: courseRecord.manifest.courseIndex !== false,
    createdAt: courseRecord.manifest.createdAt ?? null,
    entrySectionId: sectionIds[0] ?? null,
    gradeBands: courseRecord.manifest.gradeBands ?? null,
    lessonIds,
    locales: courseRecord.manifest.locales,
    sections,
    sectionIds,
    serbianScript: courseRecord.manifest.serbianScript ?? null,
    slug: courseRecord.manifest.slug,
    style: parseCourseStyle(courseRecord.manifest.style),
    versionCutAt: await readVersionCutAt(courseRecord),
  };
}

// An imported course is read from the version in use (versions/<v>/), which
// carries its author's version-meta.json; your own course's newest version.
async function readVersionCutAt(courseRecord: CourseRecord): Promise<string | null> {
  if (courseRecord.distribution === "imported") {
    return (await readCourseVersionMeta(courseRecord.packageDirectoryPath)).cutAt || null;
  }

  return courseRecord.distribution === "local" ? readLastCutAt(courseRecord.courseRootPath) : null;
}

type CourseReleaseState = {
  everPublishedVersions: string[];
  publishedAt: string | null;
  publishedVersion: string | null;
};

type CourseVersionMeta = {
  cutAt: string;
  releaseType: CourseVersionReleaseType;
};

async function readCourseReleaseState(
  courseRootPath: string,
): Promise<CourseReleaseState> {
  try {
    const fileContents = await fs.readFile(
      path.join(courseRootPath, "release.json"),
      "utf8",
    );
    const parsed = JSON.parse(fileContents) as Partial<CourseReleaseState>;

    return {
      everPublishedVersions: Array.isArray(parsed.everPublishedVersions)
        ? parsed.everPublishedVersions.filter(
            (version): version is string => typeof version === "string",
          )
        : [],
      publishedAt: typeof parsed.publishedAt === "string" ? parsed.publishedAt : null,
      publishedVersion:
        typeof parsed.publishedVersion === "string" ? parsed.publishedVersion : null,
    };
  } catch {
    return { everPublishedVersions: [], publishedAt: null, publishedVersion: null };
  }
}

// When the newest cut version was cut, or null if there is none.
async function readLastCutAt(courseRootPath: string): Promise<string | null> {
  const newest = await findMostRecentSnapshot(path.join(courseRootPath, "versions"));

  if (!newest) {
    return null;
  }

  return (await readCourseVersionMeta(newest.directoryPath)).cutAt || null;
}

async function readCourseVersionMeta(
  versionDirectoryPath: string,
): Promise<CourseVersionMeta> {
  try {
    const fileContents = await fs.readFile(
      path.join(versionDirectoryPath, "version-meta.json"),
      "utf8",
    );
    const parsed = JSON.parse(fileContents) as Partial<CourseVersionMeta>;

    return {
      cutAt: typeof parsed.cutAt === "string" ? parsed.cutAt : "",
      releaseType: isCourseVersionReleaseType(parsed.releaseType)
        ? parsed.releaseType
        : "minor",
    };
  } catch {
    return { cutAt: "", releaseType: "minor" };
  }
}

/**
 * Applies the same structural rules `readSharedSectionDefinitions` already
 * enforces for a non-draft package (at least one section, each section has
 * at least one lesson or test) to an arbitrary directory —
 * used as a cut-time gate so an immutable version snapshot is never created
 * from an incomplete draft. Does not read or write `status` on disk; the
 * override here is purely in-memory, to reuse the existing validation path.
 */
export async function assertCoursePackageIsPublishable(
  packageDirectoryPath: string,
): Promise<void> {
  const rawManifest = await readJson(
    nodeCourseFiles,
    path.join(packageDirectoryPath, "course.json"),
    isRawCourseManifest,
  );
  const manifest = normalizeCourseManifest(rawManifest);

  // A version being cut (the caller is always the author, hence "local");
  // only its sections are read here.
  await readSharedSectionDefinitions({
    courseRootPath: packageDirectoryPath,
    distribution: "local",
    manifest: { ...manifest, status: "published" },
    packageDirectoryPath,
  });
}

export async function getCourseVersionHistory(
  rootDirectoryPath: string,
  courseId: string,
): Promise<CourseVersionHistory | null> {
  if (!isValidCourseId(courseId)) {
    return null;
  }

  const courseRootPath = path.resolve(rootDirectoryPath, courseId);
  const relativeToRoot = path.relative(rootDirectoryPath, courseRootPath);

  if (relativeToRoot.startsWith("..") || path.isAbsolute(relativeToRoot)) {
    return null;
  }

  let draftManifest: CourseManifest;

  try {
    const rawManifest = await readJson(
      nodeCourseFiles,
      path.join(courseRootPath, "draft", "course.json"),
      isRawCourseManifest,
    );
    draftManifest = normalizeCourseManifest(rawManifest);
  } catch {
    return null;
  }

  const versionsDirectoryPath = path.join(courseRootPath, "versions");
  let versionDirectoryNames: string[] = [];

  try {
    const directoryEntries = await fs.readdir(versionsDirectoryPath, {
      withFileTypes: true,
    });
    versionDirectoryNames = directoryEntries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    versionDirectoryNames = [];
  }

  const releaseState = await readCourseReleaseState(courseRootPath);

  const versionEntries: CourseVersionHistoryEntry[] = await Promise.all(
    versionDirectoryNames.map(async (versionName) => {
      const meta = await readCourseVersionMeta(
        path.join(versionsDirectoryPath, versionName),
      );

      return {
        cutAt: meta.cutAt,
        isCurrentlyPublished: releaseState.publishedVersion === versionName,
        isEverPublished: releaseState.everPublishedVersions.includes(versionName),
        releaseType: meta.releaseType,
        version: versionName,
      };
    }),
  );

  versionEntries.sort((left, right) =>
    compareCourseVersions(parseCourseVersion(right.version), parseCourseVersion(left.version)),
  );

  // Compared with the version the draft is based on (after a revert, an older
  // one), not the newest — that's what the badge does, to decide whether
  // there's anything to commit.
  const baseVersionPath = path.join(versionsDirectoryPath, draftManifest.version);
  const draftMatchesCurrentVersion = versionDirectoryNames.includes(draftManifest.version)
    ? await isDraftSameAsVersion(path.join(courseRootPath, "draft"), {
        directoryPath: baseVersionPath,
        fileHashes: await readVersionFileHashes(baseVersionPath),
      })
    : false;

  // The newest version's changelog is cumulative, so it holds every version's
  // changes and notes (SLJ-27).
  const newestVersion = versionEntries[0]?.version;
  const changelog = newestVersion
    ? await readChangelog(path.join(versionsDirectoryPath, newestVersion))
    : [];

  return {
    changelog,
    currentDraftVersion: draftManifest.version,
    draftMatchesCurrentVersion,
    publishedVersion: releaseState.publishedVersion,
    versions: versionEntries,
  };
}

// How much space a course takes (CourseDiskUsage), or null if there's no such
// course. Walks its folders once each; a file reachable through several hard
// links (kept versions share unchanged files) counts once.
export async function getCourseDiskUsage(
  rootDirectoryPath: string,
  courseId: string,
): Promise<CourseDiskUsage | null> {
  const courseRecord =
    (await listCourseRecords(rootDirectoryPath)).find((record) => record.manifest.id === courseId) ?? null;

  if (!courseRecord) {
    return null;
  }

  return {
    onDeviceBytes: await sumUniqueFileBytes(courseRecord.courseRootPath),
    sizeBytes: await sumUniqueFileBytes(courseRecord.packageDirectoryPath),
  };
}

async function sumUniqueFileBytes(directoryPath: string): Promise<number> {
  const seen = new Set<string>();
  let total = 0;

  async function walk(currentPath: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(currentPath, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const entryPath = path.join(currentPath, entry.name);
      if (entry.isDirectory()) {
        await walk(entryPath);
      } else if (entry.isFile()) {
        const stats = await fs.stat(entryPath);
        const key = `${stats.dev}:${stats.ino}`;
        if (!seen.has(key)) {
          seen.add(key);
          total += stats.size;
        }
      }
    }
  }

  await walk(directoryPath);
  return total;
}
