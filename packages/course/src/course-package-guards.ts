import type {
  ContentRating,
  CourseManifest,
  CourseStatus,
  LocalizedCourseMetadata,
  LocalizedLessonMetadata,
  LocalizedSectionMetadata,
  SharedTestDefinition,
  StoredSectionDefinition,
} from "./course-package";
import { isExerciseCount } from "./course-exercise-pool";
import {
  formatCourseVersion,
  isCourseVersion,
  parseCourseVersion,
  type CourseVersionInfo,
} from "./course-versioning";
import { getExerciseKindRuntime, normalizeExerciseKind } from "./exercise-kinds/registry";
import { hasValidExerciseMedia } from "./exercise-media";
import { hasValidExerciseSpeech } from "./exercise-speech";
import { isExercisePoints, isGradeBands } from "./grade-bands";
import { isLocale, type Locale } from "./locale";
import { isSerbianScriptSetting } from "./serbian-script";

// What the files of a course package must look like to be read (the format is
// in docs/contracts.md). Every read of a course checks its files with these,
// on every device: a file that fails is skipped or refused, never half-read.

export type RawCourseManifest = Omit<CourseManifest, "status"> & {
  contentRating?: ContentRating;
  status?: CourseStatus;
};

export type SharedLessonDefinition = {
  id: string;
  icon?: string;
  locales: Record<Locale, LocalizedLessonMetadata>;
  slug: string;
  template?: string;
};

export type SharedSectionDefinition = {
  id: string;
  locales: Record<Locale, LocalizedSectionMetadata>;
  lessonIds: string[];
  testIds: string[];
  slug: string;
};

// The on-disk shape of a `section-test-XX-slug.json` file — a standalone
// test's own metadata (id/slug/locales, like a lesson's), independent of any
// lesson. Unlike a lesson/test pair, there's no document to justify splitting
// metadata from content, so the same file also carries `SharedTestDefinition`
// fields once the author saves at least one exercise — see
// `isStoredSectionTestDefinition` and `readCourseSectionTest`.
export type StoredSectionTestDefinition = {
  id: string;
  locales: Record<Locale, LocalizedLessonMetadata>;
  slug: string;
};

export function isCourseStatus(value: unknown): value is CourseStatus {
  return value === "draft" || value === "published";
}

export function isContentRating(value: unknown): value is ContentRating {
  return (
    value === "all-ages" ||
    value === "mature-themes" ||
    value === "explicit"
  );
}

export function isCourseVersionReleaseType(
  value: unknown,
): value is CourseVersionInfo["releaseType"] {
  return (
    value === "initial" ||
    value === "major" ||
    value === "minor"
  );
}

export function isCourseVersionInfo(value: unknown): value is CourseVersionInfo {
  if (!value || typeof value !== "object") {
    return false;
  }

  const versionInfo = value as Partial<CourseVersionInfo>;

  return (
    typeof versionInfo.major === "number" &&
    Number.isInteger(versionInfo.major) &&
    versionInfo.major >= 0 &&
    typeof versionInfo.minor === "number" &&
    Number.isInteger(versionInfo.minor) &&
    versionInfo.minor >= 0 &&
    // Written by builds that had a third (patch) number: not loaded.
    !("patch" in versionInfo) &&
    isCourseVersionReleaseType(versionInfo.releaseType)
  );
}

export function isRawCourseManifest(value: unknown): value is RawCourseManifest {
  if (!value || typeof value !== "object") {
    return false;
  }

  const manifest = value as Partial<RawCourseManifest>;

  return (
    typeof manifest.id === "string" &&
    isCourseVersion(manifest.version) &&
    (typeof manifest.versionInfo === "undefined" ||
      isCourseVersionInfo(manifest.versionInfo)) &&
    typeof manifest.builtin === "boolean" &&
    (typeof manifest.contentRating === "undefined" ||
      isContentRating(manifest.contentRating)) &&
    (typeof manifest.courseIndex === "undefined" || typeof manifest.courseIndex === "boolean") &&
    typeof manifest.slug === "string" &&
    (typeof manifest.status === "undefined" || isCourseStatus(manifest.status)) &&
    Boolean(manifest.locales) &&
    typeof manifest.locales === "object" &&
    Object.entries(manifest.locales).every(([locale, metadata]) => {
      return isLocale(locale) && isLocalizedCourseMetadata(metadata);
    }) &&
    isLocale(manifest.defaultLocale) &&
    Array.isArray(manifest.supportedLocales) &&
    manifest.supportedLocales.every(
      (locale) => isLocale(locale) && Boolean(manifest.locales?.[locale]),
    ) &&
    // Generating one Serbian script from the other needs both on the course.
    (typeof manifest.serbianScript === "undefined" ||
      (isSerbianScriptSetting(manifest.serbianScript) &&
        manifest.supportedLocales.includes("sr") &&
        manifest.supportedLocales.includes("sr-Cyrl"))) &&
    (typeof manifest.gradeBands === "undefined" || isGradeBands(manifest.gradeBands))
  );
}

export function isLocalizedCourseMetadata(
  value: unknown,
): value is LocalizedCourseMetadata {
  if (!value || typeof value !== "object") {
    return false;
  }

  const metadata = value as Partial<LocalizedCourseMetadata>;

  return (
    typeof metadata.title === "string" &&
    typeof metadata.description === "string"
  );
}

export function isLocalizedLessonMetadata(
  value: unknown,
): value is LocalizedLessonMetadata {
  if (!value || typeof value !== "object") {
    return false;
  }

  const metadata = value as Partial<LocalizedLessonMetadata>;

  return (
    typeof metadata.title === "string" &&
    typeof metadata.description === "string"
  );
}

export function isLocalizedSectionMetadata(
  value: unknown,
): value is LocalizedSectionMetadata {
  if (!value || typeof value !== "object") {
    return false;
  }

  const metadata = value as Partial<LocalizedSectionMetadata>;

  return (
    typeof metadata.title === "string" &&
    (typeof metadata.description === "undefined" ||
      typeof metadata.description === "string")
  );
}

export function isSharedLessonDefinition(
  value: unknown,
): value is SharedLessonDefinition {
  if (!value || typeof value !== "object") {
    return false;
  }

  const lesson = value as Partial<SharedLessonDefinition>;

  return (
    typeof lesson.id === "string" &&
    typeof lesson.slug === "string" &&
    Boolean(lesson.locales) &&
    typeof lesson.locales === "object" &&
    Object.entries(lesson.locales).every(([locale, metadata]) => {
      return isLocale(locale) && isLocalizedLessonMetadata(metadata);
    }) &&
    (typeof lesson.icon === "undefined" || typeof lesson.icon === "string") &&
    (typeof lesson.template === "undefined" || typeof lesson.template === "string")
  );
}

export function isStoredSectionDefinition(
  value: unknown,
): value is StoredSectionDefinition {
  if (!value || typeof value !== "object") {
    return false;
  }

  const section = value as Partial<StoredSectionDefinition>;

  return (
    typeof section.id === "string" &&
    typeof section.slug === "string" &&
    Boolean(section.locales) &&
    typeof section.locales === "object" &&
    Object.entries(section.locales).every(([locale, metadata]) => {
      return isLocale(locale) && isLocalizedSectionMetadata(metadata);
    })
  );
}

export function isStoredSectionTestDefinition(
  value: unknown,
): value is StoredSectionTestDefinition {
  if (!value || typeof value !== "object") {
    return false;
  }

  const test = value as Partial<StoredSectionTestDefinition>;

  return (
    typeof test.id === "string" &&
    typeof test.slug === "string" &&
    Boolean(test.locales) &&
    typeof test.locales === "object" &&
    Object.entries(test.locales).every(([locale, metadata]) => {
      return isLocale(locale) && isLocalizedLessonMetadata(metadata);
    })
  );
}

// Requires at least one exercise — this is what keeps an empty test
// invisible to a student (see its call site in `resolveSharedSectionTest`
// below: a shape mismatch resolves `test` to `null`, same as "no test
// exists yet"). Used for anything a player might actually read: published
// content, and a draft's own preview. `isDraftSharedTestDefinition` below
// is the version used for *saving* a draft, which doesn't need this.
export function isSharedTestDefinition(
  value: unknown,
): value is SharedTestDefinition {
  return isSharedTestDefinitionShape(value, { requireExercises: true });
}

// A draft test file is allowed to exist with zero exercises — a teacher can
// save a test-in-progress before it has any content, the same way a lesson
// document can be thin or incomplete without blocking a save. Used only by
// the draft read/write paths in course-paths.ts; every real read of course
// content (a student's or a preview's) still goes through the stricter
// `isSharedTestDefinition` above, so an empty test never actually becomes
// playable. Cutting a version doesn't re-check this either — a test left
// empty just publishes as "no test," same as if it were `null`.
export function isDraftSharedTestDefinition(
  value: unknown,
): value is SharedTestDefinition {
  return isSharedTestDefinitionShape(value, { requireExercises: false });
}

function isSharedTestDefinitionShape(
  value: unknown,
  { requireExercises }: { requireExercises: boolean },
): value is SharedTestDefinition {
  if (!value || typeof value !== "object") {
    return false;
  }

  const test = value as Partial<SharedTestDefinition>;

  if (
    typeof test.template !== "string" ||
    !Array.isArray(test.exercises) ||
    // A final test (SLJ-136) can have no exercises of its own.
    (requireExercises && test.exercises.length === 0 && test.includeCourseExercises !== true)
  ) {
    return false;
  }

  // Each kind's structural guard (and the "no `kind` field → numeric" legacy
  // default) lives with that kind in packages/course/src/exercise-kinds/ — see "Adding an
  // exercise kind" in docs/contracts.md.
  const exercisesAreValid = test.exercises.every((exercise) => {
    if (!exercise || typeof exercise !== "object") {
      return false;
    }

    const typedExercise = exercise as Record<string, unknown>;
    const kind = normalizeExerciseKind(typedExercise.kind);

    if (!kind) {
      return false;
    }

    return (
      getExerciseKindRuntime(kind).isValid(typedExercise) &&
      hasValidExerciseMedia(typedExercise) &&
      hasValidExerciseSpeech(typedExercise) &&
      (typeof typedExercise.points === "undefined" || isExercisePoints(typedExercise.points))
    );
  });

  if (!exercisesAreValid) {
    return false;
  }

  // Graded tests (SLJ-135). An older file's `strictAdvancement` isn't read.
  if (typeof test.graded !== "undefined" && typeof test.graded !== "boolean") {
    return false;
  }

  if (typeof test.gradeBands !== "undefined" && !isGradeBands(test.gradeBands)) {
    return false;
  }

  // Final tests (SLJ-136).
  if (typeof test.includeCourseExercises !== "undefined" && typeof test.includeCourseExercises !== "boolean") {
    return false;
  }

  if (typeof test.partialCredit !== "undefined" && typeof test.partialCredit !== "boolean") {
    return false;
  }

  // The start screen (SLJ-137).
  if (typeof test.showStartScreen !== "undefined" && typeof test.showStartScreen !== "boolean") {
    return false;
  }

  // The summary after a graded test (SLJ-140).
  if (typeof test.showSummary !== "undefined" && typeof test.showSummary !== "boolean") {
    return false;
  }

  // Showing the correct answer in a practice test (SLJ-141).
  if (typeof test.allowShowAnswer !== "undefined" && typeof test.allowShowAnswer !== "boolean") {
    return false;
  }

  if (typeof test.exerciseCount !== "undefined" && !isExerciseCount(test.exerciseCount)) {
    return false;
  }

  if (typeof test.showMnemonics !== "undefined" && typeof test.showMnemonics !== "boolean") {
    return false;
  }

  if (typeof test.structure === "undefined") {
    return true;
  }

  // Whether enough exercises exist to fill a rule is a content-completeness
  // concern, not a structural one — buildTestExerciseSequence (src/lib/
  // course-player-utils.ts) already takes however many are available per
  // rule instead of failing, so an underfilled rule must not block saving.
  return (
    Array.isArray(test.structure) &&
    test.structure.every((rule) => {
      return (
        Boolean(rule) &&
        typeof rule === "object" &&
        typeof rule.tag === "string" &&
        typeof rule.count === "number" &&
        Number.isInteger(rule.count) &&
        rule.count > 0
      );
    })
  );
}

export function normalizeCourseManifest(manifest: RawCourseManifest): CourseManifest {
  const normalizedVersionInfo = manifest.versionInfo ?? parseCourseVersion(manifest.version);

  return {
    ...manifest,
    contentRating: manifest.contentRating ?? "all-ages",
    status: manifest.status ?? "published",
    version: formatCourseVersion(normalizedVersionInfo),
    versionInfo: normalizedVersionInfo,
  };
}
