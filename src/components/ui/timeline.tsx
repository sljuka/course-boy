import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

// A lesson's timeline (SLJ-35): a bar that stays at the top of the lesson
// while it scrolls. Points (a dot, an icon, or a small round
// picture, which may carry an icon as a badge), each with its year and name under it and a thin stem down to its place on
// the track; the track filled up to "now", with the scale's ticks under it.
// A long bar is a strip wider than the window that slides sideways.
// Positions come from the caller in pixels along the strip (`x`) and down
// it (`y`).
//
//   <Timeline>
//     <TimelineStrip offset={…} width={…} height={…}>
//       <TimelineBand left={…} width={…} y={…} height={…} color="violet" active>
//         <TimelineBandName inset={…}>Carstvo</TimelineBandName>
//       </TimelineBand>
//       <TimelineTrack y={…}><TimelineFill x={…} /><TimelineRange … /></TimelineTrack>
//       <TimelineStem x={…} y={…} height={…} />
//       <TimelinePoint x={…} y={…} state="active" kind="picture">
//         <TimelinePointImage src={…} /><TimelinePointBadge><Crown /></TimelinePointBadge>
//       </TimelinePoint>
//       <TimelinePointYear left={…} width={…} y={…} state="active">
//         <span>1389</span><TimelinePointName>Kosovo</TimelinePointName>
//       </TimelinePointYear>
//       <TimelineClusterLine x={…} y={…} align="left" state="reached">
//         <TimelineClusterIcon kind="icon"><Crown /></TimelineClusterIcon>
//         <TimelineClusterYear>1217</TimelineClusterYear><TimelineClusterName>…</TimelineClusterName>
//       </TimelineClusterLine>
//       <TimelineTickMark x={…} y={…} labelled />
//       <TimelineTick x={…} y={…}>1400</TimelineTick>
//     </TimelineStrip>
//   </Timeline>
function Timeline({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="timeline"
      className={cn(
        "sticky top-0 z-10 overflow-hidden border-b border-border/70 bg-background print:static print:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TimelineStrip({
  className,
  height,
  offset,
  style,
  width,
  ...props
}: React.ComponentProps<"div"> & { height: number; offset: number; width: number }) {
  return (
    <div
      data-slot="timeline-strip"
      className={cn("relative transition-transform duration-500 ease-out motion-reduce:transition-none", className)}
      style={{ ...style, height, transform: `translateX(${-offset}px)`, width }}
      {...props}
    />
  )
}

function TimelineTrack({
  className,
  style,
  y,
  ...props
}: React.ComponentProps<"div"> & { y: number }) {
  return (
    <div
      data-slot="timeline-track"
      className={cn("absolute inset-x-0 h-1 overflow-hidden rounded-full bg-muted", className)}
      style={{ ...style, top: y }}
      {...props}
    />
  )
}

// The part of the track already read, up to `x`.
function TimelineFill({ className, style, x, ...props }: React.ComponentProps<"div"> & { x: number }) {
  return (
    <div
      data-slot="timeline-fill"
      className={cn(
        "absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-300 ease-out motion-reduce:transition-none",
        className
      )}
      style={{ ...style, width: x }}
      {...props}
    />
  )
}

// A span of years (a war, a reign) on the track.
function TimelineRange({
  className,
  end,
  start,
  style,
  ...props
}: React.ComponentProps<"div"> & { end: number; start: number }) {
  return (
    <div
      data-slot="timeline-range"
      className={cn("absolute inset-y-0 bg-primary/35", className)}
      style={{ ...style, left: start, width: end - start }}
      {...props}
    />
  )
}

// The thin line from a point down to its place on the track.
function TimelineStem({
  className,
  height,
  reached,
  style,
  x,
  y,
  ...props
}: React.ComponentProps<"span"> & { height: number; reached: boolean; x: number; y: number }) {
  return (
    <span
      data-slot="timeline-stem"
      className={cn("absolute w-px -translate-x-1/2", reached ? "bg-primary/50" : "bg-border", className)}
      style={{ ...style, height, left: x, top: y }}
      {...props}
    />
  )
}

const timelinePointVariants = cva(
  "absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-background transition-all duration-300 ease-out outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none print:transition-none",
  {
    variants: {
      state: {
        upcoming: "border-border",
        reached: "border-primary/60",
        active: "z-10 border-primary shadow-sm",
      },
      // A picture is a round thumbnail, an icon a circle the same size;
      // with neither, a dot.
      kind: {
        dot: "",
        icon: "text-foreground",
        picture: "",
      },
    },
    compoundVariants: [
      { kind: "dot", state: "upcoming", className: "size-3 bg-muted" },
      { kind: "dot", state: "reached", className: "size-3 bg-primary/60" },
      { kind: "dot", state: "active", className: "size-4 bg-primary" },
      { kind: "picture", state: "upcoming", className: "size-6 opacity-70 grayscale" },
      { kind: "picture", state: "reached", className: "size-6" },
      { kind: "picture", state: "active", className: "size-8" },
      { kind: "icon", state: "upcoming", className: "size-6 bg-muted opacity-70 [&>svg]:size-3.5" },
      { kind: "icon", state: "reached", className: "size-6 bg-muted [&>svg]:size-3.5" },
      { kind: "icon", state: "active", className: "size-8 bg-primary text-primary-foreground [&>svg]:size-4" },
    ],
    defaultVariants: { kind: "dot", state: "upcoming" },
  }
)

// A point, centred on (`x`, `y`).
function TimelinePoint({
  className,
  kind,
  state,
  style,
  x,
  y,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof timelinePointVariants> & { x: number; y: number }) {
  return (
    <button
      type="button"
      data-slot="timeline-point"
      data-state={state}
      className={cn("group/timeline-point", timelinePointVariants({ kind, state }), className)}
      style={{ ...style, left: x, top: y }}
      {...props}
    />
  )
}

function TimelinePointImage({ className, ...props }: React.ComponentProps<"img">) {
  return <img data-slot="timeline-point-image" className={cn("size-full rounded-full object-cover", className)} {...props} />
}

// What kind of event a picture shows (a crown on the new king's portrait),
// as a small icon on its top-right edge (SLJ-250).
function TimelinePointBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="timeline-point-badge"
      className={cn(
        "absolute -top-1.5 -right-1.5 flex size-3.5 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-xs group-data-[state=active]/timeline-point:size-4 group-data-[state=active]/timeline-point:border-primary group-data-[state=active]/timeline-point:bg-primary group-data-[state=active]/timeline-point:text-primary-foreground [&>svg]:size-2.5 group-data-[state=active]/timeline-point:[&>svg]:size-3",
        className
      )}
      {...props}
    />
  )
}

const timelinePointYearVariants = cva(
  "absolute flex flex-col items-center pb-0.5 text-center text-[11px]/4 whitespace-nowrap text-foreground tabular-nums transition-opacity duration-300 motion-reduce:transition-none",
  {
    variants: {
      state: {
        upcoming: "font-medium opacity-50",
        reached: "font-medium text-muted-foreground",
        active: "z-10 font-bold",
      },
    },
    defaultVariants: { state: "upcoming" },
  }
)

// A point's year and its name (`TimelinePointName`) under it, in a box from
// `left`, `width` wide, at `y`.
function TimelinePointYear({
  className,
  left,
  state,
  style,
  width,
  y,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof timelinePointYearVariants> & { left: number; width: number; y: number }) {
  return (
    <span
      data-slot="timeline-point-year"
      className={cn(timelinePointYearVariants({ state }), className)}
      style={{ ...style, left, top: y, width }}
      {...props}
    />
  )
}

function TimelinePointName({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="timeline-point-name"
      className={cn("max-w-full truncate", className)}
      {...props}
    />
  )
}

const timelineClusterLineVariants = cva(
  "group/timeline-cluster-line absolute flex h-[18px] -translate-y-1/2 items-center gap-1 rounded-sm text-[11px]/4 whitespace-nowrap text-foreground transition-opacity duration-300 outline-none hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/50 motion-reduce:transition-none",
  {
    variants: {
      // Its icon sits on the stem; the text hangs right of it, or left near
      // the bar's right end.
      align: {
        left: "-translate-x-2 pr-1",
        right: "-translate-x-[calc(100%-0.5rem)] flex-row-reverse pl-1",
      },
      state: {
        upcoming: "font-medium opacity-50",
        reached: "font-medium text-muted-foreground",
        active: "z-10 font-bold",
      },
    },
    defaultVariants: { align: "left", state: "upcoming" },
  }
)

// One event of a cluster, its icon centred on (`x`, `y`), at most `width` wide.
function TimelineClusterLine({
  align,
  className,
  state,
  style,
  width,
  x,
  y,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof timelineClusterLineVariants> & { width: number; x: number; y: number }) {
  return (
    <button
      type="button"
      data-slot="timeline-cluster-line"
      data-state={state}
      className={cn(timelineClusterLineVariants({ align, state }), className)}
      style={{ ...style, left: x, maxWidth: width, top: y }}
      {...props}
    />
  )
}

const timelineClusterIconVariants = cva(
  "flex size-4 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-background text-foreground [&>svg]:size-2.5 group-data-[state=active]/timeline-cluster-line:border-primary group-data-[state=reached]/timeline-cluster-line:border-primary/60",
  {
    variants: {
      // The event's icon, else a tiny portrait, else a dot.
      kind: {
        icon: "border-border bg-muted group-data-[state=active]/timeline-cluster-line:bg-primary group-data-[state=active]/timeline-cluster-line:text-primary-foreground",
        picture: "border-border group-data-[state=upcoming]/timeline-cluster-line:grayscale",
        dot: "border-transparent bg-transparent after:size-2 after:rounded-full after:bg-muted after:content-[''] group-data-[state=active]/timeline-cluster-line:border-transparent group-data-[state=active]/timeline-cluster-line:after:bg-primary group-data-[state=reached]/timeline-cluster-line:border-transparent group-data-[state=reached]/timeline-cluster-line:after:bg-primary/60",
        more: "border-dashed border-border text-muted-foreground [&>svg]:size-3",
      },
    },
    defaultVariants: { kind: "dot" },
  }
)

function TimelineClusterIcon({
  className,
  kind,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof timelineClusterIconVariants>) {
  return <span data-slot="timeline-cluster-icon" className={cn(timelineClusterIconVariants({ kind }), className)} {...props} />
}

function TimelineClusterYear({ className, ...props }: React.ComponentProps<"span">) {
  return <span data-slot="timeline-cluster-year" className={cn("shrink-0 tabular-nums", className)} {...props} />
}

function TimelineClusterName({ className, ...props }: React.ComponentProps<"span">) {
  return <span data-slot="timeline-cluster-name" className={cn("min-w-0 truncate", className)} {...props} />
}

const timelineTickMarkVariants = cva("absolute w-px -translate-x-1/2", {
  variants: {
    labelled: {
      false: "h-1 bg-muted-foreground/35",
      true: "h-2 bg-muted-foreground/70",
    },
  },
  defaultVariants: { labelled: false },
})

// A tick's short line under the track; a labelled one is longer.
function TimelineTickMark({
  className,
  labelled,
  style,
  x,
  y,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof timelineTickMarkVariants> & { x: number; y: number }) {
  return (
    <span
      data-slot="timeline-tick-mark"
      className={cn(timelineTickMarkVariants({ labelled }), className)}
      style={{ ...style, left: x, top: y }}
      {...props}
    />
  )
}

// A labelled tick's year.
function TimelineTick({
  className,
  style,
  x,
  y,
  ...props
}: React.ComponentProps<"span"> & { x: number; y: number }) {
  return (
    <span
      data-slot="timeline-tick"
      className={cn("absolute -translate-x-1/2 text-[10px]/4 whitespace-nowrap text-muted-foreground tabular-nums", className)}
      style={{ ...style, left: x, top: y }}
      {...props}
    />
  )
}

// A period (SLJ-252): a band from its start to its end, a gradient from its
// color at the top down to nothing at the track, with its name written large
// on it; the events inside show through. Stronger while "now" is inside it.
// An edge the bar cuts off isn't rounded.
const timelineBandVariants = cva("pointer-events-none absolute", {
  variants: {
    color: {
      red: "[--band:var(--color-red-500)]",
      amber: "[--band:var(--color-amber-500)]",
      green: "[--band:var(--color-green-600)]",
      teal: "[--band:var(--color-teal-500)]",
      blue: "[--band:var(--color-blue-500)]",
      violet: "[--band:var(--color-violet-500)]",
    },
    active: {
      true: "[--band-top:45%]",
      false: "[--band-top:22%]",
    },
  },
  defaultVariants: { active: false, color: "red" },
})

function TimelineBand({
  active,
  children,
  className,
  color,
  cutEnd,
  cutStart,
  height,
  left,
  style,
  width,
  y,
  ...props
}: Omit<React.ComponentProps<"div">, "color"> &
  VariantProps<typeof timelineBandVariants> & {
    cutEnd?: boolean
    cutStart?: boolean
    height: number
    left: number
    width: number
    y: number
  }) {
  return (
    <div
      data-slot="timeline-band"
      data-active={active ? "" : undefined}
      className={cn(timelineBandVariants({ active, color }), className)}
      style={{ ...style, height, left, top: y, width }}
      {...props}
    >
      <div
        className={cn(
          "absolute inset-0 bg-linear-to-b from-[color-mix(in_oklab,var(--band)_var(--band-top),transparent)] to-transparent transition-colors duration-300",
          !cutStart && "rounded-tl-md",
          !cutEnd && "rounded-tr-md"
        )}
      />
      {children}
    </div>
  )
}

// A period color's sample, for choosing one.
function TimelineBandSwatch({ className, color, ...props }: Omit<React.ComponentProps<"span">, "color"> & VariantProps<typeof timelineBandVariants>) {
  return (
    <span
      aria-hidden="true"
      data-slot="timeline-band-swatch"
      className={cn(timelineBandVariants({ color }), "relative inline-block size-3 shrink-0 rounded-sm bg-(--band)", className)}
      {...props}
    />
  )
}

// A band's name, written large across the top of the band and centred on
// `center` (px from the band's left: the middle of the part in view, so it
// stays centred while the bar slides), at most `width` wide. Events draw on
// top of it.
const timelineBandNameVariants = cva(
  "pointer-events-auto absolute top-0 block -translate-x-1/2 truncate px-1.5 text-center text-[22px]/7 font-bold text-[color-mix(in_oklab,var(--band)_55%,var(--color-foreground))]",
  {
    variants: {
      font: {
        sans: "font-sans tracking-tight",
        serif: "font-serif",
        // The course's own font (SLJ-258): `--course-font` on an ancestor.
        course: "font-[family-name:var(--course-font)]",
      },
    },
    defaultVariants: { font: "sans" },
  }
)

function TimelineBandName({
  center,
  className,
  font,
  style,
  width,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof timelineBandNameVariants> & { center: number; width: number }) {
  return (
    <span
      data-slot="timeline-band-name"
      className={cn(timelineBandNameVariants({ font }), className)}
      style={{ ...style, left: center, maxWidth: width }}
      {...props}
    />
  )
}

export {
  Timeline,
  TimelineBand,
  TimelineBandName,
  TimelineBandSwatch,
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
}
