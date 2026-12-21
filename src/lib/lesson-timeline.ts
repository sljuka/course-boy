// A lesson's timeline (SLJ-35): a bar at the top of the lesson that moves
// through time as the student reads. Its points are `timeline` blocks the
// teacher puts into the lesson, each marking where in the text the lesson
// reaches that moment: a label, a year (negative before the common era), an
// optional end year (a war, a reign), how the date is written when a year
// alone isn't it ("14th century", "around 1200"), a caption, a small picture
// from the course's own files, and what kind of event it is: a type the
// teacher names ("Bitka", "Element discovered") and an icon from the app's set
// (SLJ-259, src/lib/timeline-icon-set.ts). With a picture, the icon is a badge
// on it (SLJ-250): the new king's portrait with a crown.
//
// Stored as one line of JSON after the block's marker (see "Lesson block
// markers" in docs/contracts.md):
//   [matko-block]: <> (timeline)
//   {"label":"Kosovska bitka","year":1389,"image":"knez-lazar-3fa1c2d9.png"}
//
// The bar itself can be set up by a `timeline-bar` block (SLJ-252), one per
// lesson (the first counts), anywhere in it: the range of years it
// shows (`from`, `to`; a missing end, or a point outside, stays automatic),
// the lettering of period names (`font`: "serif", or sans when absent) and periods, spans of time drawn as colored bands above the events. Periods
// aren't steps in reading: the bar doesn't stop at them. With `"scale":
// "steps"` (SLJ-260) the bar has no time scale: its events are steps in the
// lesson's order (an experiment's, a story's), evenly spaced, and years and
// periods are ignored.
//   [matko-block]: <> (timeline-bar)
//   {"from":1100,"to":1500,"periods":[{"label":"Carstvo","year":1346,"endYear":1371,"color":"violet"}]}

// The icons that have a name of their own (SLJ-35, SLJ-250): who (a ruler, a
// person) or what happened (a battle, a coronation). Their name is the
// event's type when the teacher hasn't written one. Every other icon of the
// set (timeline-icon-set.ts, SLJ-259) is a Lucide name and has no name of its
// own. Versions before SLJ-259 knew only these, and dropped any other icon.
export const TIMELINE_ICONS = [
  "emperor",
  "king",
  "prince",
  "person",
  "battle",
  "fortress",
  "church",
  "document",
  "state",
  "migration",
  "coronation",
  "treaty",
  "founding",
  "death",
  "discovery",
  "uprising",
] as const;
export type TimelineIcon = (typeof TIMELINE_ICONS)[number];

// A period's colors, drawn by the app at a strength readable in light and
// dark themes. New ones go at the end: a version that doesn't know a color
// shows the first.
export const TIMELINE_COLORS = ["red", "amber", "green", "teal", "blue", "violet"] as const;
export type TimelineColor = (typeof TIMELINE_COLORS)[number];

export type TimelineMarker = {
  caption?: string;
  // Shown instead of the year, e.g. "14. vek", "oko 1200".
  dateText?: string;
  endYear?: number;
  // In the circle, or a badge on the picture: a name from the icon set
  // (timeline-icon-set.ts). One this version doesn't know is kept, and drawn
  // as no icon.
  icon?: string;
  // A course asset's filename.
  image?: string;
  imageAlt?: string;
  label: string;
  // What kind of event it is, in the teacher's words (SLJ-259): "Bitka",
  // "Element discovered". Without one, a named icon's name stands in.
  type?: string;
  // Placement on the bar; negative before the common era (490 BC = -490).
  year?: number;
};

const TEXT_FIELDS = ["caption", "dateText", "image", "imageAlt", "label", "type"] as const;
// What an icon name looks like (a Lucide name, or a named icon's id); a newer
// version's names are kept so editing here doesn't drop them.
const ICON_NAME = /^[a-z][a-z0-9-]{0,47}$/;

export function isNamedTimelineIcon(icon: unknown): icon is TimelineIcon {
  return (TIMELINE_ICONS as readonly unknown[]).includes(icon);
}
const YEAR_FIELDS = ["endYear", "year"] as const;

const isYear = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && Math.abs(value) <= 1_000_000;

// A span of time on the bar (SLJ-252): a band from `year` to `endYear`.
export type TimelinePeriod = {
  color?: TimelineColor;
  endYear: number;
  label: string;
  year: number;
};

// The lettering of periods' names: sans (the app's, default) or serif (a
// book face from the system; both cover Serbian Latin and Cyrillic).
export const TIMELINE_FONTS = ["sans", "serif"] as const;
export type TimelineFont = (typeof TIMELINE_FONTS)[number];

// How the bar places events: by their years on a time scale (absent), or as
// steps in the lesson's order (SLJ-260).
export const TIMELINE_SCALES = ["time", "steps"] as const;
export type TimelineScale = (typeof TIMELINE_SCALES)[number];

// The lesson's `timeline-bar` block.
export type TimelineBar = {
  // Periods' names in this lettering (absent: sans).
  font?: TimelineFont;
  // The range of years the bar shows at least.
  from?: number;
  periods: TimelinePeriod[];
  // Steps in order, without a time scale (absent: by year).
  scale?: "steps";
  to?: number;
};

// The bar in a block's body, or null when it isn't one. A period missing its
// name or years is dropped, and so is a color this version doesn't know.
export function parseTimelineBar(source: string): TimelineBar | null {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const bar: TimelineBar = { periods: [] };
  if (isYear(record.from)) bar.from = record.from;
  if (isYear(record.to)) bar.to = record.to;
  if (record.font === "serif") bar.font = "serif";
  if (record.scale === "steps") bar.scale = "steps";
  for (const item of Array.isArray(record.periods) ? record.periods : []) {
    if (!item || typeof item !== "object") continue;
    const period = item as Record<string, unknown>;
    if (typeof period.label !== "string" || !isYear(period.year) || !isYear(period.endYear)) continue;
    bar.periods.push({
      ...((TIMELINE_COLORS as readonly unknown[]).includes(period.color) ? { color: period.color as TimelineColor } : {}),
      endYear: period.endYear,
      label: period.label,
      year: period.year,
    });
  }
  return bar;
}

// Keys in a fixed order, empty fields left out.
export function serializeTimelineBar(bar: TimelineBar): string {
  const ordered: Record<string, unknown> = {};
  if (isYear(bar.from)) ordered.from = bar.from;
  if (isYear(bar.to)) ordered.to = bar.to;
  if (bar.font === "serif") ordered.font = bar.font;
  if (bar.scale === "steps") ordered.scale = bar.scale;
  ordered.periods = bar.periods.map((period) => ({
    label: period.label,
    year: period.year,
    endYear: period.endYear,
    ...(period.color ? { color: period.color } : {}),
  }));
  return JSON.stringify(ordered);
}

// The marker in a block's body, or null when it isn't one (a newer version's
// fields are dropped; the block is kept as unknown only when it can't be read).
export function parseTimelineMarker(source: string): TimelineMarker | null {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.label !== "string") return null;

  const marker: TimelineMarker = { label: record.label };
  for (const field of TEXT_FIELDS) {
    if (field !== "label" && typeof record[field] === "string" && record[field] !== "") marker[field] = record[field];
  }
  for (const field of YEAR_FIELDS) {
    if (isYear(record[field])) marker[field] = record[field];
  }
  if (typeof record.icon === "string" && ICON_NAME.test(record.icon)) marker.icon = record.icon;
  return marker;
}

// Keys in a fixed order, empty fields left out, so saving an unchanged
// marker writes the same line.
export function serializeTimelineMarker(marker: TimelineMarker): string {
  const ordered: Record<string, string | number> = { label: marker.label };
  if (isYear(marker.year)) ordered.year = marker.year;
  if (isYear(marker.endYear)) ordered.endYear = marker.endYear;
  for (const field of ["dateText", "caption", "image", "imageAlt", "type", "icon"] as const) {
    if (marker[field]) ordered[field] = marker[field];
  }
  return JSON.stringify(ordered);
}

// The events as the bar places them: as steps (SLJ-260), without their
// years, so they're spaced evenly in the lesson's order and show only the
// date as written, if any.
export function timelineEventsAsShown(markers: TimelineMarker[], bar: TimelineBar | null): TimelineMarker[] {
  if (bar?.scale !== "steps") return markers;
  return markers.map((marker) => {
    const shown = { ...marker };
    delete shown.year;
    delete shown.endYear;
    return shown;
  });
}

// The event's type as shown: the teacher's, else its named icon's name
// (`iconName`, in the student's language), else none.
export function timelineTypeName(marker: TimelineMarker, iconName: (icon: TimelineIcon) => string): string | undefined {
  const own = marker.type?.trim();
  if (own) return own;
  return isNamedTimelineIcon(marker.icon) ? iconName(marker.icon) : undefined;
}

// Every timeline point in a lesson's text (its markdown as stored), in order.
export function timelineMarkersInMarkdown(markdown: string): TimelineMarker[] {
  const lines = markdown.split(/\r?\n/);
  const markers: TimelineMarker[] = [];
  lines.forEach((line, index) => {
    if (line.trim() !== "[matko-block]: <> (timeline)") return;
    const body = lines.slice(index + 1).find((next) => next.trim() !== "");
    const marker = body === undefined ? null : parseTimelineMarker(body.trim());
    if (marker) markers.push(marker);
  });
  return markers;
}

// The types a course's events already have (SLJ-259), for the editor to
// suggest: each name once (the first spelling, case aside), with the icon
// its first event with an icon has, in the order they first appear.
export function timelineTypesInUse(
  markers: TimelineMarker[],
  iconName: (icon: TimelineIcon) => string,
): { icon?: string; name: string }[] {
  const types = new Map<string, { icon?: string; name: string }>();
  for (const marker of markers) {
    const name = timelineTypeName(marker, iconName);
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const known = types.get(key);
    if (!known) types.set(key, { ...(marker.icon ? { icon: marker.icon } : {}), name });
    else if (!known.icon && marker.icon) known.icon = marker.icon;
  }
  return [...types.values()];
}

// The bar is laid out in pixels for the room it has (`viewport`). Events
// close in time make a cluster (SLJ-256): one stem, and a line per event with
// a small icon, its year and its name. The bar stretches (wider than the
// window, it slides as the student reads) only as far as it must to keep a
// cluster to CLUSTER_LINES events.

// Points and ticks keep this far from the bar's ends: half a label, so an
// end point's year and name fit centred under it.
const EDGE = 60;
// Room a lone point needs from the next one, for its year and name under it.
// Closer, they make a cluster.
export const POINT_GAP = 76;
// A lone point's year and name: at most this wide, this far from the next.
export const LABEL_WIDTH = 120;
const LABEL_GAP = 6;
// A cluster's lines: at most this wide (a name is cut off with "…"), and at
// most this many before a "+N" line holds the rest.
export const CLUSTER_WIDTH = 150;
export const CLUSTER_LINES = 3;
// How far the bar may stretch to keep clusters small.
const MAX_PX_PER_YEAR = 20;
// Ticks (short lines) at least this far apart; every LABEL_EVERY-th one has
// its year, and the scale starts and ends on one of those.
const MIN_TICK_GAP = 14;
const LABEL_EVERY = 5;

// Steps whose labelled ticks (every fifth) land on round years: 5, 10, 50, 100, …
const TICK_STEPS = [1, 2, 10, 20, 100, 200, 1000, 2000, 10_000];

export type TimelineCluster = {
  // Its lines hang right of the stem, or, near the bar's right end, left of it.
  align: "left" | "right";
  // The events in it, earliest first (the top line).
  indices: number[];
  // About how wide its widest line is (`clusterLineWidth`).
  width: number;
  // Where its stem stands: the earliest event's place.
  x: number;
};

export type TimelineLayout = {
  clusters: TimelineCluster[];
  // Whether points sit by their dates (all have a year) or just in order.
  dated: boolean;
  // Each marker's place on the bar in pixels, its range's end, and the
  // cluster it's in (an index into `clusters`), or null standing alone.
  points: { cluster: number | null; end: number | null; x: number }[];
  // Where a year is on the bar: x = EDGE + (year - first) * pxPerYear (null
  // when the points have no years).
  scale: { first: number; pxPerYear: number } | null;
  // Every tick, and whether it has its year written under it.
  ticks: { label: boolean; x: number; year: number }[];
  // The whole bar's width; wider than `viewport` when it scrolls.
  width: number;
};

// About how wide an event's cluster line is: its icon, year and name at
// 11px (about 6px a letter, bold for the current one), with a little to
// spare, at most CLUSTER_WIDTH. Only reserves room: the line itself is as
// wide as its text.
export function clusterLineWidth(marker: TimelineMarker): number {
  const letter = 6.3;
  const year = isYear(marker.year) ? String(Math.abs(marker.year)).length + (marker.year < 0 ? 7 : 1) : 0;
  const name = marker.label.length || 10;
  return Math.min(CLUSTER_WIDTH, Math.ceil(16 + 4 + (year ? year * letter + 4 : 0) + name * letter + 10));
}

// Events left to right (by place, whatever the lesson's order): each joins
// the group before it while it falls inside that group's room: a lone
// point's POINT_GAP, or a cluster's widest line (`widths`, by event) plus
// half of POINT_GAP, so a point after a cluster has room for its label.
export function groupTimelinePoints(xs: number[], widths: number[] = xs.map(() => CLUSTER_WIDTH)): number[][] {
  const order = xs.map((_, index) => index).sort((a, b) => xs[a] - xs[b] || a - b);
  const groups: number[][] = [];
  let right = -Infinity;
  for (const index of order) {
    const current = groups.at(-1);
    if (current && xs[index] < right) {
      current.push(index);
      right = xs[current[0]] + Math.max(...current.map((member) => widths[member])) + POINT_GAP / 2;
    } else {
      groups.push([index]);
      right = xs[index] + POINT_GAP;
    }
  }
  return groups;
}

// `range`: years the bar shows at least (the lesson's `timeline-bar`).
export function layoutTimeline(
  markers: TimelineMarker[],
  viewport: number,
  range: { from?: number; to?: number } = {},
): TimelineLayout {
  const room = Math.max(viewport - 2 * EDGE, 1);
  const dated = markers.length > 0 && markers.every((marker) => isYear(marker.year));

  if (!dated) {
    const width = Math.max(viewport, 2 * EDGE + (markers.length - 1) * POINT_GAP * 1.25);
    const last = Math.max(1, markers.length - 1);
    const points = markers.map((_, index) => ({
      cluster: null,
      end: null,
      x: markers.length === 1 ? width / 2 : EDGE + ((width - 2 * EDGE) * index) / last,
    }));
    return { clusters: [], dated: false, points, scale: null, ticks: [], width };
  }

  const years = [
    ...markers.flatMap((marker) => [marker.year as number, ...(isYear(marker.endYear) ? [marker.endYear] : [])]),
    ...(isYear(range.from) ? [range.from] : []),
    ...(isYear(range.to) ? [range.to] : []),
  ];
  const earliest = Math.min(...years);
  const latest = Math.max(...years);
  const spanYears = Math.max(latest - earliest, 1);

  // The scale for at least `pxPerYear` pixels a year: it starts and ends on
  // the nearest labelled ticks outside the events, and never leaves the
  // window part empty.
  const fit = room / spanYears;
  const scaleFor = (pxPerYear: number) => {
    const tickScale = Math.max(pxPerYear, fit);
    const step = TICK_STEPS.find((candidate) => candidate * tickScale >= MIN_TICK_GAP) ?? TICK_STEPS[TICK_STEPS.length - 1];
    const labelStep = step * LABEL_EVERY;
    const first = Math.floor(earliest / labelStep) * labelStep;
    const last = Math.max(Math.ceil(latest / labelStep) * labelStep, first + labelStep);
    const scale = Math.max(pxPerYear, room / (last - first));
    const at = (year: number) => EDGE + (year - first) * scale;
    return { at, first, last, pxPerYear: scale, step };
  };

  // Fit the window, then stretch until no cluster has more than CLUSTER_LINES
  // events, as far as MAX_PX_PER_YEAR allows. A cluster whose years are too
  // close to split even then keeps its "+N" line and doesn't stretch the bar.
  const yearOf = (index: number) => markers[index].year as number;
  const splittable = (group: number[]) =>
    group.length > CLUSTER_LINES && (yearOf(group[group.length - 1]) - yearOf(group[0])) * MAX_PX_PER_YEAR > CLUSTER_WIDTH;
  let pxPerYear = 0;
  let scale = scaleFor(pxPerYear);
  const lineWidths = markers.map(clusterLineWidth);
  let groups = groupTimelinePoints(markers.map((marker) => scale.at(marker.year as number)), lineWidths);
  while (groups.some(splittable) && pxPerYear < MAX_PX_PER_YEAR) {
    pxPerYear = Math.min(Math.max(pxPerYear, fit) * 1.25, MAX_PX_PER_YEAR);
    scale = scaleFor(pxPerYear);
    groups = groupTimelinePoints(markers.map((marker) => scale.at(marker.year as number)), lineWidths);
  }

  const { at, first, last, pxPerYear: finalScale, step } = scale;
  const ticks: TimelineLayout["ticks"] = [];
  if (latest > earliest) {
    for (let year = first, index = 0; year <= last; year += step, index += 1) {
      ticks.push({ label: index % LABEL_EVERY === 0, x: at(year), year });
    }
  }

  let width = at(last) + EDGE;
  const points: TimelineLayout["points"] = markers.map((marker) => ({
    cluster: null,
    end: isYear(marker.endYear) && marker.endYear > (marker.year as number) ? at(marker.endYear) : null,
    x: at(marker.year as number),
  }));
  const clusters: TimelineCluster[] = [];
  let previousRight = -Infinity;
  for (const group of groups) {
    const x = points[group[0]].x;
    if (group.length === 1) {
      previousRight = x + POINT_GAP / 2;
      continue;
    }
    // Near the right end the lines hang left of the stem, when there's room
    // there; else the bar grows to hold them.
    const lines = Math.max(...group.map((index) => lineWidths[index]));
    let align: TimelineCluster["align"] = "left";
    if (x + lines > width - EDGE / 2) {
      if (x - lines >= previousRight) align = "right";
      else width = x + lines + EDGE;
    }
    for (const index of group) points[index].cluster = clusters.length;
    clusters.push({ align, indices: group, width: lines, x });
    previousRight = align === "left" ? x + lines : x + POINT_GAP / 2;
  }

  return { clusters, dated: true, points, scale: { first, pxPerYear: finalScale }, ticks, width };
}

export type TimelineBand = {
  // Whether it goes on past the bar's ends (its edge is faded, not square).
  cutEnd: boolean;
  cutStart: boolean;
  // The period's index in the list given.
  index: number;
  left: number;
  right: number;
  // Its row from the top: overlapping periods stack.
  row: number;
};

// Periods' bands on a laid-out bar (SLJ-252): from the start year to the end
// year, cut at the bar's ends (the bar is laid out for the points and the
// range, so a long period doesn't squeeze them), each in the first row where
// it doesn't overlap another. One off the bar, or ending before it starts,
// has none.
export function layoutTimelineBands(periods: TimelinePeriod[], layout: TimelineLayout): TimelineBand[] {
  const { scale } = layout;
  if (!scale) return [];
  const at = (year: number) => EDGE + (year - scale.first) * scale.pxPerYear;
  const spans = periods.flatMap((period, index) => {
    if (period.endYear <= period.year) return [];
    const start = at(period.year);
    const end = at(period.endYear);
    if (end <= 0 || start >= layout.width) return [];
    return [{ cutEnd: end > layout.width, cutStart: start < 0, index, left: Math.max(start, 0), right: Math.min(end, layout.width) }];
  });
  spans.sort((a, b) => a.left - b.left || b.right - a.right || a.index - b.index);
  const rowEnds: number[] = [];
  const bands = spans.map((span) => {
    let row = rowEnds.findIndex((end) => end <= span.left);
    if (row === -1) row = rowEnds.length;
    rowEnds[row] = span.right;
    return { ...span, row };
  });
  return bands.sort((a, b) => a.index - b.index);
}

// Every lone point's year and name, in a box under it (SLJ-256): centred on
// the point, at most LABEL_WIDTH wide, and narrower where a neighbour's box,
// a cluster's lines or the bar's end is closer on either side. A name that
// doesn't fit is cut off with "…". Clustered points (null) have their lines.
export function timelineLabels(layout: TimelineLayout): ({ left: number; width: number } | null)[] {
  // What each lone point's box may not cross on each side.
  const order = layout.points.map((_, index) => index).sort((a, b) => layout.points[a].x - layout.points[b].x || a - b);
  const occupants = order.flatMap((index) => {
    const point = layout.points[index];
    if (point.cluster === null) return [{ index, left: point.x, right: point.x }];
    const cluster = layout.clusters[point.cluster];
    if (cluster.indices[0] !== index) return [];
    return cluster.align === "left"
      ? [{ index: -1, left: cluster.x - 10, right: cluster.x + cluster.width }]
      : [{ index: -1, left: cluster.x - cluster.width, right: cluster.x + 10 }];
  });
  const labels: ({ left: number; width: number } | null)[] = layout.points.map(() => null);
  occupants.forEach((occupant, position) => {
    if (occupant.index === -1) return;
    const x = occupant.left;
    const before = occupants[position - 1];
    const after = occupants[position + 1];
    // A lone neighbour gets half the space between; a cluster keeps its lines.
    const low = Math.max(0, before ? (before.index === -1 ? before.right + LABEL_GAP : (before.right + x + LABEL_GAP) / 2) : 0);
    const high = Math.min(layout.width, after ? (after.index === -1 ? after.left - LABEL_GAP : (x + after.left - LABEL_GAP) / 2) : layout.width);
    const width = Math.max(0, Math.min(LABEL_WIDTH, 2 * Math.min(x - low, high - x)));
    labels[occupant.index] = { left: x - width / 2, width };
  });
  return labels;
}

// The lines a cluster shows: its first CLUSTER_LINES events, with the current
// one swapped in for the last when it's further on, and how many more the
// "+N" line holds.
export function visibleClusterLines(cluster: TimelineCluster, active: number): { hidden: number; lines: number[] } {
  if (cluster.indices.length <= CLUSTER_LINES) return { hidden: 0, lines: cluster.indices };
  const lines = cluster.indices.slice(0, CLUSTER_LINES);
  if (cluster.indices.includes(active) && !lines.includes(active)) lines[CLUSTER_LINES - 1] = active;
  return { hidden: cluster.indices.length - CLUSTER_LINES, lines };
}

// Where the bar's "now" is, in pixels, for a reading position: `progress` is
// the marker index the reader is at, with the fraction of the way to the
// next one (1.5 = halfway between the second and third). Before the first
// marker it's the first point; past the last, the last.
export function timelinePosition(layout: TimelineLayout, progress: number): number {
  const { points } = layout;
  if (points.length === 0) return 0;
  const clamped = Math.min(Math.max(progress, 0), points.length - 1);
  const index = Math.floor(clamped);
  const next = points[Math.min(index + 1, points.length - 1)];
  return points[index].x + (next.x - points[index].x) * (clamped - index);
}

// How far the bar slides so "now" sits a third of the way into the window,
// never past either end, and never so far that the current point (`activeX`,
// with its name beside it) leaves the window on the left.
export function timelineOffset(layout: TimelineLayout, now: number, viewport: number, activeX?: number): number {
  const wanted = activeX === undefined ? now - viewport / 3 : Math.min(now - viewport / 3, activeX - ACTIVE_ROOM);
  return Math.min(Math.max(wanted, 0), Math.max(layout.width - viewport, 0));
}

// Room kept left of the current point for its year and name.
const ACTIVE_ROOM = 140;

// Where the reader is: a line READING_LINE of the way down the text under
// the bar (`top` to `bottom`, from the top of the window). Over the last
// stretch of scrolling (`remaining`: how much more the page can scroll,
// `scrolled`: how far it has) the line moves down to the bottom, so the last
// points are passed one by one rather than all at once when the page stops.
// That stretch is the last screen's lower half, or the whole of a short page,
// which still starts with the line in the middle.
const READING_LINE = 0.5;

export function readingLine({
  bottom,
  remaining,
  scrolled = Infinity,
  top,
}: {
  bottom: number;
  remaining: number;
  scrolled?: number;
  top: number;
}): number {
  const middle = top + (bottom - top) * READING_LINE;
  const stretch = Math.min(scrolled + remaining, bottom - middle);
  // A page that doesn't scroll: everything on it is in view, so read.
  if (stretch <= 0) return bottom;
  return middle + (bottom - middle) * Math.min(1, Math.max(0, 1 - remaining / stretch));
}

// The reading progress from where the markers are on screen: `tops` are
// their distances from the top of the window, in document order, and `line`
// is the reading line's (`readingLine`). -1 before the first marker. Whole
// while a point's part of the text is read; fractional only while gliding
// to the next point, in the last GLIDE pixels before its place reaches the
// line.
const GLIDE = 120;

export function readingProgress(tops: number[], line: number): number {
  if (tops.length === 0) return -1;
  if (line < tops[0]) return -1;
  for (let index = tops.length - 1; index >= 0; index -= 1) {
    if (tops[index] <= line) {
      const next = tops[index + 1];
      if (next === undefined || next <= tops[index]) return index;
      // Rests on this point while its part of the text is read, and glides
      // to the next only in the last GLIDE pixels before it reaches the line.
      const glide = Math.min(GLIDE, next - tops[index]);
      return index + Math.min(1, Math.max(0, (line - (next - glide)) / glide));
    }
  }
  return -1;
}

// How a year is written: as it is in the common era, through `bce` before it
// (490 BC is year -490; `bce` gets 490 and words it in the student's language).
// A year as written: `bce` writes one before the common era, `ce` one after
// it. An event's year in Serbian is an ordinal ("1389."); the scale's ticks
// keep the plain number (`String`).
export function timelineYearText(
  year: number,
  bce: (year: number) => string,
  ce: (year: number) => string = String,
): string {
  return year < 0 ? bce(-year) : ce(year);
}

// A marker's date as shown: its own wording when it has one ("14. vek"),
// else its year, or its years for a range ("1914–1918"; in Serbian
// "1914–1918.", the dot only at the end).
export function timelineDateText(
  marker: TimelineMarker,
  bce: (year: number) => string,
  ce: (year: number) => string = String,
): string {
  if (marker.dateText) return marker.dateText;
  if (!isYear(marker.year)) return "";
  if (!(isYear(marker.endYear) && marker.endYear > marker.year)) return timelineYearText(marker.year, bce, ce);
  const start = marker.year < 0 ? bce(-marker.year) : String(marker.year);
  return `${start}–${timelineYearText(marker.endYear, bce, ce)}`;
}
