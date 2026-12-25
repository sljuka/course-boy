import type { KnownBlockType } from "@znamo/course/lesson-block-markers";

import type { TestExercise } from "@/components/test-editor-prototype-types";
import type { Locale } from "@/lib/i18n";
import type { TimelineBar, TimelineMarker } from "@/lib/lesson-timeline";

export type HeadingBlock = {
  id: string;
  text: string;
  type: "heading";
};

export type MarkdownBlock = {
  id: string;
  source: string;
  type: "markdown";
};

// Where a picture sits (SLJ-257): full width when unset, or beside the text
// on the left or right, the text after it flowing around it.
export type ImageSide = "left" | "right";

export type ImageBlock = {
  alt: string;
  caption: string;
  id: string;
  path: string;
  side?: ImageSide;
  type: "image";
};

export type VideoBlock = {
  caption: string;
  id: string;
  path: string;
  type: "video";
};

export type AudioBlock = {
  caption: string;
  id: string;
  path: string;
  type: "audio";
};

// A live, gradable exercise embedded directly in a document's own content
// flow — distinct from a lesson-attached or standalone test (see "Inline
// quiz blocks" in docs/persistence-notes.md). Reuses the exact `TestExercise`
// shape a test's own exercises use, so the same kind editors/runtimes
// (`src/components/exercise-kinds/`, `packages/course/src/exercise-kinds/`) apply
// unchanged.
export type ExerciseBlock = {
  exercise: TestExercise;
  id: string;
  type: "exercise";
};

// A point on the lesson's timeline (SLJ-35): marks where in the text the
// lesson reaches a moment in time. Students see nothing here; the bar at the
// top of the lesson moves to it (see `src/lib/lesson-timeline.ts`).
export type TimelineBlock = {
  id: string;
  marker: TimelineMarker;
  type: "timeline";
};

// The lesson's timeline bar (SLJ-252): the range of years it shows and its
// periods. One per lesson (the first counts); students see nothing here.
export type TimelineBarBlock = {
  bar: TimelineBar;
  id: string;
  type: "timeline-bar";
};

// A block this app version can't read: a block type added by a newer
// version, or an exercise of a kind it doesn't have. Kept exactly as it was
// read (`blockType` is the marker's type name, `source` its body), so saving
// the lesson writes it back unchanged. Students see nothing for it; the
// editor shows a read-only placeholder. See "Lesson block markers" in
// docs/contracts.md.
export type UnknownBlock = {
  blockType: string;
  id: string;
  source: string;
  type: "unknown";
};

export type EditorPrototypeBlock =
  | HeadingBlock
  | MarkdownBlock
  | ImageBlock
  | VideoBlock
  | AudioBlock
  | ExerciseBlock
  | TimelineBlock
  | TimelineBarBlock
  | UnknownBlock;

export type EditorPrototypeBlockType = EditorPrototypeBlock["type"];

// The editor's blocks are exactly the ones the lesson format can store
// (KNOWN_BLOCK_TYPES in @znamo/course's lesson-block-markers), plus "unknown"
// for a block from a newer version. A block type added on one side only makes
// this `never` and fails to compile where it's used below.
type SameTypes<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
export const editorBlockTypesMatchLessonFormat: SameTypes<Exclude<EditorPrototypeBlockType, "unknown">, KnownBlockType> = true;

// A brand-new document starts with just its heading block — no example
// content — so the author sees a blank page with only a title to fill in.
export function createInitialDocumentBlocks(
  heading?: string,
  locale: Locale = "en",
): EditorPrototypeBlock[] {
  const localizedHeading = heading ?? getInitialDocumentHeading(locale);

  return [
    {
      id: crypto.randomUUID(),
      text: localizedHeading,
      type: "heading",
    },
  ];
}

function getInitialDocumentHeading(locale: Locale) {
  switch (locale) {
    case "sr":
      return "Naslov dokumenta";
    case "sr-Cyrl":
      return "Наслов документа";
    case "en":
      return "Document title";
  }
}
