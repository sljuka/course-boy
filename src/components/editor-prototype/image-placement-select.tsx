import { PanelLeft, PanelRight, RectangleHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  useBlockNoteEditor,
  useComponentsContext,
  useEditorState,
  usePortalElement,
} from "@blocknote/react";

const SIDES = [
  { icon: RectangleHorizontal, key: "full" },
  { icon: PanelLeft, key: "left" },
  { icon: PanelRight, key: "right" },
] as const;

// The formatting toolbar's picture placement (SLJ-257): full width, or beside
// the text on the left or right. Shown only while a picture is selected. The
// text that flows around it is what comes after it in the lesson.
export function ImagePlacementSelect() {
  const { t } = useTranslation();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editor = useBlockNoteEditor<any, any, any>();
  const Components = useComponentsContext()!;
  const portalElement = usePortalElement();
  const block = useEditorState({
    editor,
    selector: ({ editor }) => {
      const blocks = editor.getSelection()?.blocks ?? [editor.getTextCursorPosition().block];
      return blocks.length === 1 && blocks[0].type === "image" && editor.isEditable ? blocks[0] : null;
    },
  });

  if (!block) return null;

  const current = (block.props.side as string | undefined) ?? "full";

  return (
    <Components.FormattingToolbar.Select
      items={SIDES.map(({ icon: Icon, key }) => ({
        icon: <Icon size={16} />,
        isSelected: current === key,
        onClick: () => editor.updateBlock(block, { props: { side: key } }),
        text: t(`imagePlacement.${key}`),
      }))}
      portalElement={portalElement}
    />
  );
}
