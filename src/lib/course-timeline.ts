import { lessonTimelineBar, lessonTimelineMarkers } from "@/lib/lesson-content-markdown";
import type { TimelineBar, TimelineMarker, TimelinePeriod } from "@/lib/lesson-timeline";

// One event on a course's timeline (SLJ-253), with the lesson it's in.
export type CourseTimelineEvent = {
  lessonId: string;
  lessonTitle: string;
  // Its place among the lesson's own events, for opening the lesson there.
  lessonIndex: number;
  marker: TimelineMarker;
};

export type CourseTimeline = {
  bar: TimelineBar;
  events: CourseTimelineEvent[];
  // Events that can't be placed on the course's years: without a year, or in
  // a lesson shown as steps.
  undated: number;
};

type LessonSource = { body: string; id: string; title: string };

// A course's timeline, gathered from its lessons' timeline blocks as they are
// (no settings of its own): every dated event, by year (in course order when
// two share one), and every lesson's periods, each once when two lessons
// have the same name and years. The years shown cover every lesson's range.
// Null when no lesson has a dated event.
export function gatherCourseTimeline(lessons: LessonSource[]): CourseTimeline | null {
  const events: CourseTimelineEvent[] = [];
  const periods: TimelinePeriod[] = [];
  const seenPeriods = new Set<string>();
  const seenEvents = new Set<string>();
  let undated = 0;
  let from: number | undefined;
  let to: number | undefined;
  let font: TimelineBar["font"];

  for (const lesson of lessons) {
    const markers = lessonTimelineMarkers(lesson.body);
    if (markers.length === 0) continue;
    const bar = lessonTimelineBar(lesson.body);
    if (bar?.scale === "steps") {
      undated += markers.length;
      continue;
    }
    font ??= bar?.font;
    if (bar?.from !== undefined) from = Math.min(from ?? bar.from, bar.from);
    if (bar?.to !== undefined) to = Math.max(to ?? bar.to, bar.to);
    for (const period of bar?.periods ?? []) {
      const key = `${period.label.trim().toLowerCase()}|${period.year}|${period.endYear}`;
      if (seenPeriods.has(key)) continue;
      seenPeriods.add(key);
      periods.push(period);
    }
    markers.forEach((marker, lessonIndex) => {
      if (marker.year === undefined) {
        undated += 1;
        return;
      }
      // The same event told in two lessons (a ruler closing one and opening
      // the next) shows once, from the first.
      const key = `${marker.label.trim().toLowerCase()}|${marker.year}|${marker.endYear ?? ""}`;
      if (seenEvents.has(key)) return;
      seenEvents.add(key);
      events.push({ lessonId: lesson.id, lessonIndex, lessonTitle: lesson.title, marker });
    });
  }

  if (events.length === 0) return null;
  // A stable sort keeps course order within a year.
  events.sort((left, right) => left.marker.year! - right.marker.year!);
  return {
    bar: { ...(font ? { font } : {}), ...(from !== undefined ? { from } : {}), periods, ...(to !== undefined ? { to } : {}) },
    events,
    undated,
  };
}
