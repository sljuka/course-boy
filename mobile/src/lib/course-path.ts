import type { Course } from "./courses";

// The way through a course, as Previous and Next follow it: each section's
// lessons, each followed by its test, then the section's own tests.
export type PathStep = { kind: "lesson" | "test"; sectionId: string; sectionTitle: string; id: string; title: string };

export function coursePath(course: Course): PathStep[] {
  return course.sections.flatMap((section) => {
    const at = { sectionId: section.id, sectionTitle: section.title };
    return [
      ...section.lessons.flatMap((lesson): PathStep[] => [
        { kind: "lesson", ...at, id: lesson.id, title: lesson.title },
        ...(lesson.testId ? [{ kind: "test" as const, ...at, id: lesson.testId, title: lesson.title }] : []),
      ]),
      ...section.tests.map((test): PathStep => ({ kind: "test", ...at, id: test.id, title: test.title })),
    ];
  });
}

export function stepRoute(courseId: string, step: PathStep): string {
  return step.kind === "lesson" ? `/course/${courseId}/${step.sectionId}/${step.id}` : `/course/${courseId}/test/${step.sectionId}/${step.id}`;
}

// The steps either side of one.
export function neighbours(path: PathStep[], kind: PathStep["kind"], sectionId: string, id: string) {
  const index = path.findIndex((step) => step.kind === kind && step.sectionId === sectionId && step.id === id);
  return {
    index,
    step: index >= 0 ? path[index] : undefined,
    previous: index > 0 ? path[index - 1] : undefined,
    next: index >= 0 && index < path.length - 1 ? path[index + 1] : undefined,
  };
}
