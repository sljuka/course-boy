import type {
  EditorPrototypeBlock,
  ExerciseBlock,
  ImageSide,
  UnknownBlock,
} from "@/components/editor-prototype/editor-prototype-types";
import {
  fromSharedTestExerciseDefinition,
  toSharedTestExerciseDefinition,
} from "@/components/test-editor-prototype-persistence";
import {
  BLOCK_MARKER_PATTERN,
  type KnownBlockType,
  blockMarker,
  isKnownBlockType,
} from "@znamo/course/lesson-block-markers";
import {
  parseTimelineBar,
  parseTimelineMarker,
  serializeTimelineBar,
  serializeTimelineMarker,
  type TimelineBar,
  type TimelineMarker,
} from "@/lib/lesson-timeline";

const imageBlockContentPattern = /^!\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)$/;
// A picture beside the text (SLJ-257) has a second line, `{"side":"left"}`.
const IMAGE_SIDES = new Set(["left", "right"]);

function parseImageSide(line: string | undefined): ImageSide | undefined {
  if (!line?.trim().startsWith("{")) return undefined;
  try {
    const side = (JSON.parse(line) as { side?: unknown }).side;
    return typeof side === "string" && IMAGE_SIDES.has(side) ? (side as ImageSide) : undefined;
  } catch {
    return undefined;
  }
}
const linkBlockContentPattern = /^\[([^\]]*)\]\(([^\s)]+)\)$/;

function serializeBlock(block: EditorPrototypeBlock): string {
  if (block.type === "unknown") {
    return `${blockMarker(block.blockType)}\n${block.source}`;
  }

  const marker = blockMarker(block.type);

  switch (block.type) {
    case "heading":
      return `${marker}\n## ${block.text}`;
    case "markdown":
      return `${marker}\n${block.source}`;
    case "image": {
      const captionSuffix = block.caption ? ` "${block.caption}"` : "";
      const sideLine = block.side ? `\n${JSON.stringify({ side: block.side })}` : "";

      return `${marker}\n![${block.alt}](${block.path}${captionSuffix})${sideLine}`;
    }
    case "video":
    case "audio":
      return `${marker}\n[${block.caption}](${block.path})`;
    case "exercise":
      return `${marker}\n${JSON.stringify(toSharedTestExerciseDefinition(block.exercise))}`;
    case "timeline":
      return `${marker}\n${serializeTimelineMarker(block.marker)}`;
    case "timeline-bar":
      return `${marker}\n${serializeTimelineBar(block.bar)}`;
  }
}

export function blocksToMarkdown(blocks: EditorPrototypeBlock[]): string {
  return blocks.map(serializeBlock).join("\n\n");
}

function parseBlockContent(type: string, content: string): EditorPrototypeBlock {
  if (!isKnownBlockType(type)) {
    return unknownBlock(type, content);
  }

  return parseKnownBlockContent(type, content);
}

function unknownBlock(blockType: string, content: string): UnknownBlock {
  return { blockType, id: crypto.randomUUID(), source: content.trim(), type: "unknown" };
}

function parseKnownBlockContent(type: KnownBlockType, content: string): EditorPrototypeBlock {
  const id = crypto.randomUUID();
  const trimmedContent = content.trim();

  switch (type) {
    case "heading":
      return { id, text: trimmedContent.replace(/^#+\s*/, ""), type };
    case "markdown":
      return { id, source: trimmedContent, type };
    case "image": {
      const [pictureLine, sideLine] = trimmedContent.split("\n");
      const match = pictureLine.trim().match(imageBlockContentPattern);
      const side = parseImageSide(sideLine);

      return {
        alt: match?.[1] ?? "",
        caption: match?.[3] ?? "",
        id,
        path: match?.[2] ?? "",
        ...(side ? { side } : {}),
        type,
      };
    }
    case "video":
    case "audio": {
      const match = trimmedContent.match(linkBlockContentPattern);

      return {
        caption: match?.[1] ?? "",
        id,
        path: match?.[2] ?? "",
        type,
      };
    }
    case "exercise":
      return parseExerciseBlock(id, trimmedContent) ?? unknownBlock(type, content);
    case "timeline": {
      // One it can't read is kept as it was, like an exercise.
      const timelineMarker = parseTimelineMarker(trimmedContent);
      return timelineMarker ? { id, marker: timelineMarker, type } : unknownBlock(type, content);
    }
    case "timeline-bar": {
      const bar = parseTimelineBar(trimmedContent);
      return bar ? { bar, id, type } : unknownBlock(type, content);
    }
  }
}

// An exercise this version can't read (a kind added by a newer version, or
// JSON it can't parse) is kept as an unknown block rather than failing the
// whole lesson.
function parseExerciseBlock(id: string, content: string): ExerciseBlock | null {
  try {
    return {
      exercise: fromSharedTestExerciseDefinition(JSON.parse(content)),
      id,
      type: "exercise",
    };
  } catch {
    return null;
  }
}

export function markdownToBlocks(markdown: string): EditorPrototypeBlock[] {
  const lines = markdown.split("\n");
  const markerLineIndexes: { index: number; type: string }[] = [];

  lines.forEach((line, index) => {
    const match = line.match(BLOCK_MARKER_PATTERN);
    if (match) {
      markerLineIndexes.push({ index, type: match[1] });
    }
  });

  if (markerLineIndexes.length === 0) {
    return [{ id: crypto.randomUUID(), source: markdown.trim(), type: "markdown" }];
  }

  return markerLineIndexes.map(({ index, type }, markerPosition) => {
    const contentStart = index + 1;
    const contentEnd = markerLineIndexes[markerPosition + 1]?.index ?? lines.length;
    const content = lines.slice(contentStart, contentEnd).join("\n");

    return parseBlockContent(type, content);
  });
}

export function hasUnknownBlocks(blocks: EditorPrototypeBlock[]): boolean {
  return blocks.some((block) => block.type === "unknown");
}

// A lesson's timeline points, in order (SLJ-35).
export function lessonTimelineMarkers(source: string): TimelineMarker[] {
  return markdownToBlocks(source).flatMap((block) => (block.type === "timeline" ? [block.marker] : []));
}

// A lesson's timeline bar settings (SLJ-252): its first `timeline-bar` block.
export function lessonTimelineBar(source: string): TimelineBar | null {
  for (const block of markdownToBlocks(source)) if (block.type === "timeline-bar") return block.bar;
  return null;
}
