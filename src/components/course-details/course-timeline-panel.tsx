import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";

import { LessonTimeline } from "@/components/course-player/lesson-timeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import type { CourseTimeline } from "@/lib/course-timeline";
import { timelineDateText, timelineTypeName } from "@/lib/lesson-timeline";
import { buildLessonPath } from "@matko/course/course-utils";

// The course's timeline (SLJ-253): every lesson's dated events and periods on
// one bar. Choosing an event shows it under the bar, with the lesson it's in;
// "Open the lesson" goes there.
export function CourseTimelinePanel({ courseId, timeline }: { courseId: string; timeline: CourseTimeline }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(0);
  const event = timeline.events[selected];
  const { marker } = event;
  const bce = (year: number) => t("lessonTimeline.yearBce", { year });
  const eventYear = (year: number) => t("lessonTimeline.eventYear", { year });
  const kind = timelineTypeName(marker, (icon) => t(`lessonTimeline.icons.${icon}`));
  const last = timeline.events.length - 1;

  return (
    <div className="flex flex-col gap-4" data-testid="course-timeline">
      <Card className="py-0">
        <LessonTimeline bar={timeline.bar} courseId={courseId} markers={timeline.events.map((item) => item.marker)} onSelect={setSelected} selected={selected} />
      </Card>
      <Card data-testid="course-timeline-event">
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <CardDescription>{[timelineDateText(marker, bce, eventYear), kind].filter(Boolean).join(" · ")}</CardDescription>
            <CardTitle>{marker.label || t("lessonTimeline.untitled")}</CardTitle>
            {marker.caption && <CardDescription>{marker.caption}</CardDescription>}
          </div>
          <CardDescription>{t("courseTimeline.inLesson", { lesson: event.lessonTitle })}</CardDescription>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              data-testid="course-timeline-previous"
              disabled={selected === 0}
              onClick={() => setSelected(selected - 1)}
              size="sm"
              variant="secondary"
            >
              <ArrowLeft aria-hidden="true" />
              {t("courseTimeline.previous")}
            </Button>
            <Button
              data-testid="course-timeline-next"
              disabled={selected === last}
              onClick={() => setSelected(selected + 1)}
              size="sm"
              variant="secondary"
            >
              {t("courseTimeline.next")}
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button data-testid="course-timeline-open" onClick={() => navigate(buildLessonPath(courseId, event.lessonId))} size="sm">
              <BookOpen aria-hidden="true" />
              {t("courseTimeline.openLesson")}
            </Button>
          </div>
        </CardContent>
      </Card>
      {timeline.undated > 0 && (
        <CardDescription data-testid="course-timeline-undated">
          {t("courseTimeline.undated", { count: timeline.undated })}
        </CardDescription>
      )}
    </div>
  );
}
