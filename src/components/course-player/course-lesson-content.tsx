import type { RefObject } from "react";
import { useTranslation } from "react-i18next";

import { LessonBlocks } from "@/components/course-player/lesson-blocks";
import { Button } from "@/components/ui/button";
import type { CourseLesson } from "@znamo/course/course-package";

export const CourseLessonContent = ({
  activeLesson,
  contentRef,
  courseId,
  onContinueFromLesson,
}: {
  activeLesson: CourseLesson;
  // The rendered lesson, which the page's timeline bar follows.
  contentRef: RefObject<HTMLDivElement | null>;
  courseId: string;
  onContinueFromLesson: (lesson: CourseLesson) => void;
}) => {
  const { t } = useTranslation();

  return (
    <>
      <LessonBlocks contentRef={contentRef} courseId={courseId} source={activeLesson.body} />
      <div className="flex justify-end print:hidden">
        <Button data-testid="lesson-continue" onClick={() => onContinueFromLesson(activeLesson)} size="lg">
          {t("continue")}
        </Button>
      </div>
    </>
  );
};
