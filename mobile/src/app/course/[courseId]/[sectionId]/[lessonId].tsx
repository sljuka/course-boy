import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";

import { LessonBody } from "@/components/lesson-body";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/screen-header";
import { copy } from "@/copy";
import { readCourse, readLesson } from "@/lib/courses";

// A lesson, full screen on white, with Previous and Next through the whole
// course in its order. Next on the last lesson returns to the course.
export default function LessonScreen() {
  const { courseId, sectionId, lessonId } = useLocalSearchParams<{ courseId: string; sectionId: string; lessonId: string }>();
  const course = useMemo(() => readCourse(courseId), [courseId]);
  const lesson = useMemo(() => readLesson(courseId, sectionId, lessonId), [courseId, sectionId, lessonId]);

  // Every lesson of the course in order, to step through.
  const path = useMemo(
    () => course?.sections.flatMap((section) => section.lessons.map((item) => ({ sectionId: section.id, sectionTitle: section.title, lessonId: item.id }))) ?? [],
    [course],
  );
  const index = path.findIndex((step) => step.sectionId === sectionId && step.lessonId === lessonId);
  const previous = index > 0 ? path[index - 1] : undefined;
  const next = index >= 0 && index < path.length - 1 ? path[index + 1] : undefined;
  const go = (step: { sectionId: string; lessonId: string }) => router.replace(`/course/${courseId}/${step.sectionId}/${step.lessonId}`);

  const header = (
    <StackHeader
      leave="close"
      leaveLabel={copy.lesson.close}
      onLeave={() => router.back()}
      subtitle={course ? `${course.title} · ${path[index]?.sectionTitle ?? ""}` : undefined}
      title={lesson?.title}
    />
  );

  if (!course || !lesson || index < 0) {
    return (
      <Screen header={header} surface="page">
        <EmptyState title={copy.lesson.notFound} />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          <Button disabled={!previous} onPress={() => previous && go(previous)} size="lg" style={{ flex: 1 }} variant="secondary">
            {copy.lesson.previous}
          </Button>
          <Button onPress={() => (next ? go(next) : router.back())} size="lg" style={{ flex: 2 }}>
            {next ? copy.lesson.next : copy.lesson.finish}
          </Button>
        </>
      }
      header={header}
      surface="page"
    >
      <LessonBody markdown={lesson.markdown} />
    </Screen>
  );
}
