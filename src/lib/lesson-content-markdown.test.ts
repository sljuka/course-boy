import { describe, expect, it } from "vitest"

import {
  blocksToMarkdown,
  hasUnknownBlocks,
  lessonTimelineBar,
  markdownToBlocks,
} from "@/lib/lesson-content-markdown"
import type { EditorPrototypeBlock } from "@/components/editor-prototype/editor-prototype-types"

describe("blocksToMarkdown / markdownToBlocks", () => {
  it("round-trips a heading block", () => {
    const blocks: EditorPrototypeBlock[] = [
      { id: "1", text: "Section heading", type: "heading" },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    expect(roundTripped).toMatchObject([{ text: "Section heading", type: "heading" }])
  })

  it("round-trips a markdown block", () => {
    const blocks: EditorPrototypeBlock[] = [
      { id: "1", source: "Some **bold** text.\n\n- one\n- two", type: "markdown" },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    expect(roundTripped).toMatchObject([
      { source: "Some **bold** text.\n\n- one\n- two", type: "markdown" },
    ])
  })

  it("round-trips a full multi-block document in order", () => {
    const blocks: EditorPrototypeBlock[] = [
      { id: "1", text: "Intro", type: "heading" },
      { id: "2", source: "Some content.", type: "markdown" },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    expect(roundTripped.map((block) => block.type)).toEqual([
      "heading",
      "markdown",
    ])
  })

  it("falls back to a single markdown block for unmarked content", () => {
    const roundTripped = markdownToBlocks("# Hand-written heading\n\nSome body text.")

    expect(roundTripped).toMatchObject([
      { source: "# Hand-written heading\n\nSome body text.", type: "markdown" },
    ])
  })

  it("falls back to a single empty markdown block for empty content", () => {
    expect(markdownToBlocks("")).toMatchObject([{ source: "", type: "markdown" }])
  })

  it("round-trips an image block", () => {
    const blocks: EditorPrototypeBlock[] = [
      {
        alt: "A diagram",
        caption: "Figure 1",
        id: "1",
        path: "diagram-ab12cd34.png",
        type: "image",
      },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    expect(roundTripped).toMatchObject([
      {
        alt: "A diagram",
        caption: "Figure 1",
        path: "diagram-ab12cd34.png",
        type: "image",
      },
    ])
  })

  it("writes a picture beside the text with its side on a line of its own, and reads it back (SLJ-257)", () => {
    const blocks: EditorPrototypeBlock[] = [
      { alt: "Stefan", caption: "Freska", id: "1", path: "stefan-ab12.jpg", side: "left", type: "image" },
      { alt: "Map", caption: "", id: "2", path: "map-cd34.png", type: "image" },
    ]

    const markdown = blocksToMarkdown(blocks)

    expect(markdown).toBe(
      '[matko-block]: <> (image)\n![Stefan](stefan-ab12.jpg "Freska")\n{"side":"left"}\n\n[matko-block]: <> (image)\n![Map](map-cd34.png)',
    )
    const [beside, full] = markdownToBlocks(markdown)
    expect(beside).toMatchObject({ alt: "Stefan", caption: "Freska", path: "stefan-ab12.jpg", side: "left" })
    expect(full).not.toHaveProperty("side")
  })

  it("round-trips the timeline settings block, and finds a lesson's first one (SLJ-252)", () => {
    const line = '{"from":1100,"to":1500,"periods":[{"label":"Carstvo","year":1346,"endYear":1371,"color":"violet"}]}'
    const markdown = `[matko-block]: <> (timeline-bar)\n${line}\n\n[matko-block]: <> (markdown)\nText\n\n[matko-block]: <> (timeline-bar)\n{"periods":[]}`
    const blocks = markdownToBlocks(markdown)
    expect(blocks[0]).toMatchObject({ bar: { from: 1100, to: 1500 }, type: "timeline-bar" })
    expect(blocksToMarkdown(blocks)).toBe(markdown)
    expect(lessonTimelineBar(markdown)?.periods).toEqual([{ color: "violet", endYear: 1371, label: "Carstvo", year: 1346 }])
    expect(lessonTimelineBar("[matko-block]: <> (markdown)\nText")).toBeNull()
  })

  it("keeps a timeline settings block it can't read as it was", () => {
    const markdown = "[matko-block]: <> (timeline-bar)\nnot json"
    expect(hasUnknownBlocks(markdownToBlocks(markdown))).toBe(true)
    expect(blocksToMarkdown(markdownToBlocks(markdown))).toBe(markdown)
  })

  it("reads an unknown side as full width", () => {
    const [block] = markdownToBlocks('[matko-block]: <> (image)\n![A](a.png)\n{"side":"middle"}')

    expect(block).toMatchObject({ path: "a.png", type: "image" })
    expect(block).not.toHaveProperty("side")
  })

  it("round-trips an image block with no caption", () => {
    const blocks: EditorPrototypeBlock[] = [
      { alt: "A diagram", caption: "", id: "1", path: "diagram-ab12cd34.png", type: "image" },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    expect(roundTripped).toMatchObject([
      { alt: "A diagram", caption: "", path: "diagram-ab12cd34.png", type: "image" },
    ])
  })

  it("round-trips a video block", () => {
    const blocks: EditorPrototypeBlock[] = [
      { caption: "Intro clip", id: "1", path: "clip-ab12cd34.mp4", type: "video" },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    expect(roundTripped).toMatchObject([
      { caption: "Intro clip", path: "clip-ab12cd34.mp4", type: "video" },
    ])
  })

  it("round-trips an audio block", () => {
    const blocks: EditorPrototypeBlock[] = [
      { caption: "Narration", id: "1", path: "narration-ab12cd34.mp3", type: "audio" },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    expect(roundTripped).toMatchObject([
      { caption: "Narration", path: "narration-ab12cd34.mp3", type: "audio" },
    ])
  })

  it("round-trips an exercise block", () => {
    const blocks: EditorPrototypeBlock[] = [
      {
        exercise: {
          id: "ex-1",
          kind: "numeric",
          locales: { en: { answerPlaceholder: "", hint: "", prompt: "2 + 2 = ?" } },
          solution: "4",
          moreSolutions: [],
          solutionSpace: "md",
          tagIds: [],
          variables: [],
        },
        id: "1",
        type: "exercise",
      },
    ]

    const roundTripped = markdownToBlocks(blocksToMarkdown(blocks))

    // `fromSharedTestExerciseDefinition` mints a fresh exercise id, same as
    // every block here gets a fresh block id — only the content is checked.
    expect(roundTripped).toMatchObject([
      {
        exercise: {
          kind: "numeric",
          locales: { en: { answerPlaceholder: "", hint: "", prompt: "2 + 2 = ?" } },
          solution: "4",
          moreSolutions: [],
          solutionSpace: "md",
          tagIds: [],
          variables: [],
        },
        type: "exercise",
      },
    ])
  })
})

// SLJ-35: a point on the lesson's timeline.
describe("timeline blocks", () => {
  const lesson = [
    "[matko-block]: <> (markdown)",
    "Pre bitke.",
    "",
    "[matko-block]: <> (timeline)",
    '{"label":"Kosovska bitka","year":1389,"image":"lazar-0123456789abcdef.png","imageAlt":"Knez Lazar"}',
    "",
    "[matko-block]: <> (markdown)",
    "Posle bitke.",
  ].join("\n")

  it("reads a timeline point between the text, and writes it back the same", () => {
    expect(markdownToBlocks(lesson)).toMatchObject([
      { type: "markdown" },
      {
        marker: { image: "lazar-0123456789abcdef.png", imageAlt: "Knez Lazar", label: "Kosovska bitka", year: 1389 },
        type: "timeline",
      },
      { type: "markdown" },
    ])
    expect(blocksToMarkdown(markdownToBlocks(lesson))).toBe(lesson)
  })

  it("keeps a timeline point it can't read as it was", () => {
    const unreadable = ["[matko-block]: <> (timeline)", "{not json"].join("\n")
    expect(markdownToBlocks(unreadable)).toMatchObject([{ blockType: "timeline", source: "{not json", type: "unknown" }])
    expect(blocksToMarkdown(markdownToBlocks(unreadable))).toBe(unreadable)
  })
})

describe("blocks this version can't read", () => {
  // What a newer app version might write: a block type this one doesn't know,
  // between two it does.
  const lessonFromNewerVersion = [
    "[matko-block]: <> (heading)",
    "## Intro",
    "",
    "[matko-block]: <> (timeline-milestone)",
    '{"label":"1066","caption":"Battle of Hastings"}',
    "",
    "[matko-block]: <> (markdown)",
    "Some **bold** text.",
  ].join("\n")

  it("keeps the blocks around an unknown one instead of collapsing the lesson", () => {
    expect(markdownToBlocks(lessonFromNewerVersion)).toMatchObject([
      { text: "Intro", type: "heading" },
      {
        blockType: "timeline-milestone",
        source: '{"label":"1066","caption":"Battle of Hastings"}',
        type: "unknown",
      },
      { source: "Some **bold** text.", type: "markdown" },
    ])
  })

  it("writes an unknown block back exactly as it was read", () => {
    expect(blocksToMarkdown(markdownToBlocks(lessonFromNewerVersion))).toBe(lessonFromNewerVersion)
  })

  it("keeps an exercise of a kind this version doesn't have as an unknown block", () => {
    const lesson = [
      "[matko-block]: <> (exercise)",
      '{"kind":"kind-from-the-future","locales":{}}',
    ].join("\n")

    const blocks = markdownToBlocks(lesson)

    expect(blocks).toMatchObject([
      { blockType: "exercise", source: '{"kind":"kind-from-the-future","locales":{}}', type: "unknown" },
    ])
    expect(blocksToMarkdown(blocks)).toBe(lesson)
  })

  it("reports whether a lesson has unknown blocks", () => {
    expect(hasUnknownBlocks(markdownToBlocks(lessonFromNewerVersion))).toBe(true)
    expect(
      hasUnknownBlocks(markdownToBlocks("[matko-block]: <> (heading)\n## Intro")),
    ).toBe(false)
  })
})
