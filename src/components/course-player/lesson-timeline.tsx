import { type ReactElement, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { courseFontVariable, useCourseStyle, usesCourseFont } from "@/lib/use-course-style";
import { useTranslation } from "react-i18next";

import { Ellipsis, MoreHorizontal } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLargeLessonText } from "@/lib/use-large-lesson-text";
import {
  Timeline,
  TimelineBand,
  TimelineBandName,
  TimelineClusterIcon,
  TimelineClusterLine,
  TimelineClusterName,
  TimelineClusterYear,
  TimelineFill,
  TimelinePoint,
  TimelinePointBadge,
  TimelinePointImage,
  TimelinePointName,
  TimelinePointYear,
  TimelineRange,
  TimelineStem,
  TimelineStrip,
  TimelineTick,
  TimelineTickMark,
  TimelineTrack,
} from "@/components/ui/timeline";
import { TIMELINE_ICON_COMPONENTS } from "@/components/course-player/timeline-icons";
import { matkoAssetUrl } from "@matko/course/course-assets";
import {
  CLUSTER_WIDTH,
  layoutTimeline,
  layoutTimelineBands,
  readingLine,
  readingProgress,
  type TimelineBar,
  type TimelineMarker,
  timelineDateText,
  timelineOffset,
  timelinePosition,
  timelineYearText,
  timelineLabels,
  visibleClusterLines,
} from "@/lib/lesson-timeline";

// The selector of a timeline point's place in the lesson: the empty element
// the `timeline` block renders for students (see timeline-block.tsx).
export const TIMELINE_MARKER_SELECTOR = "[data-timeline-marker]";

// A lone point is centred POINT_Y below the top margin (TOP), its year and
// name under it from YEAR_Y; they need POINT_ROOM above the track. A cluster's lines are LINE_HEIGHT apart,
// the lowest just above the track.
const POINT_Y = 18;
const YEAR_Y = 36;
const POINT_ROOM = 78;
// A lone point's stem starts under its year and name (two lines), which have
// no background, so periods' bands show through them.
const STEM_Y = YEAR_Y + 34;
const LINE_HEIGHT = 18;
const TOP = 8;
// Periods' bands (SLJ-252) take a row each at the top, BAND_ROW apart; the
// events start under them.
const BAND_ROW = 28;
const BAND_TOP = 4;
// A period's name keeps clear of the "…" menu at the bar's right end.
const MENU_ROOM = 40;

// The bar at the top of a lesson with timeline points (SLJ-35). It follows the
// reading: as each point's place in the text scrolls up under the bar, the
// bar's "now" moves to it, sliding between points in step with the scroll,
// and a bar longer than the window slides along to keep "now" in view.
// Events close in time make a cluster: a line each. A point or line opens its place in the lesson. `contentRef` holds the lesson's
// rendered blocks, where the points' places are, in the same order as
// `markers`. The lesson's `timeline-bar` block (`bar`, SLJ-252) sets the range
// of years shown and the periods, bands above the events.
export function LessonTimeline({
  bar,
  contentRef,
  courseId,
  markers: points,
}: {
  bar: TimelineBar | null;
  contentRef: RefObject<HTMLDivElement | null>;
  courseId: string;
  markers: TimelineMarker[];
}) {
  const { t } = useTranslation();
  // Period names in the course's own font when its teacher chose it there
  // (SLJ-258); it wins over the block's own lettering. lesson-blocks.tsx loads it.
  const courseStyle = useCourseStyle(courseId);
  const periodsInCourseFont = usesCourseFont(courseStyle, "periods");
  const barRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(-1);
  const [viewport, setViewport] = useState(0);
  const periods = useMemo(() => bar?.periods ?? [], [bar]);
  const layout = useMemo(() => layoutTimeline(points, viewport, { from: bar?.from, to: bar?.to }), [points, viewport, bar]);
  const bands = useMemo(() => layoutTimelineBands(periods, layout), [periods, layout]);
  const [largeText, setLargeText] = useLargeLessonText();

  // The bar's width decides how far it stretches.
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const observer = new ResizeObserver(() => setViewport(bar.clientWidth));
    observer.observe(bar);
    setViewport(bar.clientWidth);
    return () => observer.disconnect();
  }, []);
  const bce = (year: number) => t("lessonTimeline.yearBce", { year });
  // An event's year: "1389." in Serbian; the scale's ticks keep the number.
  const eventYear = (year: number) => t("lessonTimeline.eventYear", { year });
  // An event's date as the bar shows it: its own wording when the teacher gave
  // one ("oko 830–850.", "7. vek"), so an uncertain date doesn't look exact;
  // otherwise its year.
  const markerDateLabel = (marker: TimelineMarker) =>
    marker.dateText || timelineYearText(marker.year!, bce, eventYear);

  useEffect(() => {
    let frame = 0;
    // In the lesson's last screen the bar only moves forward while the
    // student scrolls down, or a picture loads: a picture loading further
    // down makes the page longer, which moves the reading line back up
    // there. Elsewhere it follows the text, also when pictures above load and
    // move the points' places down.
    let lastScrollTop = 0;
    let layoutChanged = false;

    function measure() {
      frame = 0;
      const bar = barRef.current;
      const content = contentRef.current;
      if (!bar || !content) return;
      const places = [...content.querySelectorAll<HTMLElement>(TIMELINE_MARKER_SELECTOR)];
      const text = visibleText(bar);
      const next = readingProgress(places.map((place) => place.getBoundingClientRect().top), readingLine(text));
      const scrollTop = scrollParent(bar)?.scrollTop ?? 0;
      const forwardOnly = (scrollTop > lastScrollTop || layoutChanged) && text.remaining < text.bottom - text.top;
      lastScrollTop = scrollTop;
      layoutChanged = false;
      setProgress((previous) => (forwardOnly ? Math.max(previous, next) : next));
    }

    function schedule() {
      if (frame === 0) frame = requestAnimationFrame(measure);
    }

    // The lesson's height changes as its pictures load.
    const content = contentRef.current;
    const resized = new ResizeObserver(() => {
      layoutChanged = true;
      schedule();
    });
    if (content) resized.observe(content);

    measure();
    // Scroll events don't bubble; capturing them on the document hears
    // whichever element scrolls the lesson.
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      document.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      resized.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [contentRef, points]);

  function goTo(index: number) {
    const place = contentRef.current?.querySelectorAll<HTMLElement>(TIMELINE_MARKER_SELECTOR)[index];
    const bar = barRef.current;
    if (!place || !bar) return;
    // Lands just above the reading line, where it counts as reached.
    const { top } = visibleText(bar);
    const line = readingLine({ ...visibleText(bar), remaining: Infinity });
    place.style.scrollMarginTop = `${line - top + bar.offsetHeight - 8}px`;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    place.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  const active = progress < 0 ? -1 : Math.floor(progress);
  const labels = timelineLabels(layout);
  const now = timelinePosition(layout, progress);
  // A cluster's lines: one per event, plus "+N" holding the rest.
  const clusterLines = layout.clusters.map((cluster) => visibleClusterLines(cluster, active));
  const mostLines = Math.max(0, ...clusterLines.map(({ hidden, lines }) => lines.length + (hidden > 0 ? 1 : 0)));
  const bandRows = bands.length === 0 ? 0 : Math.max(...bands.map((band) => band.row)) + 1;
  // The events start under the last row's name, overlapping it a little
  // (they draw on top).
  const top = bandRows === 0 ? TOP : BAND_TOP + (bandRows - 1) * BAND_ROW + 24;
  const trackY = top + Math.max(POINT_ROOM, mostLines * LINE_HEIGHT + 4);
  const offset = timelineOffset(layout, now, viewport, layout.points[active]?.x);
  // A cluster's rows, earliest event at the top down to the latest, then
  // "+N" (the later ones it holds) just above the track.
  const rowCount = ({ hidden, lines }: { hidden: number; lines: number[] }) => lines.length + (hidden > 0 ? 1 : 0);
  const rowY = (rows: number, row: number) => trackY - 4 - LINE_HEIGHT / 2 - (rows - 1 - row) * LINE_HEIGHT;
  const titleOf = (marker: TimelineMarker) =>
    [timelineDateText(marker, bce, eventYear), marker.icon && t(`lessonTimeline.icons.${marker.icon}`), marker.label || t("lessonTimeline.untitled")]
      .filter(Boolean)
      .join(" · ");
  const stateOf = (index: number) => (index === active ? "active" : index < active ? "reached" : "upcoming");

  return (
    <Timeline
      aria-label={t("lessonTimeline.barLabel")}
      data-lesson-text={largeText ? "large" : undefined}
      data-testid="lesson-timeline"
      ref={barRef}
      style={periodsInCourseFont && courseStyle?.font ? courseFontVariable(courseId, courseStyle.font.file) : undefined}
    >
      {/* The timeline's "…" menu (SLJ-251), in its top-right corner, clear of
          the points (they keep EDGE from the bar's end). */}
      <div className="absolute top-1 right-2 z-20 print:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={t("lessonTimeline.menu")}
                data-testid="lesson-timeline-menu"
                shape="circle"
                size="icon-sm"
                title={t("lessonTimeline.menu")}
                variant="subtle"
              />
            }
          >
            <MoreHorizontal aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuCheckboxItem
              checked={largeText}
              data-testid="lesson-timeline-larger-text"
              onCheckedChange={(checked) => setLargeText(checked === true)}
            >
              {t("lessonTimeline.largerText")}
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <TimelineStrip height={trackY + 30} offset={offset} width={layout.width}>
        {bands.map((band) => {
          const period = periods[band.index];
          const y = BAND_TOP + band.row * BAND_ROW;
          return (
            <TimelineBand
              active={progress >= 0 && now >= band.left && now <= band.right}
              color={period.color}
              cutEnd={band.cutEnd}
              cutStart={band.cutStart}
              data-testid="lesson-timeline-band"
              height={trackY - y}
              key={`band-${band.index}`}
              left={band.left}
              width={band.right - band.left}
              y={y}
            >
              <EventTooltip
                title={[timelineDateText(period, bce, eventYear), period.label].join(" · ")}
                trigger={
                  <TimelineBandName
                    center={(Math.max(band.left, offset) + Math.min(band.right, offset + viewport - MENU_ROOM)) / 2 - band.left}
                    data-testid="lesson-timeline-band-name"
                    font={periodsInCourseFont ? "course" : bar?.font}
                    width={Math.max(Math.min(band.right, offset + viewport - MENU_ROOM) - Math.max(band.left, offset), 0)}
                  />
                }
              >
                {period.label}
              </EventTooltip>
            </TimelineBand>
          );
        })}
        <TimelineTrack y={trackY}>
          {layout.points.map((point, index) =>
            point.end === null ? null : <TimelineRange end={point.end} key={index} start={point.x} />,
          )}
          <TimelineFill x={progress < 0 ? 0 : now} />
        </TimelineTrack>
        {layout.ticks.map((tick) => (
          <TimelineTickMark key={`mark-${tick.year}`} labelled={tick.label} x={tick.x} y={trackY + 5} />
        ))}
        {layout.ticks.map((tick) =>
          tick.label ? (
            <TimelineTick key={tick.year} x={tick.x} y={trackY + 12}>
              {timelineYearText(tick.year, bce)}
            </TimelineTick>
          ) : null,
        )}
        {layout.points.map((point, index) =>
          point.cluster !== null ? null : (
            <TimelineStem
              height={trackY - top - STEM_Y}
              key={`stem-${index}`}
              reached={index <= active}
              x={point.x}
              y={top + STEM_Y}
            />
          ),
        )}
        {layout.clusters.map((cluster, clusterIndex) => {
          const top = rowY(rowCount(clusterLines[clusterIndex]), 0);
          return (
            <TimelineStem
              height={trackY - top}
              key={`cluster-stem-${clusterIndex}`}
              reached={cluster.indices[0] <= active}
              x={cluster.x}
              y={top}
            />
          );
        })}
        {layout.clusters.map((cluster, clusterIndex) => {
          const { hidden, lines } = clusterLines[clusterIndex];
          const rows = rowCount(clusterLines[clusterIndex]);
          const rest = cluster.indices.filter((index) => !lines.includes(index));
          return (
            <div data-testid="lesson-timeline-cluster" key={`cluster-${clusterIndex}`}>
              {lines.map((index, line) => {
                const marker = points[index];
                const label = marker.label || t("lessonTimeline.untitled");
                return (
                  <EventTooltip
                    key={index}
                    title={titleOf(marker)}
                    trigger={
                      <TimelineClusterLine
                        align={cluster.align}
                        aria-current={index === active ? "step" : undefined}
                        aria-label={t("lessonTimeline.goTo", { label })}
                        data-testid="lesson-timeline-cluster-line"
                        onClick={() => goTo(index)}
                        state={stateOf(index)}
                        width={CLUSTER_WIDTH}
                        x={cluster.x}
                        y={rowY(rows, line)}
                      />
                    }
                  >
                    <TimelineClusterIcon kind={marker.icon ? "icon" : marker.image ? "picture" : "dot"}>
                      {marker.icon ? (
                        <TimelinePointIcon icon={marker.icon} />
                      ) : (
                        marker.image && <TimelinePointImage alt="" src={matkoAssetUrl(courseId, marker.image)} />
                      )}
                    </TimelineClusterIcon>
                    {marker.year !== undefined && <TimelineClusterYear>{markerDateLabel(marker)}</TimelineClusterYear>}
                    <TimelineClusterName>{label}</TimelineClusterName>
                  </EventTooltip>
                );
              })}
              {hidden > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <TimelineClusterLine
                        align={cluster.align}
                        aria-label={t("lessonTimeline.moreLabel", { count: hidden })}
                        data-testid="lesson-timeline-cluster-more"
                        state={rest.some((index) => index <= active) ? "reached" : "upcoming"}
                        width={CLUSTER_WIDTH}
                        x={cluster.x}
                        y={rowY(rows, lines.length)}
                      />
                    }
                  >
                    <TimelineClusterIcon kind="more">
                      <Ellipsis aria-hidden="true" />
                    </TimelineClusterIcon>
                    <TimelineClusterName>{t("lessonTimeline.more", { count: hidden })}</TimelineClusterName>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {rest.map((index) => (
                      <DropdownMenuItem key={index} onClick={() => goTo(index)}>
                        {titleOf(points[index])}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        })}
        {points.map((marker, index) => {
          const point = layout.points[index];
          if (point.cluster !== null) return null;
          const label = marker.label || t("lessonTimeline.untitled");
          return (
            <EventTooltip
              key={index}
              title={titleOf(marker)}
              trigger={
                <TimelinePoint
                  aria-current={index === active ? "step" : undefined}
                  aria-label={t("lessonTimeline.goTo", { label })}
                  data-testid="lesson-timeline-point"
                  kind={marker.image ? "picture" : marker.icon ? "icon" : "dot"}
                  onClick={() => goTo(index)}
                  state={stateOf(index)}
                  x={point.x}
                  y={top + POINT_Y}
                />
              }
            >
              {marker.image ? (
                <>
                  <TimelinePointImage alt={marker.imageAlt ?? ""} src={matkoAssetUrl(courseId, marker.image)} />
                  {marker.icon && (
                    <TimelinePointBadge data-testid="lesson-timeline-point-badge">
                      <TimelinePointIcon icon={marker.icon} />
                    </TimelinePointBadge>
                  )}
                </>
              ) : (
                marker.icon && <TimelinePointIcon icon={marker.icon} />
              )}
            </EventTooltip>
          );
        })}
        {points.map((marker, index) => {
          const box = labels[index];
          if (!box) return null;
          return (
            <EventTooltip
              key={`label-${index}`}
              title={titleOf(marker)}
              trigger={
                <TimelinePointYear
                  aria-live={index === active ? "polite" : undefined}
                  data-testid={index === active ? "lesson-timeline-current" : "lesson-timeline-point-label"}
                  left={box.left}
                  state={stateOf(index)}
                  width={box.width}
                  y={top + YEAR_Y}
                />
              }
            >
              {marker.year !== undefined && <span className="max-w-full truncate">{markerDateLabel(marker)}</span>}
              <TimelinePointName>{marker.label || t("lessonTimeline.untitled")}</TimelinePointName>
            </EventTooltip>
          );
        })}
      </TimelineStrip>
    </Timeline>
  );
}

// The text visible under the bar, from the top of the window, and how far the
// lesson has scrolled and can still scroll.
function visibleText(bar: HTMLElement): { bottom: number; remaining: number; scrolled: number; top: number } {
  const scroller = scrollParent(bar);
  const bottom = scroller && scroller !== document.scrollingElement ? scroller.getBoundingClientRect().bottom : window.innerHeight;
  const remaining = scroller ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight : 0;
  return { bottom, remaining, scrolled: scroller?.scrollTop ?? 0, top: bar.getBoundingClientRect().bottom };
}


function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return document.scrollingElement as HTMLElement | null;
}

// An event's whole date, kind and name on hover, also when its name is cut
// off with "…" (SLJ-256). Opens under the bar, which sits at the window's top.
function EventTooltip({ children, title, trigger }: { children: ReactNode; title: string; trigger: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={trigger}>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{title}</TooltipContent>
    </Tooltip>
  );
}

function TimelinePointIcon({ icon }: { icon: NonNullable<TimelineMarker["icon"]> }) {
  const Icon = TIMELINE_ICON_COMPONENTS[icon];
  return <Icon aria-hidden="true" />;
}
