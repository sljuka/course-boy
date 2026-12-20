import { assetExtensionsByKind, extractAssetExtension, resolveAssetFilename } from "./course-asset-id";

// How a course's lessons look (`course.json` `style`, SLJ-258). Missing means
// the app's own look, and an older app ignores the field.
//
// - `font`: the course's own lettering, a font file in its `assets/` (so it
//   travels with the course, and every student sees it without installing
//   anything), with the name it's shown under and where lessons use it.
// - `firstLetter: "large"`: a lesson's first paragraph opens with a letter
//   three lines tall, as chapters do in books.

export const COURSE_FONT_USES = ["headings", "text", "periods", "firstLetter"] as const;
export type CourseFontUse = (typeof COURSE_FONT_USES)[number];

export type CourseFont = {
  // The font's file in the course's `assets/` (a bare filename).
  file: string;
  // The font's name as the teacher sees it ("EB Garamond").
  name: string;
  // Where lessons use it: headings, the text, timeline period names, the
  // large first letter. Empty: nowhere (kept, so it can be turned back on).
  use: CourseFontUse[];
};

export type CourseStyle = {
  firstLetter?: "large";
  font?: CourseFont;
};

const FONT_NAME_MAX_LENGTH = 80;

function isFontFile(value: unknown): value is string {
  return (
    typeof value === "string" &&
    resolveAssetFilename(value) === value &&
    assetExtensionsByKind.font.has(extractAssetExtension(value))
  );
}

// The parts of a stored style this app understands; anything else (a value
// from a newer app, a hand edit gone wrong) is left out rather than failing
// the course. Null when nothing is left.
export function parseCourseStyle(value: unknown): CourseStyle | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const style: CourseStyle = {};
  if (record.firstLetter === "large") style.firstLetter = "large";
  const font = record.font as Record<string, unknown> | undefined;
  if (font && typeof font === "object" && isFontFile(font.file)) {
    const name = typeof font.name === "string" ? font.name.trim().slice(0, FONT_NAME_MAX_LENGTH) : "";
    const use = Array.isArray(font.use)
      ? COURSE_FONT_USES.filter((candidate) => (font.use as unknown[]).includes(candidate))
      : [];
    style.font = { file: font.file, name: name || font.file, use };
  }
  return style.firstLetter || style.font ? style : null;
}

// A font's name from its file's ("EBGaramond-VariableFont_wght.ttf" →
// "EB Garamond", "OldStandardTT-Regular.ttf" → "Old Standard TT"): what an
// upload is shown as at first.
export function fontNameFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").split(/[-_]/)[0] ?? filename;
  return base
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .trim();
}

// The CSS family a course's font file is loaded under: its own per course and
// file, so it never stands in for a font the system has under the same name,
// and a font the course switched away from (still loaded by a page left open)
// can't be picked instead of the new one.
export function courseFontFamily(courseId: string, file: string): string {
  return `matko-course-${courseId}-${file.replace(/[^a-z0-9]+/gi, "-")}`;
}
