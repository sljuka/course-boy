
// A lesson body (`locales/<lang>/lesson-….md`) is a sequence of blocks, each
// introduced by a `[znamo-block]: <> (type)` line (a CommonMark link-reference
// definition, so other markdown tools render nothing for it). See "Lesson block
// markers" in docs/contracts.md.
//
// The pattern accepts *any* type name, not just the ones this app version
// knows: a lesson written by a newer version must still split into its blocks
// here, so the unknown ones can be kept as-is instead of swallowing the lesson.
export const BLOCK_MARKER_PATTERN = /^\[znamo-block\]: <> \(([A-Za-z0-9_-]+)\)$/;

// Every block type this version can read and write. The desktop's lesson
// editor checks at compile time that its block types are exactly these
// (src/components/editor-prototype/editor-prototype-types.ts), so adding a
// block type on one side without the other is a compile error.
const KNOWN_BLOCK_TYPES = {
  audio: true,
  exercise: true,
  heading: true,
  image: true,
  markdown: true,
  timeline: true,
  // The lesson's timeline bar: its range and periods (SLJ-252).
  "timeline-bar": true,
  video: true,
} as const;

export type KnownBlockType = keyof typeof KNOWN_BLOCK_TYPES;

export function isKnownBlockType(type: string): type is KnownBlockType {
  return Object.prototype.hasOwnProperty.call(KNOWN_BLOCK_TYPES, type);
}

export function blockMarker(type: string): string {
  return `[znamo-block]: <> (${type})`;
}
