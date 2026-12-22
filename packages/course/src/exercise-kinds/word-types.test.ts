import { describe, expect, it } from "vitest";

import {
  cycleWordTypeSelection,
  decodeWordTypeSelections,
  encodeWordTypeSelections,
  isValidWordTypeColor,
  wordTypesExerciseRuntime,
} from "./word-types";
import type { WordTypeCourseExercise } from "../course-package";

describe("word-type selection encoding", () => {
  it("decodes an empty/invalid raw value to all-unanswered", () => {
    expect(decodeWordTypeSelections("", 3)).toEqual(["", "", ""]);
    expect(decodeWordTypeSelections("not json", 2)).toEqual(["", ""]);
  });

  it("rejects a decoded array of the wrong length", () => {
    expect(decodeWordTypeSelections(encodeWordTypeSelections(["n"]), 2)).toEqual(["", ""]);
  });

  it("round-trips a valid selection array", () => {
    const encoded = encodeWordTypeSelections(["n", "", "v"]);

    expect(decodeWordTypeSelections(encoded, 3)).toEqual(["n", "", "v"]);
  });

  it("cycles a word's selection through the defined types and back to unselected", () => {
    const wordTypeIds = ["wt_noun", "wt_verb"];
    const empty = encodeWordTypeSelections(["", ""]);

    const first = cycleWordTypeSelection(empty, 0, wordTypeIds, 2);
    expect(decodeWordTypeSelections(first, 2)).toEqual(["wt_noun", ""]);

    const second = cycleWordTypeSelection(first, 0, wordTypeIds, 2);
    expect(decodeWordTypeSelections(second, 2)).toEqual(["wt_verb", ""]);

    const third = cycleWordTypeSelection(second, 0, wordTypeIds, 2);
    expect(decodeWordTypeSelections(third, 2)).toEqual(["", ""]);
  });

  it("only advances the targeted word's selection", () => {
    const wordTypeIds = ["wt_noun", "wt_verb"];
    const initial = encodeWordTypeSelections(["wt_noun", ""]);

    const next = cycleWordTypeSelection(initial, 1, wordTypeIds, 2);

    expect(decodeWordTypeSelections(next, 2)).toEqual(["wt_noun", "wt_noun"]);
  });
});

describe("isValidWordTypeColor", () => {
  it("accepts a legacy named CourseTagColor", () => {
    expect(isValidWordTypeColor("sky")).toBe(true);
  });

  it("accepts a 3- or 6-digit hex color, case-insensitively", () => {
    expect(isValidWordTypeColor("#bae6fd")).toBe(true);
    expect(isValidWordTypeColor("#ABC")).toBe(true);
  });

  it("rejects a color that is neither a named color nor a hex string", () => {
    expect(isValidWordTypeColor("not-a-color")).toBe(false);
    expect(isValidWordTypeColor("bae6fd")).toBe(false);
    expect(isValidWordTypeColor(42)).toBe(false);
  });
});

// SLJ-140: the summary after a graded test.
describe("word-types review", () => {
  it("gives each marked word the type the student chose and the right one", () => {
    const exercise = {
      id: "w",
      kind: "word-types",
      prompt: "Mark the words",
      tags: [],
      tokens: [
        { kind: "word", value: "Cats", wordTypeId: "n" },
        { kind: "text", value: " " },
        { kind: "word", value: "run", wordTypeId: "v" },
      ],
      wordTypes: [
        { color: "sky", icon: "", id: "n", name: "noun", symbol: "N" },
        { color: "rose", icon: "", id: "v", name: "verb", symbol: "V" },
      ],
    } as WordTypeCourseExercise;

    expect(
      wordTypesExerciseRuntime.review!(exercise, { kind: "word-types" } as never, encodeWordTypeSelections(["n", "n"])),
    ).toEqual([
      { answer: "noun", isCorrect: true, label: "Cats", solution: "noun" },
      { answer: "noun", isCorrect: false, label: "run", solution: "verb" },
    ]);
  });
});

describe("word-types with every word clickable", () => {
  const exercise = {
    id: "w",
    kind: "word-types",
    prompt: "Mark the subject",
    tags: [],
    tokens: [
      { kind: "word", value: "Pas", wordTypeId: "s" },
      { kind: "text", value: " " },
      { kind: "word", value: "laje", wordTypeId: "" },
      { kind: "text", value: " " },
      { kind: "word", value: "glasno", wordTypeId: "" },
    ],
    wordTypes: [{ color: "#fecaca", icon: "", id: "s", name: "Subjekat", symbol: "s" }],
  } as WordTypeCourseExercise;
  const grade = (selections: string[]) =>
    wordTypesExerciseRuntime.grade(exercise, { kind: "word-types" } as never, encodeWordTypeSelections(selections));

  it("is right with the typed words marked and the others left alone", () => {
    expect(grade(["s", "", ""])).toEqual({ isCorrect: true });
  });

  it("counts a word marked that should stay unmarked against the student", () => {
    expect(grade(["s", "s", ""])).toEqual({ isAnswered: true, isCorrect: false, share: 0 });
    expect(grade(["", "", ""])).toMatchObject({ isAnswered: false });
  });

  it("reviews only the words that were marked or should have been", () => {
    expect(
      wordTypesExerciseRuntime.review!(exercise, { kind: "word-types" } as never, encodeWordTypeSelections(["s", "s", ""])),
    ).toEqual([
      { answer: "Subjekat", isCorrect: true, label: "Pas", solution: "Subjekat" },
      { answer: "Subjekat", isCorrect: false, label: "laje", solution: "" },
    ]);
  });

  it("accepts everyWord only as a boolean", () => {
    const shared = {
      kind: "word-types",
      locales: { sr: { prompt: "Označi", text: "Pas{{s}} laje." } },
      tags: [],
      wordTypes: [{ color: "#fecaca", icon: "", id: "s", names: { sr: "Subjekat" }, symbol: "s" }],
    };
    expect(wordTypesExerciseRuntime.isValid({ ...shared, everyWord: true })).toBe(true);
    expect(wordTypesExerciseRuntime.isValid({ ...shared, everyWord: "yes" })).toBe(false);
  });
});
