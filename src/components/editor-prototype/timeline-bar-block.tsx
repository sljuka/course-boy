import type { BlockNoteEditor } from "@blocknote/core";
import { createReactBlockSpec, useBlockNoteEditor } from "@blocknote/react";
import { CalendarRange } from "lucide-react";

import { courseSlashGroup } from "@/components/editor-prototype/course-slash-group";
import { TimelineBarFields } from "@/components/editor-prototype/timeline-bar-fields";
import { parseTimelineBar, serializeTimelineBar } from "@/lib/lesson-timeline";

// The lesson's timeline settings (SLJ-252, the `timeline-bar` block): the
// range of years the bar shows and its periods, colored bands above the
// events. Students see nothing here; the bar at the top of the lesson uses it
// (course-player/lesson-timeline.tsx).
export const timelineBarBlockSpec = createReactBlockSpec(
  {
    type: "timelineBar",
    propSchema: { data: { default: "" } },
    content: "none",
  },
  {
    render: function TimelineBarBlockRenderer(props) {
      const editor = useBlockNoteEditor();
      if (!editor.isEditable) return null;
      const bar = parseTimelineBar(props.block.props.data) ?? { periods: [] };
      return (
        <TimelineBarFields
          bar={bar}
          onChange={(next) => editor.updateBlock(props.block, { props: { data: serializeTimelineBar(next) } })}
        />
      );
    },
  },
)();

// The `/` menu's "Timeline settings" (same group as Timeline point).
export function createTimelineBarSlashMenuItem(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editor: BlockNoteEditor<any, any, any>,
  { subtext, title }: { subtext: string; title: string },
) {
  return {
    aliases: ["timeline", "period", "range", "vremenska linija", "period", "временска линија", "период"],
    group: courseSlashGroup(),
    icon: <CalendarRange size={18} />,
    onItemClick: () => {
      editor.insertBlocks(
        [{ type: "timelineBar", props: { data: serializeTimelineBar({ periods: [] }) } }],
        editor.getTextCursorPosition().block,
        "after",
      );
    },
    subtext,
    title,
  };
}
