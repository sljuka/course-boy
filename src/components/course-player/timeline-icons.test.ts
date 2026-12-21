import { describe, expect, it } from "vitest";

import { TIMELINE_ICON_COMPONENTS, timelineIconComponent } from "@/components/course-player/timeline-icons";
import { TIMELINE_ICONS } from "@/lib/lesson-timeline";
import { TIMELINE_ICON_GROUPS, TIMELINE_ICON_NAMES } from "@/lib/timeline-icon-set";

// SLJ-259: the picker's names and the drawings stay in step.
describe("timeline icons", () => {
  it("draws every icon of the set, and only those", () => {
    expect(Object.keys(TIMELINE_ICON_COMPONENTS).sort()).toEqual([...TIMELINE_ICON_NAMES].sort());
    for (const name of TIMELINE_ICON_NAMES) expect(TIMELINE_ICON_COMPONENTS[name]).toBeTruthy();
  });

  it("lists each icon once, the named ones first", () => {
    expect(new Set(TIMELINE_ICON_NAMES).size).toBe(TIMELINE_ICON_NAMES.length);
    expect(TIMELINE_ICON_GROUPS[0].icons).toEqual(TIMELINE_ICONS);
  });

  it("has no drawing for an icon it doesn't know", () => {
    expect(timelineIconComponent("dragon")).toBeUndefined();
    expect(timelineIconComponent("toString")).toBeUndefined();
    expect(timelineIconComponent(undefined)).toBeUndefined();
    expect(timelineIconComponent("flask-conical")).toBe(TIMELINE_ICON_COMPONENTS["flask-conical"]);
  });
});
