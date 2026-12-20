import { type RefObject, useMemo, useState } from "react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { useCreateBlockNote } from "@blocknote/react";

import { DocumentEditorContextProvider } from "@/components/editor-prototype/document-editor-context";
import { editorPrototypeBlocksToBlockNote } from "@/components/editor-prototype/blocknote-translation";
import { decorateBlocksWithMnemonics } from "@/components/course-player/lesson-mnemonics";
import { lessonPlayerSchema } from "@/components/course-player/mnemonic-inline-content";
import { UnsupportedContentNotice } from "@/components/course-player/unsupported-content-notice";
import { useVideoPrintFrames } from "@/components/course-player/use-video-print-frames";
import { hasUnknownBlocks, markdownToBlocks } from "@/lib/lesson-content-markdown";
import { useAppState } from "@/lib/use-app-state";
import { useCourseMnemonics } from "@/lib/use-course-mnemonics";
import { useLargeLessonText } from "@/lib/use-large-lesson-text";
import { courseFontVariable, useCourseFontFace, useCourseStyle } from "@/lib/use-course-style";
import { blockNoteLinkOptions } from "@/components/editor-prototype/blocknote-links";

/**
 * The student-facing counterpart to the draft document editor
 * (`draft-details/draft-document-editor.tsx`) — the same BlockNote view, in
 * read-only mode, so a lesson looks and behaves identically for the
 * teacher and the student. The inline exercise block is the one part that
 * stays fully interactive even here: it renders its own live "answer it and
 * check" UI when `editor.isEditable` is false (see `exercise-block.tsx`).
 * The course's mnemonics (SLJ-37) are added to this rendered copy only.
 * A lesson with timeline points (SLJ-35) gets the timeline bar, which the
 * page shows above it across its whole width (`lessonTimelineMarkers` in
 * lesson-content-markdown.ts, lesson-player.tsx); `contentRef` holds the rendered blocks it follows.
 */
export function LessonBlocks({
  contentRef,
  courseId,
  source,
}: {
  contentRef: RefObject<HTMLDivElement | null>;
  courseId: string;
  source: string;
}) {
  const { theme } = useAppState();
  const { shown: mnemonics } = useCourseMnemonics(courseId);
  // Larger text (SLJ-251), chosen with the player bar's Aa button: typeset.css.
  const [largeText] = useLargeLessonText();
  // The course's own font and large first letter (SLJ-258): typeset.css.
  const style = useCourseStyle(courseId);
  useCourseFontFace(courseId, style?.font?.file);
  const fontUses = style?.font?.use.join(" ") || undefined;
  const blocks = useMemo(() => markdownToBlocks(source), [source]);
  // The source the notice was dismissed for, so it shows again on the next
  // lesson without needing a remount.
  const [dismissedForSource, setDismissedForSource] = useState<string | null>(null);
  const showUnsupportedNotice = hasUnknownBlocks(blocks) && dismissedForSource !== source;
  // Recreated whenever the lesson's own content changes (source or the
  // course it belongs to) — this component isn't necessarily remounted when
  // the student navigates to a different lesson, so `initialContent` (only
  // read once by `useCreateBlockNote`) needs deps to stay in sync.
  const editor = useCreateBlockNote(
    {
      initialContent: decorateBlocksWithMnemonics(editorPrototypeBlocksToBlockNote(blocks, courseId), mnemonics),
      links: blockNoteLinkOptions,
      schema: lessonPlayerSchema,
    },
    [courseId, source, mnemonics],
  );
  // Videos print as their first frame (see use-video-print-frames.ts).
  useVideoPrintFrames(contentRef, editor);

  return (
    <div className="flex flex-col gap-4" data-lesson-text={largeText ? "large" : undefined}>
      {showUnsupportedNotice && (
        <UnsupportedContentNotice onDismiss={() => setDismissedForSource(source)} />
      )}
      <div
        className="typeset typeset-course"
        data-course-font={fontUses}
        data-first-letter={style?.firstLetter}
        ref={contentRef}
        style={fontUses && style?.font ? courseFontVariable(courseId, style.font.file) : undefined}
      >
        <DocumentEditorContextProvider courseId={courseId} supportedLocales={[]}>
          {/* No formatting toolbar: in read-only mode BlockNote shows one above a
              selected file block whose only actions are Download and a preview
              toggle. The video player has its own download in its ⋮ menu. */}
          <BlockNoteView editable={false} editor={editor} formattingToolbar={false} theme={theme} />
        </DocumentEditorContextProvider>
      </div>
    </div>
  );
}
