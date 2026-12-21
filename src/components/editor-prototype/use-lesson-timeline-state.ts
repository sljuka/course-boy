import { useBlockNoteEditor, useEditorState } from "@blocknote/react";

import { parseTimelineBar, parseTimelineMarker } from "@/lib/lesson-timeline";

export type LessonTimelineState = {
  // Points in the lesson, and how many of them have no year.
  events: number;
  eventsWithoutYear: number;
  // The lesson's timeline settings (the first `timelineBar` block) show
  // events as steps (SLJ-260).
  steps: boolean;
};

type Block = { children?: Block[]; props?: { data?: unknown }; type: string };

// What the lesson's timeline blocks say right now, in the editor (also before
// saving): the timeline settings' "Show as" for the points' forms, which hide
// the years for steps, and the points' years for the settings' warning.
export function useLessonTimelineState(): LessonTimelineState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editor = useBlockNoteEditor<any, any, any>();
  // A string, so the component re-renders only when one of the numbers changes.
  const key = useEditorState({
    editor,
    selector: ({ editor }) => {
      let steps: boolean | null = null;
      let events = 0;
      let withoutYear = 0;
      const visit = (blocks: Block[]) => {
        for (const block of blocks) {
          const data = typeof block.props?.data === "string" ? block.props.data : "";
          if (block.type === "timelineBar" && steps === null) steps = parseTimelineBar(data)?.scale === "steps";
          if (block.type === "timeline") {
            events += 1;
            if (parseTimelineMarker(data)?.year === undefined) withoutYear += 1;
          }
          if (block.children?.length) visit(block.children);
        }
      };
      visit(editor.document as Block[]);
      return `${steps ? 1 : 0}:${events}:${withoutYear}`;
    },
  });
  const [steps, events, eventsWithoutYear] = key.split(":").map(Number);
  return { events, eventsWithoutYear, steps: steps === 1 };
}
