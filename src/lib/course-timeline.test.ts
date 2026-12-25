import { describe, expect, it } from "vitest";

import { gatherCourseTimeline } from "@/lib/course-timeline";

const block = (type: string, data: unknown) => `[znamo-block]: <> (${type})\n${JSON.stringify(data)}`;
const lesson = (id: string, ...blocks: string[]) => ({ body: blocks.join("\n\n"), id, title: `Lesson ${id}` });

describe("gatherCourseTimeline", () => {
  it("gathers dated events by year, periods once, and the widest range", () => {
    const timeline = gatherCourseTimeline([
      lesson(
        "a",
        block("timeline-bar", { from: 600, periods: [{ color: "red", endYear: 700, label: "Early", year: 600 }] }),
        block("timeline", { label: "Second", year: 650 }),
        block("timeline", { label: "Undated" }),
      ),
      lesson(
        "b",
        block("timeline-bar", {
          periods: [
            { color: "red", endYear: 700, label: "early", year: 600 },
            { color: "blue", endYear: 900, label: "Late", year: 700 },
          ],
          to: 950,
        }),
        block("timeline", { label: "First", year: 620 }),
        block("timeline", { label: "Second", year: 650 }),
        block("timeline", { label: "Third", year: 650 }),
      ),
      lesson("c", block("markdown", "No timeline here.")),
    ]);

    expect(timeline?.events.map((event) => [event.marker.label, event.lessonId, event.lessonIndex])).toEqual([
      ["First", "b", 0],
      ["Second", "a", 0],
      ["Third", "b", 2],
    ]);
    expect(timeline?.bar).toEqual({
      from: 600,
      periods: [
        { color: "red", endYear: 700, label: "Early", year: 600 },
        { color: "blue", endYear: 900, label: "Late", year: 700 },
      ],
      to: 950,
    });
    expect(timeline?.undated).toBe(1);
  });

  it("leaves out lessons shown as steps, and is null without a dated event", () => {
    expect(
      gatherCourseTimeline([
        lesson("a", block("timeline-bar", { periods: [], scale: "steps" }), block("timeline", { label: "Mix", year: 2001 })),
        lesson("b", block("timeline", { label: "Heat" })),
      ]),
    ).toBeNull();
    expect(
      gatherCourseTimeline([
        lesson("a", block("timeline-bar", { periods: [], scale: "steps" }), block("timeline", { label: "Mix", year: 2001 })),
        lesson("b", block("timeline", { label: "Rome", year: -753 })),
      ])?.undated,
    ).toBe(1);
  });
});
