// Relative: the main process reads this file too (the MCP write_lesson tool).
import { TIMELINE_ICONS } from "./lesson-timeline";

// The icons a timeline event can have (SLJ-259), in the groups the editor's
// picker shows. The first group is the icons that have a name of their own
// (`TIMELINE_ICONS`, SLJ-35/SLJ-250: "battle", "king", …), which every version
// since SLJ-35 draws. The rest are Lucide icons by their Lucide name
// ("flask-conical"), for any subject: a version before SLJ-259 shows those
// events without an icon. The drawings are in
// src/components/course-player/timeline-icons.ts; a test keeps the two in step.
//
// Names are never removed or renamed, since lessons store them. New ones can
// go anywhere in a group.
export const TIMELINE_ICON_GROUPS = [
  { id: "history", icons: TIMELINE_ICONS },
  {
    id: "people",
    icons: [
      "user-round", "users", "person-standing", "baby", "graduation-cap", "hand", "hand-heart", "heart",
      "heart-pulse", "brain", "ear", "biceps-flexed", "footprints", "venetian-mask", "skull", "activity",
    ],
  },
  {
    id: "society",
    icons: [
      "vote", "gavel", "scale", "megaphone", "newspaper", "building-2", "building", "university", "school",
      "library", "house", "factory", "coins", "banknote", "hand-coins", "piggy-bank", "briefcase", "shield",
      "shield-check", "shield-half", "sword", "bomb", "siren", "hospital", "ambulance", "flag-triangle-right",
      "party-popper", "gift", "trophy", "medal", "award",
    ],
  },
  {
    id: "science",
    icons: [
      "flask-conical", "flask-round", "test-tube", "test-tubes", "beaker", "atom", "microscope", "dna",
      "magnet", "zap", "flame", "droplet", "thermometer", "radiation", "orbit", "telescope", "rocket",
      "satellite", "lightbulb", "cog", "battery", "plug", "circuit-board", "cpu", "microchip", "computer",
      "smartphone", "radio", "pill", "syringe", "stethoscope", "weight", "gem",
    ],
  },
  {
    id: "maths",
    icons: [
      "sigma", "pi", "infinity", "radical", "omega", "equal", "plus", "divide", "percent", "calculator",
      "ruler", "drafting-compass", "triangle", "square", "circle", "hexagon", "cone", "cylinder", "torus",
      "shapes", "chart-line", "chart-bar", "chart-pie", "chart-scatter", "square-function", "variable",
      "binary", "braces", "grid-3x3", "axis-3d", "spline", "puzzle",
    ],
  },
  {
    id: "nature",
    icons: [
      "leaf", "sprout", "flower", "flower-2", "clover", "tree-deciduous", "tree-pine", "tree-palm", "trees",
      "wheat", "apple", "cherry", "grape", "carrot", "bug", "worm", "snail", "fish", "shrimp", "bird",
      "rabbit", "squirrel", "turtle", "rat", "cat", "dog", "paw-print", "egg", "feather", "bone", "shell",
      "mountain", "mountain-snow", "waves", "sun", "moon", "sunrise", "sunset", "cloud-sun", "cloud-rain",
      "cloud-lightning", "snowflake", "wind", "tornado", "rainbow", "earth", "globe",
    ],
  },
  {
    id: "culture",
    icons: [
      "book", "book-open", "scroll", "file-text", "pencil", "pen-tool", "quote", "languages", "mic", "music",
      "guitar", "piano", "palette", "brush", "drama", "theater", "camera", "film", "map", "map-pin",
      "signpost", "route", "plane", "ship", "sailboat", "train-front", "car", "bike", "anchor", "tractor",
      "hammer", "pickaxe", "wrench", "tent", "utensils", "wine", "cake", "pyramid",
    ],
  },
  {
    id: "signs",
    icons: ["calendar", "clock", "hourglass", "star", "sparkles", "bell", "key", "lock", "eye", "target", "milestone", "mail"],
  },
] as const satisfies readonly { id: string; icons: readonly string[] }[];

export type TimelineIconGroup = (typeof TIMELINE_ICON_GROUPS)[number]["id"];
export type TimelineIconName = (typeof TIMELINE_ICON_GROUPS)[number]["icons"][number];

export const TIMELINE_ICON_NAMES: readonly TimelineIconName[] = TIMELINE_ICON_GROUPS.flatMap((group) => group.icons);

export function isTimelineIconName(value: unknown): value is TimelineIconName {
  return (TIMELINE_ICON_NAMES as readonly unknown[]).includes(value);
}
