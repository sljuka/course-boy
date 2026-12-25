import { BLOCK_MARKER_PATTERN } from "@matko/course/lesson-block-markers";

// A lesson body (markdown with `[znamo-block]` markers, docs/contracts.md)
// as plain blocks to show on the phone: headings, paragraphs and list items.
// A first reader: images, tables, exercises and the desktop's special blocks
// (timelines, mnemonics) aren't shown yet, and inline marks (bold, links)
// become plain text.

export type LessonBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "item"; text: string };


// Inline marks (bold, links, code) as plain text: also a question's prompt.
export function plain(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "") // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links: their text
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(\*|_)(.+?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

export function lessonBlocks(markdown: string): LessonBlock[] {
  const blocks: LessonBlock[] = [];
  let paragraph: string[] = [];
  const endParagraph = () => {
    const text = plain(paragraph.join(" "));
    if (text) blocks.push({ kind: "paragraph", text });
    paragraph = [];
  };

  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^(?:[-*+]|\d+\.)\s+(.*)$/.exec(line);
    if (!line || BLOCK_MARKER_PATTERN.test(line)) {
      endParagraph();
    } else if (heading) {
      endParagraph();
      blocks.push({ kind: "heading", level: Math.min(3, heading[1].length) as 1 | 2 | 3, text: plain(heading[2]) });
    } else if (item) {
      endParagraph();
      blocks.push({ kind: "item", text: plain(item[1]) });
    } else {
      paragraph.push(line);
    }
  }
  endParagraph();
  return blocks;
}
