import { type CSSProperties, useEffect } from "react";

import { useCourseDetailsQuery } from "@/lib/course-queries";
import { useAppState } from "@/lib/use-app-state";
import { courseFontFamily, type CourseFontUse, type CourseStyle } from "@znamo/course/course-style";

// How a course's lessons look (SLJ-258, `course.json` `style`): null for the
// app's look. Shared by everything in a lesson through the course details.
export function useCourseStyle(courseId: string | undefined): CourseStyle | null {
  const { locale } = useAppState();
  const { data } = useCourseDetailsQuery(courseId, locale);
  return data?.style ?? null;
}

// Whether the course's font is used for `use`.
export function usesCourseFont(style: CourseStyle | null, use: CourseFontUse): boolean {
  return Boolean(style?.font?.use.includes(use));
}

// The CSS family a course's font goes by, with the app's lettering behind it
// while the file loads (or if Chromium refused it).
export function courseFontStack(courseId: string, file: string): string {
  return `"${courseFontFamily(courseId, file)}", var(--font-sans)`;
}

// `--course-font` for an element whose text uses the course's font.
export function courseFontVariable(courseId: string, file: string): CSSProperties {
  return { "--course-font": courseFontStack(courseId, file) } as CSSProperties;
}

// Loads the course's font file (one of its assets) under its own family name
// while `file` is shown. A variable font (Google's are named "…VariableFont…")
// covers every weight; any other file is the regular one, and the browser
// makes bold from it.
export function useCourseFontFace(courseId: string, file: string | undefined) {
  useEffect(() => {
    if (!file) return;
    const face = new FontFace(
      courseFontFamily(courseId, file),
      `url("znamo-asset://${courseId}/${encodeURIComponent(file)}")`,
      /variable/i.test(file) ? { display: "swap", weight: "100 900" } : { display: "swap" },
    );
    document.fonts.add(face);
    // A broken file leaves the app's lettering in place.
    face.load().catch(() => {});
    return () => {
      document.fonts.delete(face);
    };
  }, [courseId, file]);
}
