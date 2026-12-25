import { BlockNoteSchema, defaultBlockSpecs } from "@blocknote/core";

import { exerciseBlockSpec } from "@/components/editor-prototype/exercise-block";
import { imageBlockSpec } from "@/components/editor-prototype/image-block";
import { timelineBarBlockSpec } from "@/components/editor-prototype/timeline-bar-block";
import { timelineBlockSpec } from "@/components/editor-prototype/timeline-block";
import { unsupportedBlockSpec } from "@/components/editor-prototype/unsupported-block";

// Video/audio are BlockNote's own built-in block types, and image is too,
// with a `side` setting added (SLJ-257, image-block.ts) (see the translation layer in
// `blocknote-translation.ts` for how they map to/from our own
// `EditorPrototypeBlock` model). `exercise`, `timeline` (SLJ-35) and `timelineBar` (SLJ-252) are our own blocks; `unsupported`
// holds a block this app version can't read (see `unsupported-block.tsx`).
export const documentEditorSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    image: imageBlockSpec(),
    exercise: exerciseBlockSpec,
    timeline: timelineBlockSpec,
    timelineBar: timelineBarBlockSpec,
    unsupported: unsupportedBlockSpec,
  },
});
