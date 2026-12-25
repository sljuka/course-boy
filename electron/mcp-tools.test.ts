import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ensureLocalCoursesRoot } from "./course-paths";
import { getCourseDetails } from "./course-registry";
import { keepOtherLanguages, lessonBodyFromMarkdown, lessonBodyToMarkdown, questionsFromTest, registerMcpTools, testFromQuestions } from "./mcp-tools";
import { readProgram } from "./program-paths";

let userDataDir = "";

vi.mock("electron", () => ({
  app: { getName: () => "matko", getPath: () => userDataDir },
  dialog: { showOpenDialog: vi.fn() },
}));

process.env.APP_ROOT = process.cwd();

let client: Client;
const changed = vi.fn();
let locale: "en" | "sr" | "sr-Cyrl" = "en";

beforeEach(async () => {
  userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), "matko-mcp-"));
  changed.mockClear();
  locale = "en";
  const server = new McpServer({ name: "matko", version: "test" });
  registerMcpTools(server, {
    changed,
    locale: () => locale,
    ownCourseEntry: async (courseId) => ({
      code: null,
      courseId,
      snapshot: { locales: { en: { description: "", title: courseId } }, publisherId: null, supportedLocales: ["en"], version: null },
    }),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterEach(async () => {
  await client.close();
  await fs.rm(userDataDir, { force: true, recursive: true });
});

async function call<T = Record<string, unknown>>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const response = await client.callTool({ arguments: args, name });
  const text = (response.content as { text: string }[])[0].text;
  if (response.isError) throw new Error(text);
  return JSON.parse(text) as T;
}

describe("lesson text", () => {
  it("wraps plain Markdown in one block, and gives text-only lessons back as plain Markdown", () => {
    const body = lessonBodyFromMarkdown("# Addition\n\nTwo plus two.");

    expect(body).toBe("[znamo-block]: <> (markdown)\n# Addition\n\nTwo plus two.");
    expect(lessonBodyToMarkdown(body)).toBe("# Addition\n\nTwo plus two.");
  });

  it("keeps a lesson with images as stored, markers and all", () => {
    const body = "[znamo-block]: <> (markdown)\nLook:\n[znamo-block]: <> (image)\n![A cat](cat-1234.png)";

    expect(lessonBodyFromMarkdown(body)).toBe(body);
    expect(lessonBodyToMarkdown(body)).toBe(body);
  });
});

describe("questions", () => {
  it("become multiple choice and numeric exercises", () => {
    expect(
      testFromQuestions(
        [
          { correct: [1], options: ["3", "4"], prompt: "2 + 2?", type: "multiple_choice" },
          { answer: "a + b", prompt: "{{a}} + {{b}}?", type: "number", variables: { a: { max: 9, min: 1 }, b: { max: 9, min: 1 } } },
        ],
        "en",
      ).exercises,
    ).toEqual([
      {
        correctOptionIndexes: [1],
        kind: "multiple-choice",
        locales: { en: { options: ["3", "4"], prompt: "2 + 2?" } },
        selectionMode: "single",
        tags: [],
      },
      {
        kind: "numeric",
        locales: { en: { prompt: "{{a}} + {{b}}?" } },
        solution: { formula: "a + b", precision: 0 },
        tags: [],
        variables: { a: { max: 9, min: 1, type: "integer" }, b: { max: 9, min: 1, type: "integer" } },
      },
    ]);
  });

  it("become a numeric exercise with several labelled answers, and back (SLJ-139)", () => {
    const question = {
      answers: [
        { answer: "x * y", label: "Bob" },
        { answer: "x * y - z", label: "Carol" },
      ],
      prompt: "Alice has {{x}}, Bob {{y}} times more, Carol {{z}} less. Bob and Carol?",
      type: "number" as const,
      variables: { x: { max: 5, min: 2 }, y: { max: 3, min: 2 }, z: { max: 1, min: 1 } },
    };
    const [exercise] = testFromQuestions([question], "en").exercises;

    expect(exercise).toMatchObject({
      locales: { en: { solutionLabels: ["Bob", "Carol"] } },
      moreSolutions: [{ formula: "x * y - z", precision: 0 }],
      solution: { formula: "x * y", precision: 0 },
    });
    expect(() => testFromQuestions([{ prompt: "?", type: "number" }], "en")).toThrow("needs answer or answers");
  });

  // SLJ-174: read aloud in the language the question is in.
  it("can be read aloud in a language", () => {
    const [spoken, silent] = testFromQuestions(
      [
        { correct: [0], options: ["ispod", "na"], prompt: "Šta znači „under“?", readAloud: "en", type: "multiple_choice" as const },
        { correct: [0], options: ["da", "ne"], prompt: "Pitanje", type: "multiple_choice" as const },
      ],
      "sr",
    ).exercises;
    expect(spoken).toMatchObject({ speech: { lang: "en" } });
    expect("speech" in silent).toBe(false);
    // And read back, so an agent that rewrites the test keeps it.
    const [readBack] = questionsFromTest({ exercises: [{ ...spoken, id: "q1" }] } as never);
    expect(readBack).toMatchObject({ readAloud: "en" });
  });

  // A test read and written back keeps each question's picture.
  it("give back the picture above a question", () => {
    const [readBack] = questionsFromTest({
      exercises: [
        {
          correctOptionIndexes: [0],
          id: "q1",
          kind: "multiple-choice",
          media: { alt: "A cat and a box", decorative: false, kind: "image", url: "matko-asset://course/cat-behind-0123456789abcdef.png" },
          options: ["behind", "on"],
          prompt: "Where is the cat?",
          selectionMode: "single",
          tags: [],
        },
      ],
    } as never);
    expect(readBack).toMatchObject({ image: { alt: "A cat and a box", file: "cat-behind-0123456789abcdef.png" } });
    const [written] = testFromQuestions([readBack as never], "en").exercises;
    expect(written).toMatchObject({ media: { assetFilename: "cat-behind-0123456789abcdef.png", kind: "image" } });
  });

  // SLJ-179: areas as fractions of a course picture, and back.
  it("become find-in-the-picture exercises, and back", () => {
    const [exercise] = testFromQuestions(
      [
        {
          areas: [
            { height: 0.1, label: "the clock", shape: "ellipse" as const, width: 0.1, x: 0.8, y: 0.1 },
            { correct: false, height: 0.6, width: 0.3, x: 0.1, y: 0.5 },
          ],
          picture: "classroom-0123456789abcdef.png",
          pictureAlt: "A classroom",
          prompt: "Find the clock.",
          type: "find_in_picture" as const,
        },
      ],
      "en",
    ).exercises;
    expect(exercise).toMatchObject({
      areas: [
        { correct: true, id: "area-1", shape: "ellipse", x: 0.8 },
        { correct: false, id: "area-2", shape: "rect" },
      ],
      imageAssetFilename: "classroom-0123456789abcdef.png",
      kind: "find-in-picture",
      locales: { en: { areaLabels: ["the clock", ""], imageAlt: "A classroom", prompt: "Find the clock." } },
    });
    // An area past the picture's edge is cut to fit.
    expect((exercise as { areas: { height: number }[] }).areas[1].height).toBeCloseTo(0.5);
    const [readBack] = questionsFromTest({
      exercises: [
        {
          areaLabels: ["the clock"],
          areas: [{ correct: true, height: 0.1, id: "a", shape: "rect", width: 0.1, x: 0.8, y: 0.1 }],
          id: "q1",
          imageAlt: "A classroom",
          imageUrl: "matko-asset://course/classroom-0123456789abcdef.png",
          kind: "find-in-picture",
          prompt: "Find the clock.",
          tags: [],
        },
      ],
    } as never);
    expect(readBack).toMatchObject({ picture: "classroom-0123456789abcdef.png", pictureAlt: "A classroom", type: "find_in_picture" });
    expect((readBack as { areas: unknown[] }).areas[0]).toMatchObject({ label: "the clock", x: 0.8 });
  });

  // SLJ-178: groups with their cards, stored as one list with each card's group, and back.
  it("become sort-into-groups exercises, and back", () => {
    const [exercise] = testFromQuestions(
      [
        {
          groups: [
            { cards: ["dog", "door"], images: ["dog-0123456789abcdef.svg", null], name: "D" },
            { cards: ["ten"], name: "T" },
          ],
          prompt: "D or T?",
          type: "sort_groups" as const,
        },
      ],
      "en",
    ).exercises;
    expect(exercise).toEqual({
      cardGroups: [0, 0, 1],
      cardImages: ["dog-0123456789abcdef.svg", null, null],
      kind: "sort-groups",
      locales: { en: { cards: ["dog", "door", "ten"], groups: ["D", "T"], prompt: "D or T?" } },
      tags: [],
    });
    expect(() =>
      testFromQuestions([{ groups: [{ cards: ["a"], name: "A" }, { cards: [], name: "B" }], prompt: "?", type: "sort_groups" as const }], "en"),
    ).toThrow("2 to 16 cards");
    const [readBack] = questionsFromTest({
      exercises: [
        {
          cardGroups: [1, 0],
          cardImageUrls: [null, null],
          cards: ["ten", "dog"],
          groups: ["D", "T"],
          id: "q1",
          kind: "sort-groups",
          listen: false,
          noRightAnswer: false,
          prompt: "D or T?",
          tags: [],
        },
      ],
    } as never);
    expect(readBack).toEqual({
      groups: [
        { cards: ["dog"], name: "D" },
        { cards: ["ten"], name: "T" },
      ],
      prompt: "D or T?",
      type: "sort_groups",
    });
  });

  // SLJ-177: items in the right order, and back.
  it("become put-in-order exercises, and back", () => {
    const [exercise] = testFromQuestions(
      [{ items: ["dig", "seed", "water"], prompt: "Put in order.", type: "put_in_order" as const, images: ["dig-0123456789abcdef.svg", null, null] }],
      "en",
    ).exercises;
    expect(exercise).toEqual({
      images: ["dig-0123456789abcdef.svg", null, null],
      kind: "put-in-order",
      locales: { en: { items: ["dig", "seed", "water"], prompt: "Put in order." } },
      tags: [],
    });
    expect(() =>
      testFromQuestions([{ items: ["a", "b"], listen: true, prompt: "?", type: "put_in_order" as const }], "en"),
    ).toThrow("readAloud");
    const [readBack] = questionsFromTest({
      exercises: [
        {
          id: "q1",
          imageUrls: ["matko-asset://course/dig-0123456789abcdef.svg", null],
          items: ["dig", "seed"],
          kind: "put-in-order",
          listen: false,
          prompt: "Put in order.",
          tags: [],
        },
      ],
    } as never);
    expect(readBack).toEqual({ images: ["dig-0123456789abcdef.svg", null], items: ["dig", "seed"], prompt: "Put in order.", type: "put_in_order" });
  });

  // SLJ-231: written addition and subtraction, and back.
  it("become written calculations, and back", () => {
    const numbers = [
      { max: 9_999_999, min: 1_000_000 },
      { max: 999_999, min: 100_000 },
    ];
    const [exercise] = testFromQuestions(
      [{ numbers, operation: "subtract" as const, printSpace: "lg" as const, prompt: "Izračunaj pažljivo!", regrouping: "required" as const, type: "written_calculation" as const }],
      "sr",
    ).exercises;
    expect(exercise).toEqual({
      kind: "column-arithmetic",
      locales: { sr: { prompt: "Izračunaj pažljivo!" } },
      operands: numbers,
      operation: "subtract",
      regrouping: "required",
      space: "lg",
      tags: [],
    });
    // No print space asked for: none below the answer row.
    const [plain] = testFromQuestions([{ numbers, operation: "add" as const, prompt: "?", type: "written_calculation" as const }], "sr").exercises;
    expect(plain).toMatchObject({ space: "sm" });
    expect(() =>
      testFromQuestions([{ numbers: [...numbers, ...numbers], operation: "subtract" as const, prompt: "?", type: "written_calculation" as const }], "sr"),
    ).toThrow("exactly 2");
    expect(() =>
      testFromQuestions(
        [{ numbers: [{ max: 4, min: 0 }, { max: 4, min: 0 }], operation: "add" as const, prompt: "?", regrouping: "required" as const, type: "written_calculation" as const }],
        "sr",
      ),
    ).toThrow("follow the rules");
    const [readBack] = questionsFromTest({
      exercises: [
        {
          gradeCarries: true,
          id: "q1",
          kind: "column-arithmetic",
          operands: numbers,
          operation: "add",
          prompt: "Izračunaj!",
          regrouping: "any",
          solutionSpace: "md",
          tags: [],
        },
      ],
    } as never);
    expect(readBack).toEqual({ checkCarries: true, numbers, operation: "add", printSpace: "md", prompt: "Izračunaj!", type: "written_calculation" });
  });

  it("become word-types exercises, and back", () => {
    const question = {
      prompt: "Mark the subject and the predicate",
      text: "(The old dog){{s}} barks{{p}} at{{o}} night{{o}}.",
      type: "word_types" as const,
      wordTypes: [
        { icon: "—", name: "Subject", symbol: "s" },
        { color: "#fecaca", icon: "=", name: "Predicate", symbol: "p" },
        { name: "Other", symbol: "o" },
      ],
    };
    const [exercise] = testFromQuestions([question], "en").exercises;
    expect(exercise).toEqual({
      kind: "word-types",
      locales: { en: { prompt: question.prompt, text: question.text } },
      tags: [],
      wordTypes: [
        { color: "#bae6fd", icon: "—", id: "type_1", names: { en: "Subject" }, symbol: "s" },
        { color: "#fecaca", icon: "=", id: "type_2", names: { en: "Predicate" }, symbol: "p" },
        { color: "#bbf7d0", icon: "", id: "type_3", names: { en: "Other" }, symbol: "o" },
      ],
    });
    expect(() => testFromQuestions([{ ...question, text: "Dogs{{x}} bark{{p}}." }], "en")).toThrow("no word type has the symbol x");
    expect(() => testFromQuestions([{ ...question, text: "Dogs bark." }], "en")).toThrow("marks no word");
    expect(() =>
      testFromQuestions([{ ...question, wordTypes: [question.wordTypes[0], { name: "Again", symbol: "s" }] }], "en"),
    ).toThrow("same symbol");
    expect(() =>
      testFromQuestions([{ ...question, wordTypes: [{ color: "red", name: "Subject", symbol: "s" }] }], "en"),
    ).toThrow("isn't a hex color");

    const [readBack] = questionsFromTest({
      exercises: [
        {
          id: "q1",
          kind: "word-types",
          prompt: question.prompt,
          tags: [],
          tokens: [
            { kind: "word", value: "The old dog", wordTypeId: "type_1" },
            { kind: "text", value: " " },
            { kind: "word", value: "barks", wordTypeId: "type_2" },
            { kind: "text", value: "." },
          ],
          wordTypes: [
            { color: "#bae6fd", icon: "—", id: "type_1", name: "Subject", symbol: "s" },
            { color: "#fecaca", icon: "", id: "type_2", name: "Predicate", symbol: "p" },
          ],
        },
      ],
    } as never);
    expect(readBack).toEqual({
      prompt: question.prompt,
      text: "(The old dog){{s}} barks{{p}}.",
      type: "word_types",
      wordTypes: [
        { color: "#bae6fd", icon: "—", name: "Subject", symbol: "s" },
        { color: "#fecaca", name: "Predicate", symbol: "p" },
      ],
    });
  });

  it("let every word be clicked with everyWord, and read it back", () => {
    const [exercise] = testFromQuestions(
      [{ everyWord: true, prompt: "Označi subjekat", text: "Pas{{s}} laje.", type: "word_types", wordTypes: [{ name: "Subjekat", symbol: "s" }] }],
      "sr",
    ).exercises;
    expect(exercise).toMatchObject({ everyWord: true, kind: "word-types" });

    const [readBack] = questionsFromTest({
      exercises: [
        {
          id: "q1",
          kind: "word-types",
          prompt: "Označi subjekat",
          tags: [],
          tokens: [
            { kind: "word", value: "Pas", wordTypeId: "type_1" },
            { kind: "text", value: " " },
            { kind: "word", value: "laje", wordTypeId: "" },
            { kind: "text", value: "." },
          ],
          wordTypes: [{ color: "#bae6fd", icon: "", id: "type_1", name: "Subjekat", symbol: "s" }],
        },
      ],
    } as never);
    expect(readBack).toMatchObject({ everyWord: true, text: "Pas{{s}} laje." });
  });

  it("keep a word type's name in the other languages", () => {
    const question = { prompt: "Označi", text: "Pas{{s}} laje{{p}}.", type: "word_types" as const, wordTypes: [{ name: "Subjekat", symbol: "s" }, { name: "Predikat", symbol: "p" }] };
    const before = testFromQuestions([question], "sr");
    const after = keepOtherLanguages(
      testFromQuestions([{ ...question, prompt: "Mark", wordTypes: [{ name: "Subject", symbol: "s" }, { name: "Predicate", symbol: "p" }] }], "en"),
      before,
      "en",
    );
    expect(after.exercises[0]).toMatchObject({
      locales: { en: { prompt: "Mark" }, sr: { prompt: "Označi" } },
      wordTypes: [{ names: { en: "Subject", sr: "Subjekat" } }, { names: { en: "Predicate", sr: "Predikat" } }],
    });
  });

  // SLJ-176: pairs in order; heard items need a language.
  it("become match-the-pairs exercises, and back", () => {
    const [exercise] = testFromQuestions(
      [
        {
          left: ["happy", "sad"],
          listen: true,
          prompt: "Listen and match.",
          readAloud: "en",
          right: ["smiling face", "crying face"],
          rightImages: ["happy-0123456789abcdef.svg", "sad-0123456789abcdef.svg"],
          type: "match_pairs" as const,
        },
      ],
      "en",
    ).exercises;
    expect(exercise).toEqual({
      kind: "match-pairs",
      listenLeft: true,
      locales: { en: { left: ["happy", "sad"], prompt: "Listen and match.", right: ["smiling face", "crying face"] } },
      rightImages: ["happy-0123456789abcdef.svg", "sad-0123456789abcdef.svg"],
      speech: { lang: "en" },
      tags: [],
    });
    const question = (changes: Record<string, unknown>) =>
      [{ left: ["a", "b"], prompt: "?", right: ["1", "2"], type: "match_pairs" as const, ...changes }] as never;
    expect(() => testFromQuestions(question({ right: ["1", "2", "3"] }), "en")).toThrow("same number");
    expect(() => testFromQuestions(question({ listen: true }), "en")).toThrow("readAloud");
    expect(() => testFromQuestions(question({ leftImages: ["a.png"] }), "en")).toThrow("one entry per item");

    const [readBack] = questionsFromTest({
      exercises: [
        {
          hint: undefined,
          id: "q1",
          kind: "match-pairs",
          left: ["happy", "sad"],
          leftImageUrls: [null, null],
          listenLeft: true,
          prompt: "Listen and match.",
          right: ["smiling face", "crying face"],
          rightImageUrls: ["matko-asset://course/happy-0123456789abcdef.svg", null],
          speech: { lang: "en" },
          tags: [],
        },
      ],
    } as never);
    expect(readBack).toMatchObject({
      listen: true,
      readAloud: "en",
      rightImages: ["happy-0123456789abcdef.svg", null],
      type: "match_pairs",
    });
  });

  // SLJ-175: hear a hidden word, pick a picture.
  it("become listen-and-choose exercises, and back", () => {
    const [exercise] = testFromQuestions(
      [
        {
          correct: [0],
          images: ["under-0123456789abcdef.png", null],
          options: ["under the desk", "on the lamp"],
          prompt: "Listen and choose.",
          readAloud: "en",
          spoken: "Where is the blue kid? It's under the desk.",
          type: "listen_choose" as const,
        },
      ],
      "en",
    ).exercises;
    expect(exercise).toMatchObject({
      kind: "listen-choose",
      optionImages: ["under-0123456789abcdef.png", null],
      selectionMode: "single",
      speech: { lang: "en" },
      spoken: "Where is the blue kid? It's under the desk.",
    });
    expect(() =>
      testFromQuestions(
        [{ correct: [0], images: ["a.png"], options: ["a", "b"], prompt: "?", readAloud: "en", spoken: "a", type: "listen_choose" as const }],
        "en",
      ),
    ).toThrow("one entry per option");
  });

  it("become fill-in exercises, with the blanks in the order the text names them", () => {
    expect(
      testFromQuestions(
        [
          {
            blanks: { second: { answers: ["Tuesday"], matchCase: true }, first: { answers: ["Monday", "Mon"] } },
            hint: "Days start with a capital letter.",
            prompt: "Write the missing days",
            text: "{{first}}, {{second}}, Wednesday",
            type: "fill_in",
          },
        ],
        "en",
      ).exercises,
    ).toEqual([
      {
        kind: "missing-word",
        locales: {
          en: {
            hint: "Days start with a capital letter.",
            prompt: "Write the missing days",
            text: "{{first}}, {{second}}, Wednesday",
            variables: [
              { answers: ["Monday", "Mon"], matchCase: false, name: "first" },
              { answers: ["Tuesday"], matchCase: true, name: "second" },
            ],
          },
        },
        tags: [],
      },
    ]);
  });

  it("refuse a fill-in whose blanks and answers don't match", () => {
    const fillIn = { prompt: "Days", type: "fill_in" as const };

    expect(() => testFromQuestions([{ ...fillIn, blanks: {}, text: "No blank here" }], "en")).toThrow("no {{blank}}");
    expect(() => testFromQuestions([{ ...fillIn, blanks: {}, text: "{{d1}}" }], "en")).toThrow("no answers for the blank d1");
    expect(() =>
      testFromQuestions([{ ...fillIn, blanks: { d1: { answers: ["a"] }, d2: { answers: ["b"] } }, text: "{{d1}}" }], "en"),
    ).toThrow("has no blank d2");
  });

  it("carry an image above the question, with its alt text in the question's language", () => {
    const [exercise] = testFromQuestions(
      [
        {
          correct: [0],
          image: { alt: "A note on the second line", file: "nota-so-1a2b3c.svg" },
          options: ["so", "la"],
          prompt: "Which note is this?",
          type: "multiple_choice",
        },
      ],
      "sr",
    ).exercises;

    expect(exercise).toMatchObject({
      locales: { sr: { mediaAlt: "A note on the second line", prompt: "Which note is this?" } },
      media: { assetFilename: "nota-so-1a2b3c.svg", kind: "image" },
    });
    expect(() =>
      testFromQuestions(
        [{ correct: [0], image: { alt: "x", file: "../secret.png" }, options: ["a", "b"], prompt: "?", type: "multiple_choice" }],
        "en",
      ),
    ).toThrow("isn't a filename in the course");
  });

  it("become punctuation exercises (SLJ-145), with their own marks only when given", () => {
    const [exercise, withMarks] = testFromQuestions(
      [
        { prompt: "Upiši znake", text: "Ana reče: „Važi.“", type: "punctuation" },
        { marks: [",", ","], prompt: "Zarezi", text: "Jabuke, kruške i šljive.", type: "punctuation" },
      ],
      "sr",
    ).exercises;

    expect(exercise).toEqual({
      kind: "punctuation",
      locales: { sr: { prompt: "Upiši znake", text: "Ana reče: „Važi.“" } },
      tags: [],
    });
    expect(withMarks).toMatchObject({ marks: [","] });
    expect(() => testFromQuestions([{ prompt: "?", text: "Ana peva", type: "punctuation" }], "sr")).toThrow(
      "none of the marks to place",
    );
  });

  it("become rewrite exercises (SLJ-146), with the strict settings only when on", () => {
    const [exercise] = testFromQuestions(
      [
        {
          acceptWithoutDiacritics: true,
          prompt: "Napiši u upravnom govoru",
          solutions: ["Nena reče: „Kupiću hleb.“"],
          source: "Nena je rekla da će kupiti hleb.",
          type: "rewrite",
        },
      ],
      "sr",
    ).exercises;

    expect(exercise).toEqual({
      acceptWithoutDiacritics: true,
      kind: "rewrite",
      locales: {
        sr: {
          prompt: "Napiši u upravnom govoru",
          solutions: ["Nena reče: „Kupiću hleb.“"],
          source: "Nena je rekla da će kupiti hleb.",
        },
      },
      tags: [],
    });
  });

  it("refuse a correct option that doesn't exist", () => {
    expect(() =>
      testFromQuestions([{ correct: [2], options: ["a", "b"], prompt: "?", type: "multiple_choice" }], "en"),
    ).toThrow("past the last option");
  });
});

describe("the tools", () => {
  it("offer authoring only: nothing that publishes, shares or deletes", async () => {
    const names = (await client.listTools()).tools.map((tool) => tool.name).sort();

    expect(names).toEqual([
      "add_image",
      "commit_version",
      "create_course",
      "create_lesson",
      "create_program",
      "create_section",
      "create_section_test",
      "get_course",
      "get_program",
      "get_started",
      "list_courses",
      "list_programs",
      "read_lesson",
      "read_section_test",
      "set_lesson_style",
      "set_lesson_test",
      "set_section_test_questions",
      "update_course",
      "update_program",
      "update_section",
      "update_section_test",
      "write_lesson",
      "write_section_intro",
    ]);
  });

  // SLJ-259: an agent can give a timeline event a type and any icon of the set.
  it("tell agents about timeline event types and every icon", async () => {
    const writeLesson = (await client.listTools()).tools.find((tool) => tool.name === "write_lesson");

    expect(writeLesson?.description).toContain("type (what kind of event it is");
    expect(writeLesson?.description).toContain("battle, fortress");
    expect(writeLesson?.description).toContain("flask-conical");
    // SLJ-260: a bar of steps.
    expect(writeLesson?.description).toContain('scale ("steps"');
  });

  it("welcome the teacher in their language, with the courses they already have", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Arithmetic" });
    locale = "sr";

    const started = await call<{ language: string; welcome: string; yourCourses: { id: string; title: string }[] }>("get_started");

    expect(started.language).toBe("sr");
    expect(started.welcome).toMatch(/^Povezan sam sa aplikacijom Znamo\./);
    expect(started.welcome).toContain("Kako mogu da ti pomognem sa kursevima?");
    expect(started.welcome).toContain("- Predložim vrste zadataka");
    expect(started.yourCourses).toEqual([{ id: courseId, title: "Arithmetic" }]);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("make a course with a lesson, its test and a section test, commit it, and put it in a program", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Arithmetic" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, summary: "Adding up", title: "Addition" });
    const { lessonId } = await call<{ lessonId: string }>("create_lesson", {
      content: "## Two numbers\n\nPut them together.",
      courseId,
      sectionId,
      title: "Basics",
    });
    await call("set_lesson_test", {
      courseId,
      lessonId,
      questions: [{ correct: [0], options: ["4", "5"], prompt: "2 + 2?", type: "multiple_choice" }],
      sectionId,
    });
    await call("create_section_test", {
      courseId,
      questions: [{ answer: "a + b", prompt: "{{a}} + {{b}}?", type: "number", variables: { a: { max: 5, min: 1 }, b: { max: 5, min: 1 } } }],
      sectionId,
      title: "Review",
    });
    await call("write_section_intro", { content: "Welcome to adding.", courseId, sectionId });

    expect(await call("get_course", { courseId })).toMatchObject({
      sections: [
        {
          hasIntro: true,
          id: sectionId,
          lessons: [{ hasTest: true, id: lessonId, title: "Basics" }],
          summary: "Adding up",
          tests: [{ questionCount: 1, title: "Review" }],
          title: "Addition",
        },
      ],
      title: "Arithmetic",
    });
    expect(await call("read_lesson", { courseId, lessonId, sectionId })).toEqual({
      content: "## Two numbers\n\nPut them together.",
      questions: [{ correct: [0], options: ["4", "5"], prompt: "2 + 2?", type: "multiple_choice" }],
      settings: {},
      title: "Basics",
    });

    // A version the app would accept: committing checks the whole package.
    expect(await call("commit_version", { courseId, notes: "First version" })).toMatchObject({ version: expect.any(String) });

    const { programId } = await call<{ programId: string }>("create_program", { description: "Start here", title: "Maths" });
    await call("update_program", { courseIds: [courseId], programId, theme: { background: "#ffffff", foreground: "#111111", primary: "#cc3300" } });
    expect(await readProgram(programId)).toMatchObject({
      courses: [{ courseId }],
      locales: { en: { description: "Start here", title: "Maths" } },
      theme: { primary: "#cc3300" },
    });
    expect(await call("list_programs")).toEqual([{ courseCount: 1, description: "Start here", id: programId, title: "Maths" }]);
    expect(changed).toHaveBeenCalled();
  });

  it("make a graded test with points, and keep it graded when only its questions are replaced (SLJ-135)", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Exam" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "Final" });
    const question = { correct: [0], options: ["4", "5"], prompt: "2 + 2?", type: "multiple_choice" };
    const { testId } = await call<{ testId: string }>("create_section_test", {
      courseId,
      graded: true,
      questions: [{ ...question, points: 25 }],
      sectionId,
      title: "Final exam",
    });

    expect(await call("read_section_test", { courseId, sectionId, testId })).toEqual({
      questions: [{ ...question, points: 25 }],
      settings: { graded: true },
      title: "Final exam",
    });

    await call("set_section_test_questions", { courseId, questions: [question], sectionId, testId });
    expect(await call("read_section_test", { courseId, sectionId, testId })).toEqual({
      questions: [question],
      settings: { graded: true },
      title: "Final exam",
    });

    await call("set_section_test_questions", { courseId, graded: false, questions: [question], sectionId, testId });
    expect(await call("read_section_test", { courseId, sectionId, testId })).toEqual({
      questions: [question],
      settings: {},
      title: "Final exam",
    });
  });

  it("set course tags, tag questions, randomize by them, describe a test, and make a final test", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Days" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "Days" });
    await call("update_course", { courseId, tags: [{ label: "Lako" }, { color: "rose", label: "Teže" }] });
    expect(await call("get_course", { courseId })).toMatchObject({
      tags: [{ label: "Lako" }, { color: "rose", label: "Teže" }],
    });

    const question = (prompt: string, tag: string) => ({
      correct: [0],
      options: ["a", "b"],
      prompt,
      tags: [tag],
      type: "multiple_choice" as const,
    });
    const { testId } = await call<{ testId: string }>("create_section_test", {
      courseId,
      description: "Odaberi tačne odgovore.",
      questions: [question("1", "Lako"), question("2", "Lako"), question("3", "Teže")],
      sectionId,
      settings: { randomize: [{ count: 1, tag: "Lako" }, { count: 1, tag: "Teže" }] },
      title: "Days test",
    });
    expect(await call("read_section_test", { courseId, sectionId, testId })).toMatchObject({
      description: "Odaberi tačne odgovore.",
      questions: [{ tags: ["Lako"] }, { tags: ["Lako"] }, { tags: ["Teže"] }],
      settings: { randomize: [{ count: 1, tag: "Lako" }, { count: 1, tag: "Teže" }] },
    });

    // Renaming a tag's colour keeps it on the questions.
    await call("update_course", { courseId, tags: [{ color: "sky", label: "Lako" }, { label: "Teže" }] });
    expect(await call("read_section_test", { courseId, sectionId, testId })).toMatchObject({
      questions: [{ tags: ["Lako"] }, { tags: ["Lako"] }, { tags: ["Teže"] }],
    });

    const { testId: finalId } = await call<{ testId: string }>("create_section_test", {
      courseId,
      questions: [question("4", "Teže")],
      sectionId,
      settings: { exerciseCount: 3, graded: true, includeCourseExercises: true, partialCredit: true },
      title: "Final",
    });
    expect(await call("read_section_test", { courseId, sectionId, testId: finalId })).toMatchObject({
      settings: { exerciseCount: 3, graded: true, includeCourseExercises: true, partialCredit: true },
    });

    await expect(
      call("set_section_test_questions", { courseId, questions: [question("5", "Nope")], sectionId, testId }),
    ).rejects.toThrow('The course has no tag "Nope"');
  });

  it("make a region-picker question on one of the app's maps, checking its countries", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Maps" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "Europe" });
    const question = { correct: ["Hungary", "Romania"], map: "europe", prompt: "Click Serbia's neighbours", type: "region_picker" };
    const { testId } = await call<{ testId: string }>("create_section_test", {
      courseId,
      questions: [question],
      sectionId,
      title: "Neighbours",
    });

    expect(await call("read_section_test", { courseId, sectionId, testId })).toMatchObject({ questions: [question] });
    await expect(
      call("set_section_test_questions", {
        courseId,
        questions: [{ ...question, correct: ["Atlantis"] }],
        sectionId,
        testId,
      }),
    ).rejects.toThrow('the europe map has no "Atlantis"');
  });

  it("rename a section test in one language, keeping the others", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Days" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "Week" });
    const { testId } = await call<{ testId: string }>("create_section_test", {
      courseId,
      questions: [{ correct: [0], options: ["Monday", "Munday"], prompt: "Which is right?", type: "multiple_choice" }],
      sectionId,
      title: "Test: days",
    });

    await call("update_section_test", { courseId, sectionId, testId, title: "Recognising days" });

    expect(await call("get_course", { courseId })).toMatchObject({
      sections: [{ tests: [{ id: testId, questionCount: 1, title: "Recognising days" }] }],
    });
    await expect(call("update_section_test", { courseId, sectionId, testId: "section-test-missing", title: "x" })).rejects.toThrow(
      'No test "section-test-missing"',
    );
  });

  it("copy an image into a course and give back its lesson block", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Pictures" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "One" });
    const imagePath = path.join(userDataDir, "thor.png");
    await fs.writeFile(imagePath, Buffer.from("not really a png"));

    const { block, filename } = await call<{ block: string; filename: string }>("add_image", {
      alt: "Thor [with] his hammer",
      caption: 'Max Koch, "public domain"',
      courseId,
      filePath: imagePath,
    });

    expect(filename).toMatch(/^thor-[0-9a-f]+\.png$/);
    expect(block).toBe(`[znamo-block]: <> (image)\n![Thor with his hammer](${filename} "Max Koch, 'public domain'")`);
    const { lessonId } = await call<{ lessonId: string }>("create_lesson", {
      content: `[znamo-block]: <> (markdown)\nThursday is Thor's day.\n\n${block}`,
      courseId,
      sectionId,
      title: "Thursday",
    });
    expect(await call("read_lesson", { courseId, lessonId, sectionId })).toMatchObject({
      content: `[znamo-block]: <> (markdown)\nThursday is Thor's day.\n\n${block}`,
    });
  });

  // SLJ-258: the course's lesson style, as Course settings → Lesson style.
  it("set a course's font and large first letter, keeping what's left out", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Kings" });
    const fontPath = path.join(userDataDir, "EBGaramond-VariableFont_wght.ttf");
    await fs.writeFile(fontPath, Buffer.from("not really a font"));

    const { style } = await call<{ style: { font: { file: string } } }>("set_lesson_style", {
      courseId,
      firstLetter: true,
      fontFilePath: fontPath,
    });
    expect(style).toEqual({
      firstLetter: "large",
      font: { file: expect.stringMatching(/^ebgaramond-variablefont-wght-[0-9a-f]+\.ttf$/), name: "EB Garamond", use: ["headings", "periods", "firstLetter"] },
    });
    expect(await call("set_lesson_style", { courseId, fontUse: ["text", "headings"] })).toEqual({
      style: { firstLetter: "large", font: { ...style.font, use: ["headings", "text"] } },
    });
    expect(await call("get_course", { courseId })).toMatchObject({ style: { firstLetter: "large" } });
    // A title change keeps the style.
    await call("update_course", { courseId, title: "Kings and queens" });
    expect(await call("set_lesson_style", { courseId, removeFont: true })).toEqual({ style: { firstLetter: "large" } });
    await expect(call("set_lesson_style", { courseId, fontName: "X" })).rejects.toThrow("no font yet");
    expect(await call("set_lesson_style", { courseId, firstLetter: false })).toEqual({ style: null });
  });

  it("refuse an image path that isn't absolute or isn't a file", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Pictures" });

    await expect(call("add_image", { alt: "x", courseId, filePath: "thor.png" })).rejects.toThrow("must be absolute");
    await expect(call("add_image", { alt: "x", courseId, filePath: userDataDir })).rejects.toThrow("is not a file");
  });

  it("update titles, and rewrite a lesson in place", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "Draft title" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "One" });
    const { lessonId } = await call<{ lessonId: string }>("create_lesson", { courseId, sectionId, title: "First" });

    await call("update_course", { courseId, description: "All about it", title: "Final title" });
    await call("update_section", { courseId, sectionId, title: "Uno" });
    await call("write_lesson", { content: "New text.", courseId, lessonId, sectionId, title: "Renamed" });

    const details = await getCourseDetails(await ensureLocalCoursesRoot(), courseId, "en");
    expect(details).toMatchObject({ description: "All about it", title: "Final title" });
    expect(details?.sections[0]).toMatchObject({ lessons: [{ body: "[znamo-block]: <> (markdown)\nNew text.", id: lessonId, title: "Renamed" }], title: "Uno" });
  });

  it("add languages to a course, and have Serbian's Cyrillic made from its Latin", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { language: "sr", title: "Vizantija" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "Carstvo" });
    const { lessonId } = await call<{ lessonId: string }>("create_lesson", { content: "Car **Konstantin**.", courseId, sectionId, title: "Carigrad" });

    // English, named in the same call; then the Cyrillic made from the Latin.
    await call("update_course", { addLanguages: ["en"], courseId, language: "en", title: "Byzantium" });
    await call("update_course", { courseId, serbianScript: "sr" });
    expect(await call("get_course", { courseId })).toMatchObject({
      languages: ["en", "sr", "sr-Cyrl"],
      serbianScript: { generated: "sr-Cyrl", written: "sr" },
      title: "Vizantija",
    });
    await call("write_lesson", { content: "Emperor **Constantine**.", courseId, language: "en", lessonId, sectionId, title: "Constantinople" });
    const root = await ensureLocalCoursesRoot();
    expect((await getCourseDetails(root, courseId, "en"))?.sections[0].lessons[0]).toMatchObject({ body: expect.stringContaining("Emperor"), title: "Constantinople" });
    expect((await getCourseDetails(root, courseId, "sr-Cyrl"))?.sections[0].lessons[0]).toMatchObject({ body: expect.stringContaining("Константин"), title: "Цариград" });

    // Asking again changes nothing; never another written script, or an unknown language.
    await call("update_course", { addLanguages: ["en", "sr"], courseId, serbianScript: "sr" });
    await expect(call("update_course", { courseId, serbianScript: "sr-Cyrl" })).rejects.toThrow("already makes its Cyrillic from its Latin");
    await expect(call("update_course", { addLanguages: ["de"], courseId })).rejects.toThrow('Unknown language "de"');
  });

  it("keep a test's other languages when its questions are written in one", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { language: "sr", title: "Vizantija" });
    await call("update_course", { addLanguages: ["en"], courseId });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "Carstvo" });
    const sr = [
      { correct: [1], options: ["313.", "330."], prompt: "Kada je osnovan Carigrad?", type: "multiple_choice" },
      { answer: "1453", prompt: "Kada je pao Carigrad?", type: "number" },
    ];
    const { testId } = await call<{ testId: string }>("create_section_test", { courseId, questions: sr, sectionId, title: "Provera" });
    const en = [
      { correct: [1], options: ["313", "330"], prompt: "When was Constantinople founded?", type: "multiple_choice" },
      { answer: "1453", prompt: "When did Constantinople fall?", type: "number" },
    ];
    await call("set_section_test_questions", { courseId, language: "en", questions: en, sectionId, testId });
    const read = (language: string) => call<{ questions: { options?: string[]; prompt: string }[] }>("read_section_test", { courseId, language, sectionId, testId });
    expect((await read("sr")).questions.map((question) => question.prompt)).toEqual(["Kada je osnovan Carigrad?", "Kada je pao Carigrad?"]);
    expect((await read("en")).questions[0]).toMatchObject({ options: ["313", "330"], prompt: "When was Constantinople founded?" });

    // A question with another number of options loses the other language's wording.
    await call("set_section_test_questions", {
      courseId,
      language: "en",
      questions: [{ ...en[0], options: ["313", "330", "395"] }, en[1]],
      sectionId,
      testId,
    });
    expect((await read("sr")).questions.map((question) => question.prompt)).toEqual(["", "Kada je pao Carigrad?"]);
  });

  it("never make a script that was written by hand", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { language: "sr", title: "Vladari" });
    await call("update_course", { addLanguages: ["sr-Cyrl"], courseId });
    await expect(call("update_course", { courseId, serbianScript: "sr" })).rejects.toThrow("written by hand");
  });

  // SLJ-255: a Serbian course that makes its Cyrillic from its Latin.
  async function serbianCourse(serbianScript: { source: "sr" | "sr-Cyrl" } | null) {
    const { courseId } = await call<{ courseId: string }>("create_course", { language: "sr", title: "Vladari" });
    const { sectionId } = await call<{ sectionId: string }>("create_section", { courseId, title: "Nemanjići" });
    const { lessonId } = await call<{ lessonId: string }>("create_lesson", { courseId, sectionId, title: "Stefan" });
    const manifestPath = path.join(await ensureLocalCoursesRoot(), courseId, "draft", "course.json");
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    manifest.supportedLocales = ["sr", "sr-Cyrl"];
    manifest.locales["sr-Cyrl"] = { description: "", title: "Владари" };
    if (serbianScript) manifest.serbianScript = serbianScript;
    else delete manifest.serbianScript;
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));
    return { courseId, lessonId, sectionId };
  }

  it("refuse a write in the script a Serbian course makes from the other, saying which to write", async () => {
    const { courseId, lessonId, sectionId } = await serbianCourse({ source: "sr" });

    await expect(call("write_lesson", { content: "Текст.", courseId, language: "sr-Cyrl", lessonId, sectionId })).rejects.toThrow(
      'This course makes its Cyrillic ("sr-Cyrl") from its Latin ("sr")',
    );
    await expect(call("update_section", { courseId, language: "sr-Cyrl", sectionId, title: "Немањићи" })).rejects.toThrow('Write it in "sr"');
    // Reading it is fine, and get_course says which script is written.
    await call("read_lesson", { courseId, language: "sr-Cyrl", lessonId, sectionId });
    expect(await call("get_course", { courseId })).toMatchObject({
      serbianScript: { generated: "sr-Cyrl", keepAsWritten: [], written: "sr" },
    });
  });

  it("write the source script of such a course, and either script of one that writes both", async () => {
    const generated = await serbianCourse({ source: "sr" });
    await call("write_lesson", { ...generated, content: "Tekst.", language: "sr" });

    const both = await serbianCourse(null);
    await call("write_lesson", { ...both, content: "Tekst.", language: "sr" });
    await call("write_lesson", { ...both, content: "Текст.", language: "sr-Cyrl" });
    expect(await call("get_course", { courseId: both.courseId })).not.toHaveProperty("serbianScript");
  });

  it("refuse a language the course doesn't have, as an error the agent sees", async () => {
    const { courseId } = await call<{ courseId: string }>("create_course", { title: "English only" });

    await expect(call("get_course", { courseId, language: "sr" })).rejects.toThrow('doesn\'t have the language "sr"');
    await expect(call("get_course", { courseId: "../etc" })).rejects.toThrow("Invalid course id");
  });
});
