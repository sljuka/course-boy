import { describe, expect, it } from "vitest";

import {
  CLUSTER_LINES,
  clusterLineWidth,
  groupTimelinePoints,
  layoutTimeline,
  layoutTimelineBands,
  parseTimelineBar,
  parseTimelineMarker,
  readingLine,
  readingProgress,
  timelineEventsAsShown,
  timelineMarkersInMarkdown,
  timelineTypeName,
  timelineTypesInUse,
  serializeTimelineBar,
  serializeTimelineMarker,
  timelineDateText,
  timelineOffset,
  timelinePosition,
  type TimelineBar,
  type TimelineLayout,
  type TimelinePeriod,
  type TimelineMarker,
  timelineLabels,
  visibleClusterLines,
} from "@/lib/lesson-timeline";

describe("timeline markers", () => {
  it("round-trips a marker, keys in a fixed order and empty fields left out", () => {
    const line = serializeTimelineMarker({ caption: "", image: "lazar.png", label: "Kosovska bitka", year: 1389 });
    expect(line).toBe('{"label":"Kosovska bitka","year":1389,"image":"lazar.png"}');
    expect(parseTimelineMarker(line)).toEqual({ image: "lazar.png", label: "Kosovska bitka", year: 1389 });
  });

  it("keeps any icon name, a newer version's too, and drops what isn't one (SLJ-259)", () => {
    expect(parseTimelineMarker('{"label":"Marica","year":1371,"icon":"battle"}')).toEqual({ icon: "battle", label: "Marica", year: 1371 });
    expect(parseTimelineMarker('{"label":"A","icon":"dragon-2"}')).toEqual({ icon: "dragon-2", label: "A" });
    expect(parseTimelineMarker('{"label":"A","icon":"../x.png"}')).toEqual({ label: "A" });
    expect(parseTimelineMarker('{"label":"A","icon":7}')).toEqual({ label: "A" });
    expect(serializeTimelineMarker({ icon: "battle", label: "Marica", year: 1371 })).toBe('{"label":"Marica","year":1371,"icon":"battle"}');
  });

  it("keeps a picture and an icon together: the icon is the event's kind, a badge on the picture (SLJ-250)", () => {
    const line = '{"label":"Krunisanje","year":1217,"image":"kralj-1a2b3c4d.png","icon":"coronation"}';
    expect(parseTimelineMarker(line)).toEqual({ icon: "coronation", image: "kralj-1a2b3c4d.png", label: "Krunisanje", year: 1217 });
    expect(serializeTimelineMarker(parseTimelineMarker(line)!)).toBe(line);
    for (const icon of ["treaty", "founding", "death", "discovery", "uprising"]) {
      expect(parseTimelineMarker(`{"label":"A","icon":"${icon}"}`)).toEqual({ icon, label: "A" });
    }
  });

  it("keeps years before the common era and ranges", () => {
    expect(parseTimelineMarker('{"label":"Marathon","year":-490}')).toEqual({ label: "Marathon", year: -490 });
    expect(parseTimelineMarker('{"label":"WWI","year":1914,"endYear":1918}')).toMatchObject({ endYear: 1918 });
  });

  it("reads what it can and refuses what isn't a marker", () => {
    expect(parseTimelineMarker('{"label":"A","year":"1389","newField":1}')).toEqual({ label: "A" });
    expect(parseTimelineMarker("not json")).toBeNull();
    expect(parseTimelineMarker('{"year":1389}')).toBeNull();
    expect(parseTimelineMarker("[]")).toBeNull();
  });
});

describe("timeline bar (SLJ-252)", () => {
  it("round-trips a bar: range and periods, keys in a fixed order", () => {
    const line =
      '{"from":1100,"to":1500,"periods":[{"label":"Carstvo","year":1346,"endYear":1371,"color":"violet"},{"label":"Kraljevina","year":1217,"endYear":1346}]}';
    const bar = parseTimelineBar(line) as TimelineBar;
    expect(bar.periods[0]).toEqual({ color: "violet", endYear: 1371, label: "Carstvo", year: 1346 });
    expect(serializeTimelineBar(bar)).toBe(line);
    expect(serializeTimelineBar({ periods: [] })).toBe('{"periods":[]}');
    expect(serializeTimelineBar(parseTimelineBar('{"font":"serif","periods":[]}') as TimelineBar)).toBe('{"font":"serif","periods":[]}');
    expect(parseTimelineBar('{"font":"comic","periods":[]}')).toEqual({ periods: [] });
  });

  it("drops a period missing its years and a color it doesn't know, and refuses what isn't a bar", () => {
    const bar = parseTimelineBar('{"periods":[{"label":"A","year":1200},{"label":"B","year":1200,"endYear":1300,"color":"pink"}],"from":"x"}');
    expect(bar).toEqual({ periods: [{ endYear: 1300, label: "B", year: 1200 }] });
    expect(parseTimelineBar("[1]")).toBeNull();
    expect(parseTimelineBar("not json")).toBeNull();
  });

  it("shows at least the bar's range, and widens it for a point outside", () => {
    const points = [{ label: "A", year: 1166 }, { label: "B", year: 1371 }];
    const ranged = layoutTimeline(points, 1000, { from: 1100, to: 1500 });
    expect([ranged.ticks[0].year, ranged.ticks.at(-1)?.year]).toEqual([1100, 1500]);
    const outside = layoutTimeline(points, 1000, { from: 1200, to: 1300 });
    expect(outside.ticks[0].year).toBe(1150);
    expect(outside.ticks.at(-1)?.year).toBe(1400);
  });

  // 1166–1371 on a 1000px window: 1150 at x 60 to 1400 at x 940, 3.52px a year.
  const layout = layoutTimeline([{ label: "A", year: 1166 }, { label: "B", year: 1371 }], 1000);
  const period = (label: string, year: number, endYear: number): TimelinePeriod => ({ endYear, label, year });

  it("draws a band from the start year to the end year, stacking the overlapping ones", () => {
    const bands = layoutTimelineBands(
      [period("Nemanjići", 1166, 1371), period("Kraljevina", 1217, 1346), period("Carstvo", 1346, 1371)],
      layout,
    );
    expect(bands.map(({ index, row }) => [index, row])).toEqual([[0, 0], [1, 1], [2, 1]]);
    expect(bands[0].left).toBeCloseTo(60 + 16 * 3.52);
    expect(bands[0].right).toBeCloseTo(60 + 221 * 3.52);
    expect(bands[1].right).toBeCloseTo(bands[2].left);
    expect(bands.every((band) => !band.cutStart && !band.cutEnd)).toBe(true);
  });

  it("cuts a band at the bar's ends, and leaves out one off the bar or ending before it starts", () => {
    const bands = layoutTimelineBands([period("Long", 1000, 1200), period("Later", 1500, 1600), period("Backwards", 1300, 1200)], layout);
    expect(bands).toEqual([{ cutEnd: false, cutStart: true, index: 0, left: 0, right: expect.closeTo(60 + 50 * 3.52), row: 0 }]);
  });

  it("has no bands when the points have no years", () => {
    expect(layoutTimelineBands([period("P", 1200, 1300)], layoutTimeline([{ label: "A" }, { label: "B" }], 1000))).toEqual([]);
  });
});

describe("layoutTimeline", () => {
  const at = (layout: ReturnType<typeof layoutTimeline>, index: number) => layout.points[index].x;

  it("fits a lesson whose events are far apart into the window, tick to tick", () => {
    const layout = layoutTimeline([{ label: "A", year: 1166 }, { label: "B", year: 1371 }], 1000);
    expect(layout.width).toBe(1000);
    // A line every 10 years, the year under every fifth, from 1150 to 1400.
    expect(layout.ticks[1].year - layout.ticks[0].year).toBe(10);
    expect(layout.ticks.filter((tick) => tick.label).map((tick) => tick.year)).toEqual([1150, 1200, 1250, 1300, 1350, 1400]);
    expect(layout.clusters).toEqual([]);
    expect(layout.points.every((point) => point.cluster === null)).toBe(true);
  });

  it("labels every fifth tick, on round years", () => {
    // Vlastimirovići, 630–950, on a narrow window: a line every 20 years.
    const layout = layoutTimeline([{ label: "A", year: 630 }, { label: "B", year: 950 }], 400);
    expect(layout.ticks[1].year - layout.ticks[0].year).toBe(20);
    expect(layout.ticks.filter((tick) => tick.label).map((tick) => tick.year)).toEqual([600, 700, 800, 900, 1000]);
  });

  it("groups events close in time into a cluster, and keeps the bar in the window while clusters stay small", () => {
    // Duklja: 1040, 1042 and 1046 are years apart; 1081 and 1112 stand alone.
    const layout = layoutTimeline(
      [
        ...[1000, 1040, 1042, 1046, 1081].map((year): TimelineMarker => ({ label: String(year), year })),
        { endYear: 1145, label: "Uroš", year: 1112 },
      ],
      1000,
    );
    expect(layout.width).toBeCloseTo(1000);
    expect(layout.clusters).toEqual([{ align: "left", indices: [1, 2, 3], width: 91, x: at(layout, 1) }]);
    expect(layout.points.map((point) => point.cluster)).toEqual([null, 0, 0, 0, null, null]);
    // Each keeps its own place on the track; the cluster's stem stands at the first.
    expect(at(layout, 3)).toBeGreaterThan(at(layout, 1));
  });

  it("stretches the bar when a cluster would have more than three events", () => {
    const layout = layoutTimeline(
      // Long names: each cluster line reserves its whole 150px.
      [1000, 1040, 1050, 1060, 1075, 1300].map((year): TimelineMarker => ({ label: `A rather long event name ${year}`, year })),
      1000,
    );
    expect(layout.width).toBeGreaterThan(1000);
    expect(layout.clusters.every((cluster) => cluster.indices.length <= CLUSTER_LINES)).toBe(true);
  });

  it("keeps events in the same year in one cluster, earliest in the lesson first, however far it stretches", () => {
    const layout = layoutTimeline(
      [
        { label: "Lazar", year: 1371 },
        { label: "Kosovo", year: 1389 },
        { label: "Milica", year: 1389 },
        { label: "Stefan", year: 1389 },
        { label: "Đurađ", year: 1389 },
      ],
      1000,
    );
    expect(layout.clusters.map((cluster) => cluster.indices)).toEqual([[1, 2, 3, 4]]);
    expect(at(layout, 1)).toBe(at(layout, 2));
    // Stretching couldn't split them, so the bar stays in the window.
    expect(layout.width).toBe(1000);
  });

  it("hangs a cluster near the bar's right end to the left of its stem", () => {
    const layout = layoutTimeline(
      [{ label: "A", year: 1000 }, { label: "B", year: 1499 }, { label: "C", year: 1500 }],
      600,
    );
    expect(layout.clusters).toEqual([{ align: "right", indices: [1, 2], width: 72, x: at(layout, 1) }]);
    expect(layout.width).toBe(600);
  });

  it("spans the common era, and draws ranges", () => {
    const layout = layoutTimeline([{ label: "Marathon", year: -490 }, { endYear: 476, label: "Rome", year: 27 }], 1000);
    expect(layout.ticks[0].year).toBeLessThanOrEqual(-490);
    expect(layout.points[1].end).toBeGreaterThan(at(layout, 1));
  });

  it("spaces points evenly when one has no year", () => {
    const layout = layoutTimeline([{ label: "A", year: 1200 }, { label: "B" }, { label: "C", year: 1300 }], 1000);
    expect(layout.dated).toBe(false);
    expect(at(layout, 1) - at(layout, 0)).toBeCloseTo(at(layout, 2) - at(layout, 1));
    expect(layout.ticks).toEqual([]);
  });
});

describe("reading progress", () => {
  it("is -1 before the first marker, rests on a marker while its text is read, glides to the next just before it", () => {
    expect(readingProgress([300, 700], 100)).toBe(-1);
    expect(readingProgress([0, 400], 100)).toBe(0);
    expect(readingProgress([0, 400], 280)).toBe(0);
    expect(readingProgress([0, 400], 340)).toBeCloseTo(0.5);
    expect(readingProgress([-500, -100], 100)).toBe(1);
  });

  it("reads in the middle of the text, and sweeps to the bottom in the lesson's last screen", () => {
    // Text visible from 100 to 1100 under the bar.
    expect(readingLine({ bottom: 1100, remaining: 5000, top: 100 })).toBe(600);
    expect(readingLine({ bottom: 1100, remaining: 300, top: 100 })).toBe(800);
    expect(readingLine({ bottom: 1100, remaining: 0, top: 100 })).toBe(1100);
    // A short page, scrolling 200 in all: from the middle at the top to the
    // bottom at the end, evenly.
    expect(readingLine({ bottom: 1100, remaining: 200, scrolled: 0, top: 100 })).toBe(600);
    expect(readingLine({ bottom: 1100, remaining: 100, scrolled: 100, top: 100 })).toBe(850);
    expect(readingLine({ bottom: 1100, remaining: 0, scrolled: 200, top: 100 })).toBe(1100);
    // A long page: as before.
    expect(readingLine({ bottom: 1100, remaining: 300, scrolled: 4000, top: 100 })).toBe(800);
    // One that doesn't scroll at all.
    expect(readingLine({ bottom: 1100, remaining: 0, scrolled: 0, top: 100 })).toBe(1100);
    // Points at 900 and 1000, not reachable by scrolling: passed one by one.
    expect(readingProgress([200, 900, 1000], readingLine({ bottom: 1100, remaining: 300, top: 100 }))).toBeCloseTo(0.17, 2);
    expect(readingProgress([200, 900, 1000], readingLine({ bottom: 1100, remaining: 150, top: 100 }))).toBeCloseTo(1.5);
    expect(readingProgress([200, 900, 1000], readingLine({ bottom: 1100, remaining: 0, top: 100 }))).toBe(2);
  });

  it("moves the bar's now between points, and slides a long bar to keep it in view", () => {
    const layout = layoutTimeline([{ label: "A", year: 0 }, { label: "B", year: 100 }], 1000);
    expect(timelinePosition(layout, -1)).toBe(layout.points[0].x);
    expect(timelinePosition(layout, 0.5)).toBeCloseTo((layout.points[0].x + layout.points[1].x) / 2);
    expect(timelineOffset(layout, 500, 1000)).toBeCloseTo(0);
    const long = { ...layout, width: 3000 };
    expect(timelineOffset(long, 1500, 1000)).toBeCloseTo(1500 - 1000 / 3);
    expect(timelineOffset(long, 2900, 1000)).toBe(2000);
    // The current point stays in the window, with room for its name.
    expect(timelineOffset(long, 1500, 1000, 1200)).toBe(1060);
  });
});

describe("timelineDateText", () => {
  const bce = (year: number) => `${year} BC`;

  it("writes years, ranges and years before the common era", () => {
    expect(timelineDateText({ label: "A", year: 1389 }, bce)).toBe("1389");
    expect(timelineDateText({ endYear: 1918, label: "A", year: 1914 }, bce)).toBe("1914–1918");
    expect(timelineDateText({ label: "A", year: -490 }, bce)).toBe("490 BC");
    expect(timelineDateText({ dateText: "14. vek", label: "A", year: 1350 }, bce)).toBe("14. vek");
    expect(timelineDateText({ label: "A" }, bce)).toBe("");
  });

  it("writes an event's year with the language's ordinal, the dot only at a range's end", () => {
    const ordinal = (year: number) => `${year}.`;
    expect(timelineDateText({ label: "A", year: 1389 }, bce, ordinal)).toBe("1389.");
    expect(timelineDateText({ endYear: 1389, label: "A", year: 1371 }, bce, ordinal)).toBe("1371–1389.");
    expect(timelineDateText({ label: "A", year: -490 }, bce, ordinal)).toBe("490 BC");
  });
});

describe("timelineLabels", () => {
  const layout = (points: { cluster: number | null; x: number }[], clusters: TimelineLayout["clusters"] = [], width = 1000) => ({
    clusters,
    dated: true,
    points: points.map((point) => ({ ...point, end: null })),
    scale: null,
    ticks: [],
    width,
  });

  it("centres every lone point's label under it, at most 120px wide", () => {
    expect(timelineLabels(layout([{ cluster: null, x: 200 }, { cluster: null, x: 600 }]))).toEqual([
      { left: 140, width: 120 },
      { left: 540, width: 120 },
    ]);
  });

  it("keeps a label centred, narrower where a neighbour or the bar's end is close", () => {
    expect(timelineLabels(layout([{ cluster: null, x: 40 }, { cluster: null, x: 110 }]))).toEqual([
      { left: 8, width: 64 },
      { left: 78, width: 64 },
    ]);
  });

  it("keeps a label clear of a cluster's lines, and gives clustered points none", () => {
    const clusters = [{ align: "left" as const, indices: [1, 2], width: 150, x: 300 }];
    const labels = timelineLabels(layout([{ cluster: null, x: 250 }, { cluster: 0, x: 300 }, { cluster: 0, x: 310 }, { cluster: null, x: 500 }], clusters));
    // Centred on 250, up to the cluster's lines (from 284): 68px.
    expect(labels[0]).toEqual({ left: 216, width: 68 });
    expect(labels.slice(1, 3)).toEqual([null, null]);
    expect(labels[3]?.left).toBeGreaterThanOrEqual(456);
  });
});

describe("groupTimelinePoints", () => {
  it("joins a point to the group before it while it falls in that group's room", () => {
    // 0 and 20 touch; 200 is past the cluster's lines (150px from 0) and
    // half a point's room, but touches 230; 420 is past theirs.
    expect(groupTimelinePoints([0, 20, 200, 230, 420])).toEqual([[0, 1], [2, 3], [4]]);
    // Right after a cluster's lines, a point joins it rather than squeeze its label.
    expect(groupTimelinePoints([0, 20, 170])).toEqual([[0, 1, 2]]);
    expect(groupTimelinePoints([300, 0, 10])).toEqual([[1, 2], [0]]);
  });
});

describe("clusterLineWidth", () => {
  it("reserves about its icon, year and name, at most 150px", () => {
    // 16 + 4 + 5 letters of "1389." + 4 + 15 letters, at 6.3px, + 10.
    expect(clusterLineWidth({ label: "Kneginja Milica", year: 1389 })).toBe(150);
    expect(clusterLineWidth({ label: "Bar", year: 1042 })).toBe(Math.ceil(16 + 4 + 5 * 6.3 + 4 + 3 * 6.3 + 10));
    expect(clusterLineWidth({ label: "A name far too long to fit on one line", year: 1042 })).toBe(150);
  });
});

describe("visibleClusterLines", () => {
  const cluster = { align: "left" as const, indices: [4, 5, 6, 7, 8], width: 150, x: 0 };

  it("shows three lines and counts the rest, keeping the current event in view", () => {
    expect(visibleClusterLines(cluster, -1)).toEqual({ hidden: 2, lines: [4, 5, 6] });
    expect(visibleClusterLines(cluster, 8)).toEqual({ hidden: 2, lines: [4, 5, 8] });
    expect(visibleClusterLines({ ...cluster, indices: [1, 2] }, 2)).toEqual({ hidden: 0, lines: [1, 2] });
  });
});

// SLJ-259: what kind of event it is, in the teacher's words.
describe("event types", () => {
  const iconName = (icon: string) => `named:${icon}`;

  it("keeps a type and writes it before the icon", () => {
    const line = '{"label":"Rasa","year":1166,"type":"Veliki župan","icon":"prince"}';
    expect(parseTimelineMarker(line)).toEqual({ icon: "prince", label: "Rasa", type: "Veliki župan", year: 1166 });
    expect(serializeTimelineMarker({ icon: "prince", label: "Rasa", type: "Veliki župan", year: 1166 })).toBe(line);
    expect(parseTimelineMarker('{"label":"A","type":""}')).toEqual({ label: "A" });
  });

  it("names the type as written, else by a named icon, else not at all", () => {
    expect(timelineTypeName({ icon: "battle", label: "A", type: " Opsada " }, iconName)).toBe("Opsada");
    expect(timelineTypeName({ icon: "battle", label: "A" }, iconName)).toBe("named:battle");
    expect(timelineTypeName({ icon: "flask-conical", label: "A" }, iconName)).toBeUndefined();
    expect(timelineTypeName({ label: "A" }, iconName)).toBeUndefined();
  });

  it("finds a lesson's points in its text", () => {
    const markdown = [
      "[matko-block]: <> (markdown)",
      "Tekst.",
      "[matko-block]: <> (timeline)",
      '{"label":"A","year":1}',
      "",
      "[matko-block]: <> (timeline-bar)",
      '{"periods":[]}',
      "[matko-block]: <> (timeline)",
      "",
      '{"label":"B","type":"Otkriće"}',
      "[matko-block]: <> (timeline)",
      "not json",
    ].join("\n");
    expect(timelineMarkersInMarkdown(markdown)).toEqual([{ label: "A", year: 1 }, { label: "B", type: "Otkriće" }]);
  });

  it("lists the types in use once each, with the first icon given", () => {
    expect(
      timelineTypesInUse(
        [
          { label: "1", type: "Element" },
          { icon: "atom", label: "2", type: "element" },
          { icon: "battle", label: "3" },
          { icon: "flask-conical", label: "4" },
          { icon: "swords", label: "5", type: "Element" },
        ],
        iconName,
      ),
    ).toEqual([
      { icon: "atom", name: "Element" },
      { icon: "battle", name: "named:battle" },
    ]);
  });
});

// SLJ-260: a bar of steps in order, without a time scale.
describe("steps", () => {
  it("reads and writes the bar's scale, and nothing but steps", () => {
    const line = '{"scale":"steps","periods":[]}';
    expect(parseTimelineBar(line)).toEqual({ periods: [], scale: "steps" });
    expect(serializeTimelineBar({ periods: [], scale: "steps" })).toBe(line);
    expect(parseTimelineBar('{"scale":"time","periods":[]}')).toEqual({ periods: [] });
    expect(parseTimelineBar('{"scale":"weeks","periods":[]}')).toEqual({ periods: [] });
  });

  it("shows the events without their years, as steps, and leaves them as they are by year", () => {
    const events = [
      { dateText: "Day 1", label: "Mix", year: 2001 },
      { endYear: 2003, label: "Wait", year: 2002 },
    ];
    expect(timelineEventsAsShown(events, { periods: [], scale: "steps" })).toEqual([
      { dateText: "Day 1", label: "Mix" },
      { label: "Wait" },
    ]);
    expect(timelineEventsAsShown(events, { periods: [] })).toBe(events);
    expect(timelineEventsAsShown(events, null)).toBe(events);
    // The lesson's own events keep their years.
    expect(events[0].year).toBe(2001);
    // Laid out as steps: evenly, with no scale.
    const layout = layoutTimeline(timelineEventsAsShown(events, { periods: [], scale: "steps" }), 600);
    expect(layout.dated).toBe(false);
    expect(layout.scale).toBeNull();
  });
});
