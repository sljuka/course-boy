import fs from "node:fs/promises";
import path from "node:path";
import { COURSE_FONT_USES, fontNameFromFilename, type CourseFontUse, type CourseStyle } from "@matko/course/course-style";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type {
  CourseExercise,
  CourseTest,
  SharedTestDefinition,
  SharedTestExerciseDefinition,
} from "@matko/course/course-package";
import { resolveAssetFilename } from "@matko/course/course-asset-id";
import { isValidCourseId } from "@matko/course/course-id";
import {
  DEFAULT_PUNCTUATION_MARKS,
  joinPunctuationSentence,
  normalizeMarks,
  parsePunctuationText,
} from "@matko/course/punctuation";
import { regionPickerSvgPresets } from "../src/lib/region-picker-svg-presets";
import { type CourseTagDefinition, createCourseTagDefinition, courseTagColorOptions } from "@matko/course/course-tags";
import { isExerciseCount } from "@matko/course/course-exercise-pool";
import type { CourseExerciseMedia } from "@matko/course/exercise-media";
import { canSatisfy as canSatisfyColumnRules, MAX_COLUMN_OPERAND, MAX_COLUMN_OPERANDS, MIN_COLUMN_OPERANDS } from "@matko/course/exercise-kinds/column-arithmetic";
import { SPEECH_LANGUAGES } from "@matko/course/exercise-speech";
import { isValidWordTypeColor, MAX_WORD_TYPE_ICON_LENGTH } from "@matko/course/exercise-kinds/word-types";
import { DEFAULT_EXERCISE_POINTS, MAX_EXERCISE_POINTS, MIN_EXERCISE_POINTS } from "@matko/course/grade-bands";
import { isLocale, type Locale } from "../src/lib/i18n";
import { TIMELINE_ICON_NAMES } from "../src/lib/timeline-icon-set";
import { BLOCK_MARKER_PATTERN, blockMarker } from "@matko/course/lesson-block-markers";
import { extractMissingWordVariableNames, missingWordTextFromSegments } from "@matko/course/missing-word-markup";
import { extractWordTypeSymbols } from "@matko/course/word-type-markup";
import type { ProgramCourse, ProgramTheme } from "@matko/course/program-package";
import {
  createLocalCourseDraft,
  createLocalCourseLesson,
  createLocalCourseSection,
  createLocalCourseSectionTest,
  cutLocalCourseVersion,
  ensureLocalCoursesRoot,
  applyCourseSvgPreset,
  getLocalCourseLessonTestDraft,
  getLocalCourseSectionTestDraft,
  readSvgPresetShapeIds,
  updateLocalCourseDraftMetadata,
  updateLocalCourseLessonContent,
  updateLocalCourseLessonMetadata,
  updateLocalCourseLessonTest,
  updateLocalCourseSection,
  updateLocalCourseSectionIntro,
  updateLocalCourseSectionTest,
  updateLocalCourseSectionTestMetadata,
  uploadCourseAssetFromBytes,
} from "./course-paths";
import { getCourseDetails, listCourses } from "./course-registry";
import { agentWelcomeText } from "./main-texts";
import { createProgram, listPrograms, readProgram, updateProgram } from "./program-paths";

// The tools Znamo offers an agent over MCP (SLJ-68): making courses and
// programs on the open profile, through the same functions as the app's own
// IPC handlers, so their checks and safe writes apply unchanged.
//
// Deliberately not here (the person does these in the app): publishing,
// sharing codes, maintainers, anything with the publishing identity or its
// password, and removing courses, programs or profiles.
//
// Agents get simple formats: a lesson is Markdown, a test is a list of
// questions; the conversions to the stored formats are below.

export type McpToolDeps = {
  // The language the teacher uses Znamo in: get_started's welcome is in it.
  locale(): Locale;
  // A course's entry for a program (its code once published, and its titles).
  ownCourseEntry(courseId: string): Promise<ProgramCourse>;
  // Something changed on disk: the open window refreshes what it shows.
  changed(): void;
};

// Sent to the agent when it connects (MCP's server instructions), so its
// first reply can show the teacher what they can do together.
export const MCP_INSTRUCTIONS = [
  "Znamo is the app this teacher makes courses in; these tools create and edit their courses, lessons, tests and programs.",
  "When the teacher first talks to you in a conversation, or asks what you can do with Znamo, call get_started, pass its welcome on in your own words and in its language, and ask how they'd like you to help.",
  "The teacher is in charge of their courses: prefer organising, suggesting and bringing in their own material in their own words, and write lessons or questions only when they ask you to.",
  "Before you create or change anything in a course, say what you're about to do and wait for the teacher's go-ahead.",
  "Publishing, sharing and removing anything are done by the teacher in the app, never by you.",
].join(" ");

// ─── Lessons: Markdown in, the stored block format out ──────────────────────

const MARKDOWN_MARKER = blockMarker("markdown");
const HEADING_MARKER = blockMarker("heading");

// Plain Markdown becomes one Markdown block; a body that already has
// `[znamo-block]` markers (read from a lesson with images or exercises) is
// kept as it is.
export function lessonBodyFromMarkdown(markdown: string): string {
  const trimmed = markdown.trim();
  if (trimmed === "") return "";
  return trimmed.split("\n").some((line) => BLOCK_MARKER_PATTERN.test(line)) ? trimmed : `${MARKDOWN_MARKER}\n${trimmed}`;
}

// A lesson body for an agent: plain Markdown when it holds only text and
// headings (nothing lost by writing it back), else as stored, markers and all.
export function lessonBodyToMarkdown(body: string): string {
  const lines = body.split("\n");
  const markers = lines.filter((line) => BLOCK_MARKER_PATTERN.test(line));
  if (markers.some((line) => line !== MARKDOWN_MARKER && line !== HEADING_MARKER)) return body.trim();
  return lines
    .filter((line) => !BLOCK_MARKER_PATTERN.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// add_image copies a file the agent names; a bound keeps one mistaken path
// from filling the course with a huge file.
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// ─── Tests: a list of questions ─────────────────────────────────────────────

// A graded test's points for a question (SLJ-135).
const points = z
  .number()
  .int()
  .min(MIN_EXERCISE_POINTS)
  .max(MAX_EXERCISE_POINTS)
  .optional()
  .describe(`Points for solving it in a graded test (default ${DEFAULT_EXERCISE_POINTS})`);

// Read aloud (SLJ-174): the language the question's text is in; the
// student's voice for it reads the question and its options.
const readAloud = z
  .enum(SPEECH_LANGUAGES)
  .optional()
  .describe(
    'Give the question a 🔊 button that reads it (and its options) aloud, in this language: the one its text is in, e.g. "en" for English words in a course for Serbian students',
  );

// A question's tags, by label: the course's own (update_course sets them).
// Randomization picks by them (SLJ-135 follow-up).
const tags = z
  .array(z.string().min(1))
  .optional()
  .describe("Labels of the course's tags this question has, for a test's randomization rules");

// A picture above the question (SLJ-56): a file already in the course, as
// add_image returns it. Not for region_picker, whose map is the picture.
const image = z
  .object({
    alt: z.string().min(1).describe("What the image shows, for students who can't see it"),
    file: z.string().min(1).describe("The image's filename in the course, as add_image returned it"),
  })
  .optional()
  .describe("An image shown above the question, e.g. a diagram the question is about");

// A word type's color when the agent gives none: the light colors the
// editor's palette starts with (word-types-logic.ts), in turn.
const DEFAULT_WORD_TYPE_COLORS = ["#bae6fd", "#fecaca", "#bbf7d0", "#fde68a", "#e9d5ff", "#fbcfe8", "#e7e5e4"];

const questionSchema = z.discriminatedUnion("type", [
  // Listen and choose (SLJ-175): the student hears `spoken` (never shown) and
  // picks the matching option, a picture or text.
  z.object({
    type: z.literal("listen_choose"),
    image,
    prompt: z.string().min(1).describe('The visible instruction, e.g. "Listen and choose the picture."'),
    spoken: z.string().min(1).describe('What the student hears and never sees, e.g. "under" or "Where is the blue kid?"'),
    readAloud: z.enum(SPEECH_LANGUAGES).describe('The language of `spoken`, e.g. "en"'),
    options: z
      .array(z.string().min(1))
      .min(2)
      .describe("Each option's text; with a picture, what it shows (its alt text)"),
    images: z
      .array(z.string().min(1).nullable())
      .optional()
      .describe("A picture per option (filenames as add_image returned them), null for a text option; same length as options"),
    correct: z.array(z.number().int().min(0)).min(1).describe("0-based indexes of the correct options"),
    hint: z.string().optional(),
    points,
    tags,
  }),
  // Match the pairs (SLJ-176): `left[i]` goes with `right[i]`; the student
  // sees both columns shuffled and pairs them by tapping.
  z.object({
    type: z.literal("match_pairs"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Match the words and the pictures."'),
    left: z
      .array(z.string().min(1))
      .min(2)
      .max(8)
      .describe("The left column, 2 to 8 items; with a picture, what it shows (its alt text); with listen, what's heard"),
    right: z.array(z.string().min(1)).min(2).max(8).describe("The right column: right[i] is left[i]'s partner"),
    leftImages: z
      .array(z.string().min(1).nullable())
      .optional()
      .describe("A picture per left item (filenames as add_image returned them), null for a text item; same length as left"),
    rightImages: z
      .array(z.string().min(1).nullable())
      .optional()
      .describe("A picture per right item, null for a text item; same length as right"),
    listen: z
      .boolean()
      .optional()
      .describe("The left items are heard (read aloud in `readAloud`'s language), never shown: e.g. hear a word, pair it with its picture"),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  // Put in order (SLJ-177): `items` in the right order; the student sees them
  // shuffled and numbers them by tapping in turn.
  z.object({
    type: z.literal("put_in_order"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Put the story in order."'),
    items: z
      .array(z.string().min(1))
      .min(2)
      .max(10)
      .describe("2 to 10 items in the RIGHT order; with a picture, what it shows (its alt text); with listen, what's heard"),
    images: z
      .array(z.string().min(1).nullable())
      .optional()
      .describe("A picture per item (filenames as add_image returned them), null for a text item; same length as items"),
    listen: z
      .boolean()
      .optional()
      .describe("The items are heard (read aloud in `readAloud`'s language), never shown: e.g. hear the steps, put them in order"),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  // Sort into groups (SLJ-178): each group with the cards that belong in it;
  // the student sees one shuffled pile and sorts it.
  z.object({
    type: z.literal("sort_groups"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Is it D or T? Listen and sort."'),
    groups: z
      .array(
        z.object({
          name: z.string().min(1).describe('The group\'s name, e.g. "D" or "Animals"'),
          cards: z
            .array(z.string().min(1))
            .describe("The cards that belong in it; with a picture, what it shows (its alt text); with listen, what's heard"),
          images: z
            .array(z.string().min(1).nullable())
            .optional()
            .describe("A picture per card (filenames as add_image returned them), null for a text card; same length as cards"),
        }),
      )
      .min(2)
      .max(4)
      .describe("2 to 4 groups, 2 to 16 cards in all"),
    listen: z
      .boolean()
      .optional()
      .describe("The cards are heard (read aloud in `readAloud`'s language), never shown: e.g. hear a word, sort it by its first sound"),
    noRightAnswer: z
      .boolean()
      .optional()
      .describe('An activity, nothing checked: e.g. "I like / I don\'t like"; put each card in any group'),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  // Find in the picture (SLJ-179): areas on a course picture, as fractions of
  // its width and height; the student taps the right one(s).
  z.object({
    type: z.literal("find_in_picture"),
    prompt: z.string().min(1).describe('The question, e.g. "Find the clock."'),
    picture: z.string().min(1).describe("The picture's filename in the course, as add_image returned it"),
    pictureAlt: z.string().min(1).describe("What the picture shows, for students who can't see it"),
    areas: z
      .array(
        z.object({
          label: z.string().optional().describe('What the area is, e.g. "the clock" (shown in the summary)'),
          x: z.number().min(0).max(1).describe("Left edge, as a fraction of the picture's width (0 = left, 1 = right)"),
          y: z.number().min(0).max(1).describe("Top edge, as a fraction of the picture's height"),
          width: z.number().gt(0).max(1).describe("Width, as a fraction of the picture's width"),
          height: z.number().gt(0).max(1).describe("Height, as a fraction of the picture's height"),
          shape: z.enum(["rect", "ellipse"]).optional().describe("Default rect"),
          correct: z.boolean().optional().describe("A right answer (default true); false for a decoy that counts as a wrong tap"),
        }),
      )
      .min(1)
      .max(20),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  z.object({
    type: z.literal("multiple_choice"),
    image,
    prompt: z.string().min(1),
    options: z.array(z.string().min(1)).min(2),
    correct: z.array(z.number().int().min(0)).min(1).describe("0-based indexes of the correct options"),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  z.object({
    type: z.literal("number"),
    image,
    prompt: z
      .string()
      .min(1)
      .describe(
        "May use variables as {{a}}; each is rolled anew for every student. The braces can also hold a formula over the variables, e.g. {{a * 100}}, to show a calculated number",
      ),
    answer: z
      .string()
      .min(1)
      .optional()
      .describe('A number ("42") or a formula over the variables ("a + b"). Give this or `answers`.'),
    answers: z
      .array(
        z.object({
          label: z.string().min(1).describe('What this box asks for, e.g. "Bob"'),
          answer: z
            .string()
            .min(1)
            .describe("A number or a formula over the variables; a later answer can use earlier ones as solution1, solution2…"),
          decimals: z.number().int().min(0).max(6).optional(),
        }),
      )
      .min(2)
      .optional()
      .describe("Several solutions, each answered in its own labelled box (instead of `answer`)"),
    decimals: z.number().int().min(0).max(6).optional().describe("Decimal places the answer is checked to (default 0)"),
    variables: z
      .record(
        z.string().regex(/^[a-z][a-z0-9_]*$/),
        z.object({ min: z.number().int(), max: z.number().int() }),
      )
      .optional()
      .describe("Whole-number variables used in the prompt and formula"),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  z.object({
    type: z.literal("fill_in"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Write the missing day"'),
    text: z
      .string()
      .min(1)
      .describe('The text the student fills in, with a named blank for each typed answer: "Monday, {{d2}}, Wednesday"'),
    blanks: z
      .record(
        z.string().regex(/^\w+$/),
        z.object({
          answers: z.array(z.string().trim().min(1)).min(1).describe("Every answer accepted for this blank"),
          matchCase: z.boolean().optional().describe("Whether capital letters must match too (default false)"),
        }),
      )
      .describe("Each blank named in the text, with its accepted answers"),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  z.object({
    type: z.literal("punctuation"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Put in the punctuation marks"'),
    text: z
      .string()
      .min(1)
      .describe('The sentence as it should be, with its marks: "Učiteljica reče: „Sutra idemo u pozorište.“". The student sees it without them and places each one.'),
    marks: z
      .array(z.string().length(1))
      .optional()
      .describe(`The marks taken out and offered to the student (default ${DEFAULT_PUNCTUATION_MARKS.join(" ")}); others stay in the text`),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  z.object({
    type: z.literal("rewrite"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Write the sentence in direct speech"'),
    source: z.string().optional().describe("The sentence to rewrite, shown above the answer field"),
    solutions: z
      .array(z.string().trim().min(1))
      .min(1)
      .describe("Every answer that counts as right; the student's must match one (spacing never counts, punctuation and word order do)"),
    matchCase: z.boolean().optional().describe("Capital letters must match too (default false)"),
    matchQuotes: z.boolean().optional().describe('The kind of quotes must match too, „ “ vs " (default false)'),
    acceptWithoutDiacritics: z.boolean().optional().describe("Letters without diacritics count, c for č (default false)"),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  // The word-types kind: the student marks words in a text with a type, e.g.
  // noun and verb, or subject and predicate.
  z.object({
    type: z.literal("word_types"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Mark the nouns and the verbs"'),
    wordTypes: z
      .array(
        z.object({
          name: z.string().trim().min(1).describe('What the student marks, e.g. "Noun"'),
          symbol: z.string().length(1).describe('One character that stands for it in the text, e.g. "n"'),
          color: z
            .string()
            .optional()
            .describe('The marker\'s color, a hex like "#bae6fd" (default: one of the app\'s light colors)'),
          icon: z
            .string()
            .max(MAX_WORD_TYPE_ICON_LENGTH)
            .optional()
            .describe('A short mark shown above a word marked with it, e.g. an emoji or "="'),
        }),
      )
      .min(1)
      .max(DEFAULT_WORD_TYPE_COLORS.length)
      .describe("The types to choose from; a click on a word goes through them in this order"),
    text: z
      .string()
      .min(1)
      .describe(
        'The text, each word to mark followed by its type\'s symbol: "Cats{{n}} run{{v}}." A run of words marked as one: "(the old dog){{n}}". ' +
          "Only marked words can be clicked, and each must get its type, unless everyWord.",
      ),
    everyWord: z
      .boolean()
      .optional()
      .describe(
        "Every word can be clicked, and a word without a type is right left unmarked: the student finds the marked words instead of seeing which can be clicked (default false)",
      ),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  // Written addition and subtraction (SLJ-231): numbers stacked by place
  // value; the student writes the answer digit by digit, noting carries.
  z.object({
    type: z.literal("written_calculation"),
    image,
    prompt: z.string().min(1).describe('The instruction, e.g. "Izračunaj pažljivo!"'),
    operation: z.enum(["add", "subtract"]).describe("Add the numbers, or take the second from the first (never below zero)"),
    numbers: z
      .array(
        z.object({
          min: z.number().int().min(0).max(MAX_COLUMN_OPERAND),
          max: z.number().int().min(0).max(MAX_COLUMN_OPERAND),
        }),
      )
      .min(MIN_COLUMN_OPERANDS)
      .max(MAX_COLUMN_OPERANDS)
      .describe("Each number's range, top to bottom; every attempt draws new numbers. 2 to 4 to add, exactly 2 to subtract. E.g. 7-digit numbers: { min: 1000000, max: 9999999 }"),
    regrouping: z
      .enum(["any", "required", "none"])
      .optional()
      .describe('"required": at least one carry or borrow; "none": not a single one (default "any")'),
    checkCarries: z.boolean().optional().describe("Also check the small boxes for carried digits (default false: scratch only)"),
    printSpace: z.enum(["sm", "md", "lg", "xl"]).optional().describe('Blank room under the problem on a printed sheet: "sm" none (the answer row is always there), "md" 3 lines, "lg" 5, "xl" 8 (default "sm")'),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
  z.object({
    type: z.literal("region_picker"),
    prompt: z.string().min(1).describe('The instruction, e.g. "Click the countries that border Serbia"'),
    map: z.enum(regionPickerSvgPresets.map((preset) => preset.id) as [string, ...string[]]).describe("One of the app's maps"),
    correct: z
      .array(z.string().min(1))
      .min(1)
      .describe('The shapes to pick: on the maps, country names as in the map ("Hungary", "United-Kingdom", "Czech-Republic")'),
    hint: z.string().optional(),
    points,
    readAloud,
    tags,
  }),
]);

type Question = z.infer<typeof questionSchema>;

// The settings of a test the questions don't carry.
export type TestSettings = Pick<
  SharedTestDefinition,
  | "exerciseCount"
  | "graded"
  | "gradeBands"
  | "includeCourseExercises"
  | "partialCredit"
  | "showMnemonics"
  | "showStartScreen"
  | "showSummary"
  | "allowShowAnswer"
  | "structure"
>;

// `kept`: the test's settings (those of a test being replaced, with what the
// call changes). `courseTags`: the course's, to turn questions' tag labels
// into the ids the test stores.
// `mapFiles`: each map a region_picker question uses, as its file in the
// course (`prepareMaps`).
export function testFromQuestions(
  questions: Question[],
  locale: Locale,
  kept: TestSettings = {},
  courseTags: CourseTagDefinition[] = [],
  mapFiles: Record<string, string> = {},
): SharedTestDefinition {
  const exercises = questions.map((question): SharedTestExerciseDefinition => {
    const exercise = {
      ...withImage(exerciseFromQuestion(question, locale, mapFiles), question, locale),
      tags: tagIds(question.tags ?? [], courseTags),
    };
    return {
      ...exercise,
      ...(question.points === undefined ? {} : { points: question.points }),
      ...(question.readAloud ? { speech: { lang: question.readAloud } } : {}),
    };
  });

  return {
    exercises,
    ...(kept.graded ? { graded: true } : {}),
    ...(kept.graded && kept.gradeBands ? { gradeBands: kept.gradeBands } : {}),
    ...(kept.graded && kept.partialCredit ? { partialCredit: true } : {}),
    ...(kept.includeCourseExercises ? { includeCourseExercises: true } : {}),
    ...(kept.includeCourseExercises && kept.exerciseCount && !kept.structure?.length
      ? { exerciseCount: kept.exerciseCount }
      : {}),
    ...(kept.showMnemonics ? { showMnemonics: true } : {}),
    ...(kept.showStartScreen !== undefined ? { showStartScreen: kept.showStartScreen } : {}),
    ...(kept.structure ? { structure: kept.structure } : {}),
    ...(kept.graded && kept.showSummary === false ? { showSummary: false } : {}),
    ...(!kept.graded && kept.allowShowAnswer === false ? { allowShowAnswer: false } : {}),
    template: "",
  };
}

// Tag labels to the course's tag ids; an unknown label is the agent's mistake.
function tagIds(labels: string[], courseTags: CourseTagDefinition[]): string[] {
  return labels.map((label) => {
    const tag = courseTags.find((candidate) => candidate.label.toLowerCase() === label.trim().toLowerCase());
    if (!tag) {
      const known = courseTags.map((candidate) => `"${candidate.label}"`).join(", ") || "none yet (update_course sets them)";
      throw new Error(`The course has no tag "${label}" (it has ${known})`);
    }
    return tag.id;
  });
}

// The question's image as the exercise's media, its alt text in the
// question's language (next to the prompt, like the editor stores it).
function withImage(
  exercise: SharedTestExerciseDefinition,
  question: Question,
  locale: Locale,
): SharedTestExerciseDefinition {
  if (question.type === "region_picker" || question.type === "find_in_picture" || !question.image) return exercise;
  const file = resolveAssetFilename(question.image.file.trim());
  if (!file) throw new Error(`"${question.prompt}": "${question.image.file}" isn't a filename in the course`);
  const texts = (exercise.locales as Record<string, Record<string, unknown>>)[locale];
  return {
    ...exercise,
    locales: { ...exercise.locales, [locale]: { ...texts, mediaAlt: question.image.alt.trim() } },
    media: { assetFilename: file, kind: "image" },
  } as SharedTestExerciseDefinition;
}

function exerciseFromQuestion(
  question: Question,
  locale: Locale,
  mapFiles: Record<string, string>,
): SharedTestExerciseDefinition {
  const hint = question.hint?.trim() ? { hint: question.hint.trim() } : {};

  if (question.type === "region_picker") {
    const file = mapFiles[question.map];
    if (!file) throw new Error(`"${question.prompt}": the map "${question.map}" isn't in the course`);
    return {
      correctShapeIds: [...new Set(question.correct)],
      kind: "region-picker",
      locales: { [locale]: { ...hint, prompt: question.prompt } },
      svgAssetFilename: file,
      tags: [],
    };
  }

  if (question.type === "listen_choose") {
    const correct = [...new Set(question.correct)].sort((left, right) => left - right);
    if (correct.some((index) => index >= question.options.length)) {
      throw new Error(`"${question.prompt}": a correct option index is past the last option`);
    }
    const images = question.images ?? [];
    if (images.length > 0 && images.length !== question.options.length) {
      throw new Error(`"${question.prompt}": images needs one entry per option (null for none)`);
    }
    if (images.some((file) => file !== null && resolveAssetFilename(file) === null)) {
      throw new Error(`"${question.prompt}": an image isn't a file name in the course`);
    }
    return {
      correctOptionIndexes: correct,
      kind: "listen-choose",
      locales: { [locale]: { ...hint, options: question.options, prompt: question.prompt } },
      ...(images.some((file) => file !== null) ? { optionImages: images } : {}),
      selectionMode: correct.length > 1 ? "multiple" : "single",
      spoken: question.spoken,
      tags: [],
    };
  }

  if (question.type === "match_pairs") {
    if (question.left.length !== question.right.length) {
      throw new Error(`"${question.prompt}": left and right need the same number of items`);
    }
    const images = (list: (string | null)[] | undefined, name: string) => {
      if (!list?.length) return undefined;
      if (list.length !== question.left.length) throw new Error(`"${question.prompt}": ${name} needs one entry per item (null for none)`);
      if (list.some((file) => file !== null && resolveAssetFilename(file) === null)) {
        throw new Error(`"${question.prompt}": an image in ${name} isn't a file name in the course`);
      }
      return list.some((file) => file !== null) ? list : undefined;
    };
    if (question.listen && !question.readAloud) throw new Error(`"${question.prompt}": listen needs readAloud, the language the items are heard in`);
    const leftImages = images(question.leftImages, "leftImages");
    const rightImages = images(question.rightImages, "rightImages");
    return {
      kind: "match-pairs",
      ...(leftImages ? { leftImages } : {}),
      ...(question.listen ? { listenLeft: true } : {}),
      locales: { [locale]: { ...hint, left: question.left, prompt: question.prompt, right: question.right } },
      ...(rightImages ? { rightImages } : {}),
      tags: [],
    };
  }

  if (question.type === "put_in_order") {
    const images = question.images ?? [];
    if (images.length > 0 && images.length !== question.items.length) {
      throw new Error(`"${question.prompt}": images needs one entry per item (null for none)`);
    }
    if (images.some((file) => file !== null && resolveAssetFilename(file) === null)) {
      throw new Error(`"${question.prompt}": an image isn't a file name in the course`);
    }
    if (question.listen && !question.readAloud) throw new Error(`"${question.prompt}": listen needs readAloud, the language the items are heard in`);
    return {
      ...(images.some((file) => file !== null) ? { images } : {}),
      kind: "put-in-order",
      ...(question.listen ? { listen: true } : {}),
      locales: { [locale]: { ...hint, items: question.items, prompt: question.prompt } },
      tags: [],
    };
  }

  if (question.type === "sort_groups") {
    const cards = question.groups.flatMap((group) => group.cards);
    if (cards.length < 2 || cards.length > 16) throw new Error(`"${question.prompt}": give 2 to 16 cards in all`);
    const images = question.groups.flatMap((group) => {
      if (group.images && group.images.length !== group.cards.length) {
        throw new Error(`"${question.prompt}": images in "${group.name}" need one entry per card (null for none)`);
      }
      return group.images ?? group.cards.map(() => null);
    });
    if (images.some((file) => file !== null && resolveAssetFilename(file) === null)) {
      throw new Error(`"${question.prompt}": an image isn't a file name in the course`);
    }
    if (question.listen && !question.readAloud) throw new Error(`"${question.prompt}": listen needs readAloud, the language the cards are heard in`);
    return {
      cardGroups: question.groups.flatMap((group, groupIndex) => group.cards.map(() => groupIndex)),
      ...(images.some((file) => file !== null) ? { cardImages: images } : {}),
      kind: "sort-groups",
      ...(question.listen ? { listen: true } : {}),
      locales: { [locale]: { ...hint, cards, groups: question.groups.map((group) => group.name), prompt: question.prompt } },
      ...(question.noRightAnswer ? { noRightAnswer: true } : {}),
      tags: [],
    };
  }

  if (question.type === "find_in_picture") {
    const file = resolveAssetFilename(question.picture.trim());
    if (!file) throw new Error(`"${question.prompt}": "${question.picture}" isn't a filename in the course`);
    const areas = question.areas.map((area, index) => ({
      correct: area.correct ?? true,
      height: Math.min(area.height, 1 - area.y),
      id: `area-${index + 1}`,
      shape: area.shape ?? ("rect" as const),
      width: Math.min(area.width, 1 - area.x),
      x: area.x,
      y: area.y,
    }));
    if (!areas.some((area) => area.correct)) throw new Error(`"${question.prompt}": mark at least one area correct`);
    const labels = question.areas.map((area) => area.label?.trim() ?? "");
    return {
      areas,
      imageAssetFilename: file,
      kind: "find-in-picture",
      locales: {
        [locale]: {
          ...hint,
          ...(labels.some(Boolean) ? { areaLabels: labels } : {}),
          imageAlt: question.pictureAlt,
          prompt: question.prompt,
        },
      },
      tags: [],
    };
  }

  if (question.type === "multiple_choice") {
    const correct = [...new Set(question.correct)].sort((left, right) => left - right);
    if (correct.some((index) => index >= question.options.length)) {
      throw new Error(`"${question.prompt}": a correct option index is past the last option`);
    }
    return {
      correctOptionIndexes: correct,
      kind: "multiple-choice",
      locales: { [locale]: { ...hint, options: question.options, prompt: question.prompt } },
      selectionMode: correct.length > 1 ? "multiple" : "single",
      tags: [],
    };
  }

  if (question.type === "punctuation") {
    const marks = normalizeMarks(question.marks);
    if (!parsePunctuationText(question.text, marks).gaps.some(Boolean)) {
      throw new Error(`"${question.prompt}": the text has none of the marks to place (${marks.join(" ")})`);
    }
    return {
      kind: "punctuation",
      locales: { [locale]: { ...hint, prompt: question.prompt, text: question.text } },
      ...(question.marks ? { marks } : {}),
      tags: [],
    };
  }

  if (question.type === "written_calculation") {
    const operands = question.numbers.map(({ max, min }) => ({ max, min }));
    if (operands.some((range) => range.min > range.max)) throw new Error(`"${question.prompt}": a number's min is above its max`);
    if (question.operation === "subtract" && operands.length !== 2) throw new Error(`"${question.prompt}": subtraction takes exactly 2 numbers`);
    const regrouping = question.regrouping ?? "any";
    if (!canSatisfyColumnRules({ operands, operation: question.operation, regrouping })) {
      throw new Error(`"${question.prompt}": no numbers in these ranges follow the rules (carrying, or an answer below zero)`);
    }
    return {
      ...(question.checkCarries ? { gradeCarries: true } : {}),
      kind: "column-arithmetic",
      locales: { [locale]: { ...hint, prompt: question.prompt } },
      operands,
      operation: question.operation,
      ...(regrouping !== "any" ? { regrouping } : {}),
      space: question.printSpace ?? "sm",
      tags: [],
    };
  }

  if (question.type === "rewrite") {
    const source = question.source?.trim();
    return {
      ...(question.acceptWithoutDiacritics ? { acceptWithoutDiacritics: true } : {}),
      kind: "rewrite",
      locales: { [locale]: { ...hint, prompt: question.prompt, solutions: question.solutions, ...(source ? { source } : {}) } },
      ...(question.matchCase ? { matchCase: true } : {}),
      ...(question.matchQuotes ? { matchQuotes: true } : {}),
      tags: [],
    };
  }

  if (question.type === "word_types") {
    const symbols = question.wordTypes.map((wordType) => wordType.symbol);
    if (new Set(symbols).size !== symbols.length) throw new Error(`"${question.prompt}": two word types have the same symbol`);
    const wordTypes = question.wordTypes.map((wordType, index) => {
      const color = wordType.color?.trim() || DEFAULT_WORD_TYPE_COLORS[index % DEFAULT_WORD_TYPE_COLORS.length];
      if (!isValidWordTypeColor(color)) throw new Error(`"${question.prompt}": "${color}" isn't a hex color`);
      return {
        color,
        icon: wordType.icon?.trim() ?? "",
        id: `type_${index + 1}`,
        names: { [locale]: wordType.name },
        symbol: wordType.symbol,
      };
    });
    const used = extractWordTypeSymbols(question.text);
    if (used.length === 0) throw new Error(`"${question.prompt}": the text marks no word (word{{symbol}})`);
    const unknown = used.filter((symbol) => !symbols.includes(symbol));
    if (unknown.length > 0) throw new Error(`"${question.prompt}": no word type has the symbol ${unknown.join(", ")}`);
    return {
      ...(question.everyWord ? { everyWord: true } : {}),
      kind: "word-types",
      locales: { [locale]: { ...hint, prompt: question.prompt, text: question.text } },
      tags: [],
      wordTypes,
    };
  }

  if (question.type === "fill_in") {
    const named = extractMissingWordVariableNames(question.text);
    if (named.length === 0) throw new Error(`"${question.prompt}": the text has no {{blank}} to fill in`);
    const missing = named.filter((name) => !(name in question.blanks));
    if (missing.length > 0) throw new Error(`"${question.prompt}": no answers for the blank ${missing.join(", ")}`);
    const unused = Object.keys(question.blanks).filter((name) => !named.includes(name));
    if (unused.length > 0) throw new Error(`"${question.prompt}": the text has no blank ${unused.join(", ")}`);
    return {
      kind: "missing-word",
      locales: {
        [locale]: {
          ...hint,
          prompt: question.prompt,
          text: question.text,
          variables: named.map((name) => ({
            answers: question.blanks[name].answers,
            matchCase: question.blanks[name].matchCase ?? false,
            name,
          })),
        },
      },
      tags: [],
    };
  }

  const variables = Object.fromEntries(
    Object.entries(question.variables ?? {}).map(([name, range]) => {
      if (range.min > range.max) throw new Error(`"${question.prompt}": variable ${name} has min above max`);
      return [name, { max: range.max, min: range.min, type: "integer" as const }];
    }),
  );
  // One answer, or several each in its own labelled box (SLJ-139).
  if (question.answers && question.answer) {
    throw new Error(`"${question.prompt}": give either answer or answers, not both`);
  }
  const solutions = question.answers
    ? question.answers.map((entry) => ({ formula: entry.answer, precision: entry.decimals ?? question.decimals ?? 0 }))
    : question.answer
      ? [{ formula: question.answer, precision: question.decimals ?? 0 }]
      : [];
  if (solutions.length === 0) throw new Error(`"${question.prompt}": a number question needs answer or answers`);
  const labels = question.answers?.map((entry) => entry.label);

  return {
    kind: "numeric",
    locales: { [locale]: { ...hint, prompt: question.prompt, ...(labels ? { solutionLabels: labels } : {}) } },
    ...(solutions.length > 1 ? { moreSolutions: solutions.slice(1) } : {}),
    solution: solutions[0],
    tags: [],
    variables,
  };
}

// A saved test as questions, for the kinds the tools can write; other kinds
// (made in the app) are named so the agent knows they're there.
// The picture above a question, so an agent that rewrites the test keeps it
// (a video isn't something `image` can write back). Not every kind has media.
function questionImage(exercise: CourseExercise): { image: { alt: string; file: string } } | Record<string, never> {
  const media = (exercise as { media?: CourseExerciseMedia }).media;
  if (media?.kind !== "image") return {};
  return {
    image: {
      alt: media.alt?.trim() || "Decorative image",
      file: decodeURIComponent(media.url.split("/").pop() ?? ""),
    },
  };
}

export function questionsFromTest(test: CourseTest | null, courseTags: CourseTagDefinition[] = []): unknown[] {
  return (test?.exercises ?? []).map((exercise: CourseExercise) => ({
    ...questionFromExercise(exercise),
    ...questionImage(exercise),
    ...(exercise.points !== undefined ? { points: exercise.points } : {}),
    ...(exercise.speech ? { readAloud: exercise.speech.lang } : {}),
    ...(exercise.tags.length > 0 ? { tags: tagLabels(exercise.tags, courseTags) } : {}),
  }));
}

function tagLabels(ids: string[], courseTags: CourseTagDefinition[]): string[] {
  return ids.map((id) => courseTags.find((tag) => tag.id === id)?.label ?? id);
}

// A test's settings as an agent reads them: rules by tag label.
export function testSettingsFromTest(test: CourseTest | null, courseTags: CourseTagDefinition[] = []) {
  if (!test) return {};
  return {
    ...(test.graded ? { graded: true } : {}),
    ...(test.partialCredit ? { partialCredit: true } : {}),
    ...(test.structure?.length
      ? { randomize: test.structure.map((rule) => ({ count: rule.count, tag: tagLabels([rule.tag], courseTags)[0] })) }
      : {}),
    ...(test.includeCourseExercises ? { includeCourseExercises: true } : {}),
    ...(test.exerciseCount ? { exerciseCount: test.exerciseCount } : {}),
    ...(test.showStartScreen !== undefined ? { showStartScreen: test.showStartScreen } : {}),
    ...(test.showSummary === false ? { showSummary: false } : {}),
    ...(test.allowShowAnswer === false ? { allowShowAnswer: false } : {}),
  };
}

function questionFromExercise(exercise: CourseExercise): Record<string, unknown> {
  if (exercise.kind === "region-picker") {
    const map = regionPickerSvgPresets.find((preset) => exercise.svgAssetUrl.includes(`preset-${preset.id}-`))?.id;
    if (map) {
      return {
        correct: exercise.correctShapeIds,
        map,
        prompt: exercise.prompt,
        type: "region_picker",
        ...(exercise.hint ? { hint: exercise.hint } : {}),
      };
    }
  }
  if (exercise.kind === "listen-choose") {
    const images = exercise.optionImageUrls.map((url) => (url ? decodeURIComponent(url.split("/").pop() ?? "") : null));
    return {
      correct: exercise.correctOptionIndexes,
      options: exercise.options,
      prompt: exercise.prompt,
      spoken: exercise.spoken,
      type: "listen_choose",
      ...(images.some((file) => file !== null) ? { images } : {}),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "match-pairs") {
    const files = (urls: (string | null)[]) => urls.map((url) => (url ? decodeURIComponent(url.split("/").pop() ?? "") : null));
    const leftImages = files(exercise.leftImageUrls);
    const rightImages = files(exercise.rightImageUrls);
    return {
      left: exercise.left,
      prompt: exercise.prompt,
      right: exercise.right,
      type: "match_pairs",
      ...(leftImages.some((file) => file !== null) ? { leftImages } : {}),
      ...(rightImages.some((file) => file !== null) ? { rightImages } : {}),
      ...(exercise.listenLeft ? { listen: true } : {}),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "put-in-order") {
    const images = exercise.imageUrls.map((url) => (url ? decodeURIComponent(url.split("/").pop() ?? "") : null));
    return {
      items: exercise.items,
      prompt: exercise.prompt,
      type: "put_in_order",
      ...(images.some((file) => file !== null) ? { images } : {}),
      ...(exercise.listen ? { listen: true } : {}),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "sort-groups") {
    const files = exercise.cardImageUrls.map((url) => (url ? decodeURIComponent(url.split("/").pop() ?? "") : null));
    const hasImages = files.some((file) => file !== null);
    return {
      groups: exercise.groups.map((name, group) => {
        const cards = exercise.cards.map((_card, index) => index).filter((index) => exercise.cardGroups[index] === group);
        return {
          cards: cards.map((index) => exercise.cards[index]),
          name,
          ...(hasImages ? { images: cards.map((index) => files[index]) } : {}),
        };
      }),
      prompt: exercise.prompt,
      type: "sort_groups",
      ...(exercise.listen ? { listen: true } : {}),
      ...(exercise.noRightAnswer ? { noRightAnswer: true } : {}),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "find-in-picture") {
    return {
      areas: exercise.areas.map((area, index) => ({
        ...(exercise.areaLabels[index] ? { label: exercise.areaLabels[index] } : {}),
        correct: area.correct,
        height: area.height,
        shape: area.shape,
        width: area.width,
        x: area.x,
        y: area.y,
      })),
      picture: decodeURIComponent(exercise.imageUrl.split("/").pop() ?? ""),
      pictureAlt: exercise.imageAlt,
      prompt: exercise.prompt,
      type: "find_in_picture",
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "multiple-choice") {
    return {
      correct: exercise.correctOptionIndexes,
      options: exercise.options,
      prompt: exercise.prompt,
      type: "multiple_choice",
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "numeric") {
    const answers = exercise.moreSolutions?.length
      ? [{ formula: exercise.formula, precision: exercise.precision }, ...exercise.moreSolutions].map((solution, index) => ({
          answer: solution.formula,
          decimals: solution.precision,
          label: exercise.solutionLabels?.[index] ?? "",
        }))
      : null;
    return {
      ...(answers ? { answers } : { answer: exercise.formula, decimals: exercise.precision }),
      prompt: exercise.prompt,
      type: "number",
      ...(Object.keys(exercise.variables).length > 0
        ? {
            variables: Object.fromEntries(
              Object.entries(exercise.variables).map(([name, variable]) => [name, { max: variable.max, min: variable.min }]),
            ),
          }
        : {}),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "punctuation") {
    return {
      marks: exercise.marks,
      prompt: exercise.prompt,
      text: joinPunctuationSentence(exercise.words, exercise.gaps),
      type: "punctuation",
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "column-arithmetic") {
    return {
      numbers: exercise.operands,
      operation: exercise.operation,
      prompt: exercise.prompt,
      type: "written_calculation",
      ...(exercise.regrouping !== "any" ? { regrouping: exercise.regrouping } : {}),
      ...(exercise.gradeCarries ? { checkCarries: true } : {}),
      ...(typeof exercise.solutionSpace === "string" ? { printSpace: exercise.solutionSpace } : {}),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "rewrite") {
    return {
      prompt: exercise.prompt,
      solutions: exercise.solutions,
      type: "rewrite",
      ...(exercise.source ? { source: exercise.source } : {}),
      ...(exercise.matchCase ? { matchCase: true } : {}),
      ...(exercise.matchQuotes ? { matchQuotes: true } : {}),
      ...(exercise.acceptWithoutDiacritics ? { acceptWithoutDiacritics: true } : {}),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "word-types") {
    const symbolOf = new Map(exercise.wordTypes.map((wordType) => [wordType.id, wordType.symbol]));
    return {
      prompt: exercise.prompt,
      text: exercise.tokens
        .map((token) => {
          if (token.kind === "text" || !token.wordTypeId) return token.value;
          const word = /\s/.test(token.value) ? `(${token.value})` : token.value;
          return `${word}{{${symbolOf.get(token.wordTypeId) ?? ""}}}`;
        })
        .join(""),
      type: "word_types",
      ...(exercise.tokens.some((token) => token.kind === "word" && !token.wordTypeId) ? { everyWord: true } : {}),
      wordTypes: exercise.wordTypes.map((wordType) => ({
        color: wordType.color,
        ...(wordType.icon ? { icon: wordType.icon } : {}),
        name: wordType.name,
        symbol: wordType.symbol,
      })),
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  if (exercise.kind === "missing-word") {
    return {
      blanks: Object.fromEntries(
        exercise.variables.map((variable) => [variable.name, { answers: variable.answers, matchCase: variable.matchCase }]),
      ),
      prompt: exercise.prompt,
      text: missingWordTextFromSegments(exercise.segments),
      type: "fill_in",
      ...(exercise.hint ? { hint: exercise.hint } : {}),
    };
  }
  return { prompt: "prompt" in exercise ? exercise.prompt : "", type: exercise.kind, editable: false };
}

// ─── The tools ──────────────────────────────────────────────────────────────

const courseId = z.string().describe("The course's id, from list_courses");
const sectionId = z.string().describe("The section's id, from get_course");
const lessonId = z.string().describe("The lesson's id, from get_course");
const language = z
  .string()
  .optional()
  .describe(
    'A language code the course supports ("en", "sr", "sr-Cyrl"); default: the course\'s main language. ' +
      "A Serbian course may make one script from the other (get_course's serbianScript): " +
      "changes are written in the script it names as written, and writing the other is refused.",
  );
const questions = z.array(questionSchema).min(1);
const graded = z
  .boolean()
  .optional()
  .describe(
    "A graded test (no feedback after each answer; the score at the end, from each question's points) instead of a practice test. Omitted when replacing questions: the test stays as it was.",
  );

const settings = z
  .object({
    graded: z.boolean().optional().describe("A graded test (see `graded`)"),
    partialCredit: z
      .boolean()
      .optional()
      .describe("Graded only: a question with several parts (blanks, several answers) earns its share of points for the parts right"),
    randomize: z
      .array(z.object({ count: z.number().int().min(1), tag: z.string().min(1).describe("A course tag's label") }))
      .nullable()
      .optional()
      .describe("Each attempt picks this many questions with each tag, at random; null turns randomization off"),
    includeCourseExercises: z
      .boolean()
      .optional()
      .describe("A final test: also uses the questions of the course's other tests"),
    exerciseCount: z
      .number()
      .int()
      .min(1)
      .nullable()
      .optional()
      .describe("With includeCourseExercises and no randomize: how many to pick, in turn from each test; null for all"),
    showStartScreen: z
      .boolean()
      .optional()
      .describe("A start screen before the first question (default: on for a section test, off for a lesson's)"),
    showSummary: z
      .boolean()
      .optional()
      .describe("Graded only: after the test, a summary of the student's answers and the correct ones (default on)"),
    allowShowAnswer: z
      .boolean()
      .optional()
      .describe("Practice only: after a wrong answer, the student can show the correct one and move on (default on)"),
  })
  .optional()
  .describe("The test's settings; each one omitted stays as it was");

type SettingsInput = NonNullable<z.infer<typeof settings>>;

// A test's settings: those it had (`previous`), with what the call changes
// (`graded`, `settings`). Randomization rules come by tag label.
// A test's questions written in one language keep the others' text (a
// course in several languages writes each in turn): a question keeps another
// language's wording when it's the same kind of question, at the same place,
// with lists (options, blanks' answers, pairs) of the same lengths. Otherwise
// that language has no text for it until it's written again.
export function keepOtherLanguages(
  test: SharedTestDefinition,
  previous: SharedTestDefinition | null,
  locale: Locale,
): SharedTestDefinition {
  if (!previous) return test;
  const exercises = test.exercises.map((exercise, index) => {
    const before = previous.exercises[index];
    if (!before || before.kind !== exercise.kind) return exercise;
    const written = (exercise.locales as Record<string, Record<string, unknown>>)[locale] ?? {};
    const kept: Record<string, unknown> = {};
    for (const [other, text] of Object.entries((before.locales ?? {}) as Record<string, Record<string, unknown>>)) {
      if (other === locale || !text) continue;
      const sameShape = Object.entries(written).every(
        ([key, value]) => !Array.isArray(value) || (Array.isArray(text[key]) && (text[key] as unknown[]).length === value.length),
      );
      if (sameShape) kept[other] = text;
    }
    // A word type's name is beside its color, not in `locales`.
    if (exercise.kind === "word-types" && before.kind === "word-types" && before.wordTypes.length === exercise.wordTypes.length) {
      const wordTypes = exercise.wordTypes.map((wordType, typeIndex) => {
        const names = Object.fromEntries(
          Object.entries(before.wordTypes[typeIndex].names).filter(([other]) => other !== locale && other in kept),
        );
        return { ...wordType, names: { ...names, ...wordType.names } };
      });
      return { ...exercise, locales: { ...kept, ...exercise.locales }, wordTypes } as typeof exercise;
    }
    return { ...exercise, locales: { ...kept, ...exercise.locales } } as typeof exercise;
  });
  return { ...test, exercises };
}

function resolveTestSettings(
  previous: SharedTestDefinition | null,
  graded: boolean | undefined,
  input: SettingsInput | undefined,
  courseTags: CourseTagDefinition[],
): TestSettings {
  const exerciseCount =
    input?.exerciseCount === undefined ? previous?.exerciseCount : (input.exerciseCount ?? undefined);
  if (exerciseCount !== undefined && !isExerciseCount(exerciseCount)) {
    throw new Error("exerciseCount must be a whole number from 1 to 500");
  }
  const structure =
    input?.randomize === undefined
      ? previous?.structure
      : input.randomize === null
        ? undefined
        : input.randomize.map((rule) => ({ count: rule.count, tag: tagIds([rule.tag], courseTags)[0] }));

  return {
    exerciseCount,
    graded: input?.graded ?? graded ?? previous?.graded,
    gradeBands: previous?.gradeBands,
    includeCourseExercises: input?.includeCourseExercises ?? previous?.includeCourseExercises,
    partialCredit: input?.partialCredit ?? previous?.partialCredit,
    showMnemonics: previous?.showMnemonics,
    showStartScreen: input?.showStartScreen ?? previous?.showStartScreen,
    showSummary: input?.showSummary ?? previous?.showSummary,
    allowShowAnswer: input?.allowShowAnswer ?? previous?.allowShowAnswer,
    structure,
  };
}

// The course's tags from labels: an existing label keeps its tag (its id, and
// its colour unless one is given); a new one gets a new id.
function courseTagsFrom(
  input: { color?: string; label: string }[],
  existing: CourseTagDefinition[],
): CourseTagDefinition[] {
  const next: CourseTagDefinition[] = [];
  for (const [index, entry] of input.entries()) {
    const label = entry.label.trim();
    const known = existing.find((tag) => tag.label.toLowerCase() === label.toLowerCase());
    const color = (entry.color ?? known?.color ?? courseTagColorOptions[index % courseTagColorOptions.length]) as CourseTagDefinition["color"];
    next.push(known ? { ...known, color, label } : createCourseTagDefinition(label, color, [...existing, ...next]));
  }
  return next;
}

// The maps region_picker questions use, put in the course (once each) and
// their answers checked against the map's shapes.
async function prepareMaps(courseId: string, questions: Question[]): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const question of questions) {
    if (question.type !== "region_picker") continue;
    const shapes = new Set(await readSvgPresetShapeIds(question.map));
    const unknown = question.correct.filter((id) => !shapes.has(id));
    if (unknown.length > 0) {
      throw new Error(`"${question.prompt}": the ${question.map} map has no "${unknown[0]}"`);
    }
    files[question.map] ??= (await applyCourseSvgPreset({ courseId, presetId: question.map })).path;
  }
  return files;
}

function result(value: unknown) {
  return { content: [{ text: JSON.stringify(value, null, 2), type: "text" as const }] };
}

function requireCourseId(id: string): string {
  if (!isValidCourseId(id)) throw new Error(`Invalid course id "${id}"`);
  return id;
}

async function ownCourse(id: string, locale?: Locale) {
  const details = await getCourseDetails(await ensureLocalCoursesRoot(), requireCourseId(id), locale);
  if (!details) throw new Error(`No course "${id}"`);
  if (details.distribution !== "local") throw new Error("Only your own courses can be changed; this one is imported");
  return details;
}

async function courseLanguage(id: string, requested: string | undefined): Promise<Locale> {
  const details = await ownCourse(id);
  if (requested === undefined) return details.defaultLocale;
  if (!isLocale(requested) || !details.supportedLocales.includes(requested)) {
    throw new Error(`The course doesn't have the language "${requested}" (it has ${details.supportedLocales.join(", ")})`);
  }
  return requested;
}

// A language a write may change (SLJ-255). A Serbian course can make one
// script from the other (`serbianScript`): whatever is written in the made
// one is replaced from the other on the next save, so writing it is refused
// with what to do instead, rather than answered "ok".
async function writableLanguage(id: string, requested: string | undefined): Promise<Locale> {
  const locale = await courseLanguage(id, requested);
  const { serbianScript } = await ownCourse(id);
  if (serbianScript && (locale === "sr" || locale === "sr-Cyrl") && locale !== serbianScript.source) {
    throw new Error(generatedScriptMessage(locale, serbianScript.source));
  }
  return locale;
}

// Adds languages to a course, and for Serbian may have the app make one
// script from the other (`serbianScript`, SLJ-17), as the course's settings
// do. Never removes a language, and never replaces text written by hand: a
// course that already makes one script, or has the would-be-made one
// written, is refused.
async function addCourseLanguages(id: string, requested: string[], script: "sr" | "sr-Cyrl" | undefined): Promise<void> {
  for (const candidate of requested) {
    if (!isLocale(candidate)) throw new Error(`Unknown language "${candidate}" (use "en", "sr" or "sr-Cyrl")`);
  }
  const details = await ownCourse(id);
  const added = (requested as Locale[]).filter((candidate) => !details.supportedLocales.includes(candidate));
  if (script !== undefined) {
    const made = script === "sr" ? "sr-Cyrl" : "sr";
    if (details.serbianScript) {
      if (details.serbianScript.source === script) {
        script = undefined;
      } else {
        throw new Error(
          `This course already makes its ${SCRIPT_NAMES[details.serbianScript.source === "sr" ? "sr-Cyrl" : "sr"]} from its ${SCRIPT_NAMES[details.serbianScript.source]}; ` +
            "the teacher changes which script is written in the course's settings.",
        );
      }
    } else if (details.supportedLocales.includes(made)) {
      throw new Error(
        `This course already has its ${SCRIPT_NAMES[made]} ("${made}") written by hand; making it from the ${SCRIPT_NAMES[script]} ` +
          "would replace that text. The teacher can choose this in the course's settings.",
      );
    }
  }
  if (added.length === 0 && script === undefined) return;
  await updateLocalCourseDraftMetadata({
    contentRating: details.contentRating,
    courseId: details.id,
    defaultLocale: details.defaultLocale,
    descriptiveTags: details.descriptiveTags,
    locales: details.locales,
    ...(script ? { serbianScript: { source: script } } : {}),
    supportedLocales: [...details.supportedLocales, ...added],
  });
}

const SCRIPT_NAMES = { sr: "Latin", "sr-Cyrl": "Cyrillic" } as const;

function generatedScriptMessage(locale: "sr" | "sr-Cyrl", source: "sr" | "sr-Cyrl"): string {
  return (
    `This course makes its ${SCRIPT_NAMES[locale]} ("${locale}") from its ${SCRIPT_NAMES[source]} ("${source}"), ` +
    `so a change written in "${locale}" would be replaced. Write it in "${source}" instead: ` +
    `the ${SCRIPT_NAMES[locale]} is made from it. A word that must stay as written (a name, a code) ` +
    `goes in the course's "Words to keep as written" list, which the teacher edits in the course's settings.`
  );
}

async function ownProgram(id: string) {
  if (!isValidCourseId(id)) throw new Error(`Invalid program id "${id}"`);
  const program = await readProgram(id);
  if (program.kind === "channel") throw new Error("A channel is changed in the app (My channel)");
  return program;
}

export function registerMcpTools(server: McpServer, deps: McpToolDeps): void {
  // A write: then the open window refreshes.
  const write =
    <Args,>(run: (args: Args) => Promise<unknown>) =>
    async (args: Args) => {
      const value = await run(args);
      deps.changed();
      return result(value ?? { ok: true });
    };
  const read =
    <Args,>(run: (args: Args) => Promise<unknown>) =>
    async (args: Args) =>
      result(await run(args));

  // Getting started ──────────────────────────────────────────────────────────

  server.registerTool(
    "get_started",
    {
      annotations: { readOnlyHint: true },
      description:
        "Call first: a welcome to pass on to the teacher (the ways you can help with their courses, with them deciding how much you do, as Markdown in their language) and the courses they already have.",
    },
    read(async () => {
      const locale = deps.locale();
      const courses = await listCourses(await ensureLocalCoursesRoot(), locale);
      return {
        language: locale,
        welcome: agentWelcomeText(locale),
        yourCourses: courses
          .filter((course) => course.distribution === "local")
          .map((course) => ({ id: course.id, title: course.title })),
      };
    }),
  );

  // Courses ──────────────────────────────────────────────────────────────────

  server.registerTool(
    "list_courses",
    {
      annotations: { readOnlyHint: true },
      description: "Lists your own courses (the ones you can change), with their ids, titles, languages and versions.",
    },
    read(async () =>
      (await listCourses(await ensureLocalCoursesRoot()))
        .filter((course) => course.distribution === "local")
        .map((course) => ({
          defaultLanguage: course.defaultLocale,
          description: course.description,
          id: course.id,
          languages: course.supportedLocales,
          newestVersion: course.versionBadge.kind === "version" ? course.versionBadge.version : null,
          publishedVersion: course.publishedVersion,
          title: course.title,
          unsavedDraftChanges: course.versionBadge.kind === "draft",
        })),
    ),
  );

  server.registerTool(
    "get_course",
    {
      annotations: { readOnlyHint: true },
      description:
        "A course's structure in order: its sections (with their summaries and whether they have an intro), each section's lessons (and whether a lesson has a test) and the section's own tests. Use read_lesson for a lesson's text.",
      inputSchema: { courseId, language },
    },
    read(async ({ courseId: id, language: requested }: { courseId: string; language?: string }) => {
      const locale = await courseLanguage(id, requested);
      const details = await ownCourse(id, locale);
      return {
        description: details.description,
        id: details.id,
        languages: details.supportedLocales,
        // SLJ-255: which Serbian script the teacher writes; the other is made
        // from it, and writing that one is refused.
        ...(details.serbianScript
          ? {
              serbianScript: {
                generated: details.serbianScript.source === "sr" ? "sr-Cyrl" : "sr",
                keepAsWritten: details.serbianScript.keepAsIs ?? [],
                written: details.serbianScript.source,
              },
            }
          : {}),
        // SLJ-258: how lessons look (set_lesson_style); absent: the app's look.
        ...(details.style ? { style: details.style } : {}),
        tags: details.descriptiveTags.map((tag) => ({ color: tag.color, label: tag.label })),
        sections: details.sections.map((section) => ({
          hasIntro: section.intro !== null,
          id: section.id,
          lessons: section.lessons.map((lesson) => ({ hasTest: lesson.test !== null, id: lesson.id, title: lesson.title })),
          summary: section.description ?? "",
          tests: section.tests.map((test) => ({ id: test.id, questionCount: test.test?.exercises.length ?? 0, title: test.title })),
          title: section.title,
        })),
        title: details.title,
      };
    }),
  );

  server.registerTool(
    "read_lesson",
    {
      annotations: { readOnlyHint: true },
      description:
        "A lesson's title and text (Markdown), and its test's questions if it has one. A lesson with images or exercises comes with its [znamo-block] markers: keep them when writing it back.",
      inputSchema: { courseId, language, lessonId, sectionId },
    },
    read(async (args: { courseId: string; language?: string; lessonId: string; sectionId: string }) => {
      const locale = await courseLanguage(args.courseId, args.language);
      const details = await ownCourse(args.courseId, locale);
      const lesson = details.sections
        .find((section) => section.id === args.sectionId)
        ?.lessons.find((candidate) => candidate.id === args.lessonId);
      if (!lesson) throw new Error(`No lesson "${args.lessonId}" in section "${args.sectionId}"`);
      return {
        content: lessonBodyToMarkdown(lesson.body),
        questions: questionsFromTest(lesson.test, details.descriptiveTags),
        settings: testSettingsFromTest(lesson.test, details.descriptiveTags),
        title: lesson.title,
      };
    }),
  );

  server.registerTool(
    "read_section_test",
    {
      annotations: { readOnlyHint: true },
      description: "A section test's title, description, settings and questions.",
      inputSchema: { courseId, language, sectionId, testId: z.string().describe("The test's id, from get_course") },
    },
    read(async (args: { courseId: string; language?: string; sectionId: string; testId: string }) => {
      const locale = await courseLanguage(args.courseId, args.language);
      const details = await ownCourse(args.courseId, locale);
      const test = details.sections
        .find((section) => section.id === args.sectionId)
        ?.tests.find((candidate) => candidate.id === args.testId);
      if (!test) throw new Error(`No test "${args.testId}" in section "${args.sectionId}"`);
      return {
        ...(test.description ? { description: test.description } : {}),
        questions: questionsFromTest(test.test, details.descriptiveTags),
        settings: testSettingsFromTest(test.test, details.descriptiveTags),
        title: test.title,
      };
    }),
  );

  server.registerTool(
    "create_course",
    {
      description: "Creates a new course of your own (a draft, on this computer only). Returns its id.",
      inputSchema: {
        description: z.string().optional(),
        language: z.string().optional().describe('The course\'s language: "en", "sr" or "sr-Cyrl" (default "en")'),
        title: z.string().min(1),
      },
    },
    write(async (args: { description?: string; language?: string; title: string }) => {
      const locale = args.language ?? "en";
      if (!isLocale(locale)) throw new Error(`Unknown language "${locale}"`);
      return createLocalCourseDraft({
        defaultLocale: locale,
        locales: { [locale]: { description: args.description?.trim() ?? "", title: args.title.trim() } },
        supportedLocales: [locale],
      });
    }),
  );

  server.registerTool(
    "update_course",
    {
      description:
        "Changes a course's title or description, in one of its languages, or its tags (which questions carry, for tests' randomization rules). " +
        "It also adds languages to the course (never removes one): a new language's title and description start as the main language's, " +
        "and its lessons are empty until written with write_lesson in that language. Languages are added before the title and " +
        "description are changed, so one call can add a language and name the course in it.",
      inputSchema: {
        addLanguages: z
          .array(z.string())
          .optional()
          .describe('Languages to add to the course: "en", "sr" or "sr-Cyrl". One it already has is left as it is'),
        courseId,
        description: z.string().optional(),
        language,
        serbianScript: z
          .enum(["sr", "sr-Cyrl"])
          .optional()
          .describe(
            'For Serbian: the script the teacher writes in, "sr" (Latin) or "sr-Cyrl" (Cyrillic); the app then makes the other ' +
              "script from it and keeps it in step, and both are on the course. Refused when the course already makes one script " +
              "from the other, or has the other script written by hand (making it would replace that text): the teacher changes " +
              "that in the course's settings.",
          ),
        tags: z
          .array(z.object({ color: z.enum(courseTagColorOptions as [string, ...string[]]).optional(), label: z.string().min(1) }))
          .optional()
          .describe("The course's tags, replacing them; a label it already has keeps its tag (and the questions carrying it)"),
        title: z.string().min(1).optional(),
      },
    },
    write(async (args: {
      addLanguages?: string[];
      courseId: string;
      description?: string;
      language?: string;
      serbianScript?: "sr" | "sr-Cyrl";
      tags?: { color?: string; label: string }[];
      title?: string;
    }) => {
      await addCourseLanguages(args.courseId, args.addLanguages ?? [], args.serbianScript);
      if (args.description === undefined && args.tags === undefined && args.title === undefined) return null;
      const locale = await writableLanguage(args.courseId, args.language);
      const details = await ownCourse(args.courseId);
      const current = details.locales[locale] ?? { description: "", title: "" };
      await updateLocalCourseDraftMetadata({
        contentRating: details.contentRating,
        courseId: details.id,
        defaultLocale: details.defaultLocale,
        descriptiveTags: args.tags ? courseTagsFrom(args.tags, details.descriptiveTags) : details.descriptiveTags,
        locales: {
          ...details.locales,
          [locale]: { ...current, description: args.description ?? current.description, title: args.title ?? current.title },
        },
        supportedLocales: details.supportedLocales,
      });
      return null;
    }),
  );

  server.registerTool(
    "create_section",
    {
      description: "Adds a section at the end of a course. Returns its id.",
      inputSchema: {
        courseId,
        summary: z.string().max(128).optional().describe("One line shown wherever sections are listed"),
        title: z.string().min(1),
      },
    },
    write((args: { courseId: string; summary?: string; title: string }) =>
      createLocalCourseSection({ courseId: requireCourseId(args.courseId), description: args.summary, title: args.title }),
    ),
  );

  server.registerTool(
    "update_section",
    {
      description: "Changes a section's title or summary, in one of the course's languages.",
      inputSchema: { courseId, language, sectionId, summary: z.string().max(128).optional(), title: z.string().min(1).optional() },
    },
    write(async (args: { courseId: string; language?: string; sectionId: string; summary?: string; title?: string }) => {
      const locale = await writableLanguage(args.courseId, args.language);
      const details = await ownCourse(args.courseId, locale);
      const section = details.sections.find((candidate) => candidate.id === args.sectionId);
      if (!section) throw new Error(`No section "${args.sectionId}"`);
      await updateLocalCourseSection({
        courseId: args.courseId,
        locales: {
          [locale]: { description: args.summary ?? section.description ?? "", title: args.title ?? section.title },
        },
        sectionId: args.sectionId,
      });
      return null;
    }),
  );

  server.registerTool(
    "write_section_intro",
    {
      description:
        "Writes a section's intro (Markdown), shown to students before its first lesson. Replaces the intro in that language.",
      inputSchema: { content: z.string().min(1), courseId, language, sectionId },
    },
    write(async (args: { content: string; courseId: string; language?: string; sectionId: string }) => {
      const locale = await writableLanguage(args.courseId, args.language);
      await updateLocalCourseSectionIntro({
        courseId: args.courseId,
        locales: { [locale]: { body: lessonBodyFromMarkdown(args.content) } },
        sectionId: args.sectionId,
      });
      return null;
    }),
  );

  server.registerTool(
    "add_image",
    {
      description:
        "Copies an image file from this computer into a course, for its lessons and section intros. Returns the Markdown block to put in a lesson: lesson text with an image is a list of blocks, each after its [znamo-block] marker (\"[znamo-block]: <> (markdown)\" before text).",
      inputSchema: {
        alt: z.string().min(1).describe("What the image shows, for students who can't see it"),
        caption: z.string().optional().describe("Shown under the image, e.g. its author and licence"),
        courseId,
        filePath: z.string().min(1).describe("Absolute path of a .png, .jpg, .jpeg, .webp, .gif or .svg file"),
      },
    },
    write(async (args: { alt: string; caption?: string; courseId: string; filePath: string }) => {
      await ownCourse(args.courseId);
      if (!path.isAbsolute(args.filePath)) throw new Error("The file path must be absolute");
      const stat = await fs.stat(args.filePath);
      if (!stat.isFile()) throw new Error(`"${args.filePath}" is not a file`);
      if (stat.size > MAX_IMAGE_BYTES) throw new Error("The image is larger than 10 MB");
      const data = await fs.readFile(args.filePath);
      const uploaded = await uploadCourseAssetFromBytes({
        courseId: args.courseId,
        data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
        filename: path.basename(args.filePath),
        kind: "image",
      });
      // The image block's own format (lesson-content-markdown.ts), so quotes
      // and brackets can't break out of it.
      const alt = args.alt.replace(/[[\]]/g, "");
      const caption = args.caption?.trim().replace(/"/g, "'");
      const image = `![${alt}](${uploaded.path}${caption ? ` "${caption}"` : ""})`;
      return { block: `${blockMarker("image")}\n${image}`, filename: uploaded.path };
    }),
  );

  // How a course's lessons look (SLJ-258, course.json `style`): the same
  // setting as Course settings → Lesson style. What's left out stays.
  server.registerTool(
    "set_lesson_style",
    {
      description:
        "Sets how a course's lessons look to students, as Course settings → Lesson style does: a large first letter (each lesson's first paragraph opens with a letter three lines tall, as in books), and the course's own font, a font file copied from this computer into the course so it travels with it. Only add a font the teacher may share with students, such as one under the SIL Open Font License, and for Serbian one with Cyrillic letters. Anything left out stays as it is. Returns the course's style.",
      inputSchema: {
        courseId,
        firstLetter: z.boolean().optional().describe("Turn the large first letter on or off"),
        fontFilePath: z
          .string()
          .min(1)
          .optional()
          .describe("Absolute path of a .woff2, .woff, .otf or .ttf file (at most 4 MB) to use as the course's font, replacing any it has. A variable font (\"…VariableFont…\") keeps bold text bold"),
        fontName: z.string().min(1).max(80).optional().describe("The font's name as the teacher sees it, e.g. \"EB Garamond\" (default: read from the file name)"),
        fontUse: z
          .array(z.enum(COURSE_FONT_USES))
          .optional()
          .describe("Where lessons use the font: headings, text (all of the lesson text), periods (timeline period names) and firstLetter. Default for a new font: headings, periods and firstLetter"),
        removeFont: z.boolean().optional().describe("Remove the course's font (its lessons go back to the app's lettering)"),
      },
    },
    write(async (args: {
      courseId: string;
      firstLetter?: boolean;
      fontFilePath?: string;
      fontName?: string;
      fontUse?: CourseFontUse[];
      removeFont?: boolean;
    }) => {
      const details = await ownCourse(args.courseId);
      if (args.removeFont && (args.fontFilePath || args.fontName || args.fontUse)) {
        throw new Error("Either remove the font or change it, not both");
      }
      const style: CourseStyle = { ...details.style };
      if (args.firstLetter === true) style.firstLetter = "large";
      if (args.firstLetter === false) delete style.firstLetter;
      if (args.removeFont) delete style.font;
      if (args.fontFilePath) {
        if (!path.isAbsolute(args.fontFilePath)) throw new Error("The file path must be absolute");
        const stat = await fs.stat(args.fontFilePath);
        if (!stat.isFile()) throw new Error(`"${args.fontFilePath}" is not a file`);
        const data = await fs.readFile(args.fontFilePath);
        const uploaded = await uploadCourseAssetFromBytes({
          courseId: args.courseId,
          data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
          filename: path.basename(args.fontFilePath),
          kind: "font",
        });
        style.font = {
          file: uploaded.path,
          name: fontNameFromFilename(path.basename(args.fontFilePath)),
          use: style.font?.use ?? ["headings", "periods", "firstLetter"],
        };
      }
      if (args.fontName || args.fontUse) {
        if (!style.font) throw new Error("The course has no font yet: give fontFilePath");
        style.font = {
          ...style.font,
          ...(args.fontName ? { name: args.fontName.trim() } : {}),
          ...(args.fontUse ? { use: COURSE_FONT_USES.filter((use) => args.fontUse!.includes(use)) } : {}),
        };
      }
      await updateLocalCourseDraftMetadata({
        contentRating: details.contentRating,
        courseId: details.id,
        defaultLocale: details.defaultLocale,
        descriptiveTags: details.descriptiveTags,
        locales: details.locales,
        style: style.firstLetter || style.font ? style : null,
        supportedLocales: details.supportedLocales,
      });
      return { style: (await ownCourse(args.courseId)).style };
    }),
  );

  server.registerTool(
    "create_lesson",
    {
      description: "Adds a lesson at the end of a section, optionally with its text (Markdown). Returns its id.",
      inputSchema: { content: z.string().optional(), courseId, sectionId, title: z.string().min(1) },
    },
    write(async (args: { content?: string; courseId: string; sectionId: string; title: string }) => {
      const created = await createLocalCourseLesson({
        courseId: requireCourseId(args.courseId),
        sectionId: args.sectionId,
        title: args.title,
      });
      if (args.content?.trim()) {
        const details = await ownCourse(args.courseId);
        await updateLocalCourseLessonContent({
          courseId: args.courseId,
          lessonId: created.lessonId,
          locales: { [details.defaultLocale]: { body: lessonBodyFromMarkdown(args.content) } },
          sectionId: args.sectionId,
        });
      }
      return created;
    }),
  );

  server.registerTool(
    "write_lesson",
    {
      description:
        `Replaces a lesson's text (Markdown) in one of the course's languages, and optionally renames it. A lesson can have a timeline: a bar at the top that moves through time as the student reads. Each point goes where the text reaches that moment, as a block of its own between Markdown blocks: "[znamo-block]: <> (timeline)" and on the next line JSON with label, year (negative before the common era), and optionally endYear, dateText (e.g. "14. vek"), caption, image (a filename from add_image) and imageAlt, type (what kind of event it is, in the lesson's language, e.g. "Bitka", "Element discovered"; use the same wording for the same kind throughout the course) and icon, one of: ${TIMELINE_ICON_NAMES.join(", ")}. The first ones (emperor … uprising) have a name of their own that shows when type is left out; prince is a ruler below a king (knez, župan, despot). With an image too, the icon is a badge on it saying what kind of event it is (a coronation: the new king's portrait with the coronation icon). The bar itself can be set up by one "[znamo-block]: <> (timeline-bar)" block, best at the top, with JSON on the next line: optionally from and to (the years it shows at least; without them it runs from the first point to the last), font ("serif" for a book lettering of the period names; sans when left out), scale ("steps" when the events are steps in the lesson's order rather than dates, such as an experiment's or a story's: evenly spaced, with no years or periods shown; leave it out for a time scale) and periods, a list of spans drawn as colored bands above the events, each with label, year, endYear and a color: red, amber, green, teal, blue or violet (e.g. {"from":1100,"periods":[{"label":"Carstvo","year":1346,"endYear":1371,"color":"violet"}]}). A picture block (from add_image) is full width; to put it beside the text, add a line {"side":"left"} or {"side":"right"} under its picture line and place the block just before the paragraph that flows around it (after its heading). With any block marker, every text part needs its own "[znamo-block]: <> (markdown)" before it.`,
      inputSchema: { content: z.string(), courseId, language, lessonId, sectionId, title: z.string().min(1).optional() },
    },
    write(async (args: { content: string; courseId: string; language?: string; lessonId: string; sectionId: string; title?: string }) => {
      const locale = await writableLanguage(args.courseId, args.language);
      await updateLocalCourseLessonContent({
        courseId: args.courseId,
        lessonId: args.lessonId,
        locales: { [locale]: { body: lessonBodyFromMarkdown(args.content) } },
        sectionId: args.sectionId,
      });
      if (args.title) {
        await updateLocalCourseLessonMetadata({
          courseId: args.courseId,
          lessonId: args.lessonId,
          locales: { [locale]: { description: "", title: args.title } },
          sectionId: args.sectionId,
        });
      }
      return null;
    }),
  );

  server.registerTool(
    "set_lesson_test",
    {
      description:
        "Sets the test students take after a lesson, replacing any it had. Questions are multiple choice or a number (optionally with variables, so every student gets their own numbers). In a course with several languages, write the questions in each language in turn, in the same order: a question keeps its wording in the other languages when it's the same kind at the same place, with as many options (or blanks, pairs).",
      inputSchema: { courseId, graded, language, lessonId, questions, sectionId, settings },
    },
    write(
      async (args: {
        courseId: string;
        graded?: boolean;
        language?: string;
        lessonId: string;
        questions: Question[];
        sectionId: string;
        settings?: SettingsInput;
      }) => {
        const locale = await writableLanguage(args.courseId, args.language);
        const courseTags = (await ownCourse(args.courseId)).descriptiveTags;
        const previous = await getLocalCourseLessonTestDraft({
          courseId: args.courseId,
          lessonId: args.lessonId,
          sectionId: args.sectionId,
        });
        await updateLocalCourseLessonTest({
          courseId: args.courseId,
          lessonId: args.lessonId,
          sectionId: args.sectionId,
          test: keepOtherLanguages(
            testFromQuestions(
              args.questions,
              locale,
              resolveTestSettings(previous, args.graded, args.settings, courseTags),
              courseTags,
              await prepareMaps(args.courseId, args.questions),
            ),
            previous,
            locale,
          ),
        });
        return null;
      },
    ),
  );

  server.registerTool(
    "create_section_test",
    {
      description: "Adds a test of its own at the end of a section (not tied to a lesson), with its questions. Returns its id.",
      inputSchema: {
        courseId,
        description: z.string().optional().describe("A short instruction students see before and above the test"),
        graded,
        language,
        questions,
        sectionId,
        settings,
        title: z.string().min(1),
      },
    },
    write(
      async (args: {
        courseId: string;
        description?: string;
        graded?: boolean;
        language?: string;
        questions: Question[];
        sectionId: string;
        settings?: SettingsInput;
        title: string;
      }) => {
        const locale = await writableLanguage(args.courseId, args.language);
        const courseTags = (await ownCourse(args.courseId)).descriptiveTags;
        const test = testFromQuestions(
          args.questions,
          locale,
          resolveTestSettings(null, args.graded, args.settings, courseTags),
          courseTags,
          await prepareMaps(args.courseId, args.questions),
        );
        const created = await createLocalCourseSectionTest({ courseId: args.courseId, sectionId: args.sectionId, title: args.title });
        if (args.description?.trim()) {
          await updateLocalCourseSectionTestMetadata({
            courseId: args.courseId,
            locales: { [locale]: { description: args.description.trim(), title: args.title } },
            sectionId: args.sectionId,
            testId: created.testId,
          });
        }
        await updateLocalCourseSectionTest({ courseId: args.courseId, sectionId: args.sectionId, test, testId: created.testId });
        return created;
      },
    ),
  );

  server.registerTool(
    "set_section_test_questions",
    {
      description:
        "Replaces a section test's questions, in one of the course's languages. In a course with several languages, write the questions in each language in turn, in the same order: a question keeps its wording in the other languages when it's the same kind at the same place, with as many options (or blanks, pairs).",
      inputSchema: { courseId, graded, language, questions, sectionId, settings, testId: z.string() },
    },
    write(
      async (args: {
        courseId: string;
        graded?: boolean;
        language?: string;
        questions: Question[];
        sectionId: string;
        settings?: SettingsInput;
        testId: string;
      }) => {
        const locale = await writableLanguage(args.courseId, args.language);
        const courseTags = (await ownCourse(args.courseId)).descriptiveTags;
        const previous = await getLocalCourseSectionTestDraft({
          courseId: args.courseId,
          sectionId: args.sectionId,
          testId: args.testId,
        });
        await updateLocalCourseSectionTest({
          courseId: args.courseId,
          sectionId: args.sectionId,
          test: keepOtherLanguages(
            testFromQuestions(
              args.questions,
              locale,
              resolveTestSettings(previous, args.graded, args.settings, courseTags),
              courseTags,
              await prepareMaps(args.courseId, args.questions),
            ),
            previous,
            locale,
          ),
          testId: args.testId,
        });
        return null;
      },
    ),
  );

  server.registerTool(
    "update_section_test",
    {
      description:
        "Changes a section test's title or description (a short instruction students see), in one of the course's languages.",
      inputSchema: {
        courseId,
        description: z.string().optional(),
        language,
        sectionId,
        testId: z.string(),
        title: z.string().min(1).optional(),
      },
    },
    write(async (args: {
      courseId: string;
      description?: string;
      language?: string;
      sectionId: string;
      testId: string;
      title?: string;
    }) => {
      const locale = await writableLanguage(args.courseId, args.language);
      const details = await ownCourse(args.courseId, locale);
      const test = details.sections
        .find((section) => section.id === args.sectionId)
        ?.tests.find((candidate) => candidate.id === args.testId);
      if (!test) throw new Error(`No test "${args.testId}" in section "${args.sectionId}"`);
      // The app's rename writes every language's title at once: the others
      // are kept as they are.
      await updateLocalCourseSectionTestMetadata({
        courseId: args.courseId,
        locales: {
          ...test.locales,
          [locale]: {
            description: args.description?.trim() ?? test.locales?.[locale]?.description ?? "",
            title: args.title ?? test.locales?.[locale]?.title ?? test.title,
          },
        },
        sectionId: args.sectionId,
        testId: args.testId,
      });
      return null;
    }),
  );

  server.registerTool(
    "commit_version",
    {
      description:
        "Commits the course's draft as a new version (on this computer; publishing it stays with the person, in the app). An update is the usual kind; a new edition is a big change. Returns the version number.",
      inputSchema: {
        courseId,
        fixesMistakes: z.boolean().optional().describe("Students who have the course see it as a recommended update"),
        kind: z.enum(["update", "new_edition"]).optional().describe('Default "update"'),
        notes: z.string().optional().describe("Release notes for students (Markdown)"),
      },
    },
    write((args: { courseId: string; fixesMistakes?: boolean; kind?: "new_edition" | "update"; notes?: string }) =>
      cutLocalCourseVersion({
        courseId: requireCourseId(args.courseId),
        notes: args.notes,
        recommended: args.fixesMistakes,
        releaseType: args.kind === "new_edition" ? "major" : "minor",
      }),
    ),
  );

  // Programs ─────────────────────────────────────────────────────────────────

  server.registerTool(
    "list_programs",
    {
      annotations: { readOnlyHint: true },
      description: "Lists your own programs (ordered sets of courses), with their ids, titles and course counts.",
    },
    read(async () =>
      (await listPrograms("en", () => []))
        .filter((program) => program.distribution === "local" && program.kind === "program")
        .map((program) => ({ courseCount: program.courseCount, description: program.description, id: program.id, title: program.title })),
    ),
  );

  server.registerTool(
    "get_program",
    {
      annotations: { readOnlyHint: true },
      description: "A program's titles, theme and courses in order.",
      inputSchema: { programId: z.string() },
    },
    read(async ({ programId }: { programId: string }) => {
      const program = await ownProgram(programId);
      return {
        courses: program.courses.map((course) => ({
          courseId: course.courseId,
          title: course.snapshot.locales[program.defaultLocale]?.title ?? Object.values(course.snapshot.locales)[0]?.title ?? "",
        })),
        defaultLanguage: program.defaultLocale,
        id: program.id,
        locales: program.locales,
        theme: program.theme,
      };
    }),
  );

  server.registerTool(
    "create_program",
    {
      description: "Creates a program of your own. Returns its id; add courses with update_program.",
      inputSchema: {
        description: z.string().optional(),
        language: z.string().optional().describe('"en", "sr" or "sr-Cyrl" (default "en")'),
        title: z.string().min(1),
      },
    },
    write(async (args: { description?: string; language?: string; title: string }) => {
      const locale = args.language ?? "en";
      if (!isLocale(locale)) throw new Error(`Unknown language "${locale}"`);
      const created = await createProgram({ locale, title: args.title.trim() });
      if (args.description?.trim()) {
        const program = await readProgram(created.programId);
        await updateProgram({ ...program, locales: { [locale]: { description: args.description.trim(), title: args.title.trim() } } });
      }
      return created;
    }),
  );

  const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

  server.registerTool(
    "update_program",
    {
      description:
        "Changes a program: its title and description (in its main language), its courses (your own courses' ids, in order; replaces the list) and its theme colors.",
      inputSchema: {
        courseIds: z.array(z.string()).optional(),
        description: z.string().optional(),
        programId: z.string(),
        theme: z
          .object({ background: hexColor, foreground: hexColor, primary: hexColor })
          .nullable()
          .optional()
          .describe("Colors as #rrggbb; null for the app's own"),
        title: z.string().min(1).optional(),
      },
    },
    write(
      async (args: {
        courseIds?: string[];
        description?: string;
        programId: string;
        theme?: ProgramTheme | null;
        title?: string;
      }) => {
        const program = await ownProgram(args.programId);
        const locale = program.defaultLocale;
        const current = program.locales[locale] ?? { description: "", title: "" };
        const courses = args.courseIds
          ? await Promise.all(
              args.courseIds.map(
                async (id) =>
                  program.courses.find((course) => course.courseId === id) ?? deps.ownCourseEntry((await ownCourse(id)).id),
              ),
            )
          : program.courses;
        await updateProgram({
          ...program,
          courses,
          locales: {
            ...program.locales,
            [locale]: { ...current, description: args.description ?? current.description, title: args.title ?? current.title },
          },
          theme: args.theme === undefined ? program.theme : args.theme,
        });
        return null;
      },
    ),
  );
}
