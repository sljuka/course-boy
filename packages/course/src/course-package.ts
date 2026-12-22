import type { CourseExerciseMedia, SharedExerciseMedia } from "./exercise-media";
import type { ExerciseSpeechField } from "./exercise-speech";
import type { GradeBand } from "./grade-bands";
import type { Locale } from "./locale";
import type { CourseMnemonic } from "./mnemonics";
import type { CourseAssetKind } from "./course-asset-id";
import type { CourseStyle } from "./course-style";
import type { CourseTagDefinition } from "./course-tags";
import type { CoursePublisher } from "./publishers";
import type { SerbianScriptSetting } from "./serbian-script";
import type {
  CourseVersionInfo,
  CourseVersionReleaseType,
} from "./course-versioning";
import type { CourseItemGap } from "./course-gaps";

export type CourseStatus = "draft" | "published";
export type ContentRating = "all-ages" | "mature-themes" | "explicit";
// Whose course this is *on this device* — derived when courses are listed, never
// stored in the package (the same package is "local" on its author's machine
// and "imported" on a student's). See `resolveCourseDistribution` in
// electron/course-registry.ts:
// - "local": you author it (the course has a `draft/`).
// - "bundled": shipped with the app (the seeded tutorial), before it's
//   published (SLJ-115); after, it's "imported" with `isBuiltIn`.
// - "imported": a published course brought in from elsewhere (P2P import) —
//   read-only, always "at" its version, never a draft.
export type CourseDistribution = "local" | "bundled" | "imported";

export type CourseManifest = {
  builtin: boolean;
  contentRating: ContentRating;
  // Whether students can open the course index beside a lesson (SLJ-158).
  // Only `false` is ever written: missing means on, so every course made
  // before it keeps the index.
  courseIndex?: boolean;
  // ISO time the course was created. Missing in some hand-made packages.
  createdAt?: string;
  defaultLocale: Locale;
  descriptiveTags?: CourseTagDefinition[];
  // Graded tests' grade bands (SLJ-135, lib/grade-bands.ts); missing until
  // the teacher changes them: the defaults.
  gradeBands?: GradeBand[];
  id: string;
  locales: Record<Locale, LocalizedCourseMetadata>;
  // Write Serbian in one script, generate the other (SLJ-17). Only on a
  // course supporting both `sr` and `sr-Cyrl`; missing means both are
  // written by hand. See `packages/course/src/serbian-script.ts`.
  serbianScript?: SerbianScriptSetting;
  // The sections' ids in order (see electron/course-order.ts). Missing in
  // older packages, which are ordered by the number in their ids.
  sectionIds?: string[];
  slug: string;
  status: CourseStatus;
  // How lessons look: the course's own font, a large first letter (SLJ-258,
  // course-style.ts). Missing: the app's look.
  style?: CourseStyle;
  supportedLocales: Locale[];
  // ISO time of the last write to this package's course content; bumped on
  // every draft save. Missing in some hand-made packages.
  updatedAt?: string;
  version: string;
  versionInfo?: CourseVersionInfo;
};

/**
 * Whether a personal (distribution: "local") course's current draft has
 * changes beyond its most recently cut version. Computed by comparing the
 * draft's file hashes against the latest `versions/<x.y>/` snapshot's
 * stored hashes — see `computeCourseVersionBadge` in
 * electron/course-registry.ts. A bundled course (no draft/ to diverge) is
 * always `{ kind: "version" }`.
 */
export type CourseVersionBadge =
  | { kind: "draft" }
  | { kind: "version"; version: string };

export type LocalizedCourseMetadata = {
  description: string;
  // Memory aids shown next to terms in this language's lessons (SLJ-37); see
  // `packages/course/src/mnemonics.ts`. Missing means none.
  mnemonics?: CourseMnemonic[];
  title: string;
};

export type LocalizedLessonMetadata = {
  description: string;
  title: string;
};

export type LocalizedSectionMetadata = {
  description?: string;
  title: string;
};

export type CourseExerciseVariable = {
  max: number;
  min: number;
  parity?: "even" | "odd";
  type: "integer";
};

export type CourseExerciseSolutionSpace = number | "sm" | "md" | "lg" | "xl";

export type ExerciseKind =
  | "numeric"
  | "multiple-choice"
  | "word-types"
  | "missing-word"
  | "region-picker"
  | "region-marker"
  | "region-label"
  | "punctuation"
  | "rewrite"
  | "listen-choose"
  | "match-pairs"
  | "put-in-order"
  | "sort-groups"
  | "find-in-picture"
  | "column-arithmetic";

export type NumericCourseExercise = {
  kind: "numeric";
  answerPlaceholder?: string;
  hint?: string;
  id: string;
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: CourseExerciseMedia;
  precision: number;
  prompt: string;
  solutionSpace: CourseExerciseSolutionSpace;
  tags: string[];
  variables: Record<string, CourseExerciseVariable>;
  formula: string;
  // Solutions after the first (`formula`/`precision`), each answered in its
  // own box (SLJ-139), and every solution's label in the reader's language.
  moreSolutions?: NumericSolution[];
  solutionLabels?: string[];
};

export type NumericSolution = {
  formula: string;
  precision: number;
};

export type MultipleChoiceCourseExercise = {
  kind: "multiple-choice";
  hint?: string;
  id: string;
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: CourseExerciseMedia;
  prompt: string;
  tags: string[];
  options: string[];
  correctOptionIndexes: number[];
  selectionMode: "single" | "multiple";
};

// Listen and choose (SLJ-175): the student hears `spoken` (never shown) and
// picks the matching option, a picture or text. Checked like multiple choice.
export type ListenChooseCourseExercise = {
  kind: "listen-choose";
  hint?: string;
  id: string;
  media?: CourseExerciseMedia;
  // The visible instruction ("Poslušaj i izaberi sliku"); may be empty.
  prompt: string;
  // What's said, in the exercise's speech language (`speech.lang`).
  spoken: string;
  tags: string[];
  // Each option's text: shown when it has no picture, else its alt text.
  options: string[];
  // Each option's picture as a `matko-asset://` URL, or null for a text option.
  optionImageUrls: (string | null)[];
  correctOptionIndexes: number[];
  selectionMode: "single" | "multiple";
};

// Match the pairs (SLJ-176): items on the left, each paired with one on the
// right; `left[i]` goes with `right[i]` (shuffled for the student). An item is
// text or a picture; with `listenLeft`, the left items are heard, not shown.
export type MatchPairsCourseExercise = {
  kind: "match-pairs";
  hint?: string;
  id: string;
  media?: CourseExerciseMedia;
  prompt: string;
  tags: string[];
  left: string[];
  right: string[];
  leftImageUrls: (string | null)[];
  rightImageUrls: (string | null)[];
  listenLeft: boolean;
};

// Put in order (SLJ-177): `items` in the right order, shown shuffled; the
// student numbers them by tapping in turn. An item is text or a picture; with
// `listen`, the items are heard, not shown.
export type PutInOrderCourseExercise = {
  kind: "put-in-order";
  hint?: string;
  id: string;
  media?: CourseExerciseMedia;
  prompt: string;
  tags: string[];
  items: string[];
  imageUrls: (string | null)[];
  listen: boolean;
};

// Sort into groups (SLJ-178): 2–4 named groups and cards, each card in one
// group (`cardGroups[i]`), shown in one shuffled pile. A card is text or a
// picture; with `listen`, cards are heard, not shown. `noRightAnswer`: an
// activity ("I like / I don't like"), any sorting is right.
export type SortGroupsCourseExercise = {
  kind: "sort-groups";
  hint?: string;
  id: string;
  media?: CourseExerciseMedia;
  prompt: string;
  tags: string[];
  groups: string[];
  cards: string[];
  cardGroups: number[];
  cardImageUrls: (string | null)[];
  listen: boolean;
  noRightAnswer: boolean;
};

// Find in the picture (SLJ-179): areas drawn on an ordinary picture, as
// fractions of its width and height (0–1), so they stay put at any size.
// The student taps the right one(s).
export type PictureArea = {
  correct: boolean;
  height: number;
  id: string;
  shape: "ellipse" | "rect";
  width: number;
  x: number;
  y: number;
};

export type FindInPictureCourseExercise = {
  kind: "find-in-picture";
  hint?: string;
  id: string;
  prompt: string;
  tags: string[];
  imageUrl: string;
  imageAlt: string;
  areas: PictureArea[];
  // Each area's name, for the summary (empty when not named).
  areaLabels: string[];
};

export type WordTypeDefinition = {
  // A named `CourseTagColor` (from courses saved before the custom color
  // picker existed) or an arbitrary CSS color string (typically a hex
  // value) — see `isValidWordTypeColor` in `packages/course/src/exercise-kinds/word-types.ts`.
  color: string;
  icon: string;
  id: string;
  names: Partial<Record<Locale, string>>;
  symbol: string;
};

export type WordTypeToken =
  | { kind: "text"; value: string }
  | { kind: "word"; value: string; wordTypeId: string };

export type WordTypeCourseExercise = {
  kind: "word-types";
  hint?: string;
  id: string;
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: CourseExerciseMedia;
  prompt: string;
  tags: string[];
  tokens: WordTypeToken[];
  wordTypes: Array<{
    color: string;
    icon: string;
    id: string;
    name: string;
    symbol: string;
  }>;
};

export type MissingWordSegment =
  | { kind: "text"; value: string }
  | { kind: "blank"; variableName: string };

export type MissingWordVariable = {
  // Every accepted answer, already trimmed and non-empty.
  answers: string[];
  // Whether a student's answer must match the accepted answers' case exactly.
  matchCase: boolean;
  name: string;
};

export type MissingWordCourseExercise = {
  kind: "missing-word";
  hint?: string;
  id: string;
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: CourseExerciseMedia;
  prompt: string;
  segments: MissingWordSegment[];
  tags: string[];
  variables: MissingWordVariable[];
};

export type RegionPickerCourseExercise = {
  kind: "region-picker";
  hint?: string;
  id: string;
  prompt: string;
  tags: string[];
  // Fully resolved `matko-asset://<courseId>/<filename>` URL (or, for the
  // "Add exercise" wizard's hardcoded example, a `data:image/svg+xml,...`
  // URL) — built once in `resolveForPlayer` so nothing downstream needs the
  // course id.
  svgAssetUrl: string;
  correctShapeIds: string[];
  // A teacher-chosen crop of the diagram ("minX minY width height", the SVG
  // `viewBox` attribute format) — absent means show the file's own native
  // viewBox. Not localized, same as the diagram itself.
  viewBox?: string;
  // The fill color a correctly/currently-marked shape is highlighted with —
  // a hex value from the shared light-color palette (or a custom one), same
  // convention as `RegionMarkerRegionDefinition.color`. Always resolved to a
  // concrete value by `resolveForPlayer` (`packages/course/src/exercise-kinds/region-picker.ts`),
  // which is the only place this type is constructed for real player use —
  // see `SharedRegionPickerTestExerciseDefinition.markerColor`, which is the
  // one that's actually optional (an exercise saved before this field
  // existed).
  markerColor: string;
};

export type RegionMarkerRegionDefinition = {
  // Always a hex value from the shared light-color palette
  // (`LIGHT_COLOR_OPTIONS` in `src/lib/color-options.ts`), assigned randomly
  // when the teacher marks the region — see `isValidRegionMarkerColor` in
  // `packages/course/src/exercise-kinds/region-marker.ts`.
  color: string;
  id: string;
  labels: Partial<Record<Locale, string>>;
};

export type RegionMarkerCourseExercise = {
  kind: "region-marker";
  hint?: string;
  id: string;
  prompt: string;
  tags: string[];
  // See `RegionPickerCourseExercise.svgAssetUrl` above.
  svgAssetUrl: string;
  regions: Array<{
    color: string;
    id: string;
    label: string;
  }>;
  viewBox?: string;
};

export type RegionLabelOffset = { dx: number; dy: number };

export type RegionLabelRegionDefinition = {
  // Same convention as `RegionMarkerRegionDefinition.color` above.
  color: string;
  id: string;
  // Every accepted answer, per locale — same shape as `MissingWordVariable`.
  answers: Partial<Record<Locale, string[]>>;
  matchCase: boolean;
  // The auto-computed shape-center position (bounding-box center) can land
  // outside a region's actual fill for a thin or concave shape — a teacher
  // override, in root-SVG viewBox units, added to that computed position.
  // Undefined means "use the computed center as-is."
  labelOffset?: RegionLabelOffset;
};

export type RegionLabelCourseExercise = {
  kind: "region-label";
  hint?: string;
  id: string;
  prompt: string;
  tags: string[];
  svgAssetUrl: string;
  // Array order is the region's displayed sequence number (index + 1) —
  // not a separate stored field.
  regions: Array<{
    color: string;
    id: string;
    answers: string[];
    matchCase: boolean;
    labelOffset?: RegionLabelOffset;
  }>;
  viewBox?: string;
};

// Written addition and subtraction (SLJ-231, lib/exercise-kinds/column-
// arithmetic.ts): numbers stacked by place value, worked column by column.
// Each number is drawn from its range per attempt; addition has 2 to 4
// numbers, subtraction 2 (the first minus the second, never below zero).
export type ColumnArithmeticOperation = "add" | "subtract";
// "required": at least one carry (or borrow); "none": not a single one.
export type ColumnArithmeticRegrouping = "any" | "required" | "none";
export type ColumnArithmeticOperandRange = { max: number; min: number };

export type ColumnArithmeticCourseExercise = {
  kind: "column-arithmetic";
  // The carry and borrow boxes are checked too; otherwise they're scratch.
  gradeCarries: boolean;
  hint?: string;
  id: string;
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: CourseExerciseMedia;
  operands: ColumnArithmeticOperandRange[];
  operation: ColumnArithmeticOperation;
  prompt: string;
  regrouping: ColumnArithmeticRegrouping;
  // Room left under the problem on a printed sheet.
  solutionSpace: CourseExerciseSolutionSpace;
  tags: string[];
};

// What every exercise kind can have.
export type ExercisePointsField = {
  // Earned for solving it correctly in a graded test (SLJ-135); missing
  // means `DEFAULT_EXERCISE_POINTS` (lib/grade-bands.ts).
  points?: number;
};

// A sentence whose marks the student places (SLJ-145, lib/punctuation.ts):
// its words, the marks each gap should hold, and the marks offered.
export type PunctuationCourseExercise = {
  kind: "punctuation";
  gaps: string[];
  hint?: string;
  id: string;
  marks: string[];
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: CourseExerciseMedia;
  prompt: string;
  tags: string[];
  words: string[];
};

// A text the student writes, right when it matches any solution (SLJ-146,
// lib/rewrite.ts), in the reader's language.
export type RewriteCourseExercise = {
  kind: "rewrite";
  acceptWithoutDiacritics: boolean;
  hint?: string;
  id: string;
  matchCase: boolean;
  matchQuotes: boolean;
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: CourseExerciseMedia;
  prompt: string;
  solutions: string[];
  // The sentence to rewrite, shown above the answer; "" for none.
  source: string;
  tags: string[];
};

export type CourseExercise = (
  | NumericCourseExercise
  | MultipleChoiceCourseExercise
  | WordTypeCourseExercise
  | MissingWordCourseExercise
  | RegionPickerCourseExercise
  | RegionMarkerCourseExercise
  | RegionLabelCourseExercise
  | PunctuationCourseExercise
  | RewriteCourseExercise
  | ListenChooseCourseExercise
  | MatchPairsCourseExercise
  | PutInOrderCourseExercise
  | SortGroupsCourseExercise
  | FindInPictureCourseExercise
  | ColumnArithmeticCourseExercise
) &
  ExercisePointsField &
  ExerciseSpeechField;

export type CourseTestStructureRule = {
  count: number;
  tag: string;
};

export type CourseTest = {
  exercises: CourseExercise[];
  // A graded test (SLJ-135): no feedback after each answer, a score at the
  // end. Otherwise a practice test: feedback after each answer, and
  // interactive mode moves on only after a correct one.
  graded: boolean;
  // The test's own grade bands, when the teacher set them for this test;
  // otherwise the course's apply (`resolveGradeBands`).
  gradeBands?: GradeBand[];
  id: string;
  // A final test (SLJ-136): its exercises plus those of the course's other
  // tests (`buildCourseExercisePool`), all of them or `exerciseCount` picked
  // round robin, unless the tag rules (`structure`) pick.
  includeCourseExercises: boolean;
  exerciseCount?: number;
  // A graded test's partial credit (SLJ-135): an exercise with several parts
  // earns its points' share for the parts right (`GradeResult.share`).
  partialCredit: boolean;
  // A start screen before the first question in interactive mode (SLJ-137).
  // Missing: shown for a section test, not for a lesson's (just read).
  showStartScreen?: boolean;
  // A graded test's summary of answers after the test (SLJ-140); missing
  // means shown.
  showSummary?: boolean;
  // A practice test: after a wrong answer, the student can show the correct
  // one and move on (SLJ-141); missing means allowed.
  allowShowAnswer?: boolean;
  // Show the course's mnemonics in this test's prompts (SLJ-37). Off unless
  // the teacher turns it on: a badge could give an answer away.
  showMnemonics?: boolean;
  structure?: CourseTestStructureRule[];
};

/**
 * On-disk shape of a `test-XX-slug.json` file — the canonical, all-locales
 * form. `readLessonTest` collapses this to a single-locale `CourseTest` for
 * the player; the draft editor needs this richer shape directly. A missing
 * `kind` (every test file written before multiple-choice existed) defaults to
 * `"numeric"` at read time — see `normalizeSharedTestExerciseDefinition`.
 */
export type SharedNumericTestExerciseDefinition = {
  kind: "numeric";
  locales: Partial<
    Record<
      Locale,
      {
        answerPlaceholder?: string;
        hint?: string;
        mediaAlt?: string;
        prompt: string;
        // One per solution, `solution` first, when there are several (SLJ-139).
        solutionLabels?: string[];
      }
    >
  >;
  // An image or video shown above the prompt (SLJ-56); see lib/exercise-media.ts.
  media?: SharedExerciseMedia;
  solution: {
    formula: string;
    precision: number;
    space?: CourseExerciseSolutionSpace;
  };
  // Solutions after the first, each answered on its own (SLJ-139). An older
  // app reads only `solution`: the first box.
  moreSolutions?: NumericSolution[];
  tags: string[];
  variables: Record<string, CourseExerciseVariable>;
};

// On disk (SLJ-175). `spoken` and `optionImages` are outside `locales`: the
// spoken text is in the language learned (generating the other Serbian script
// must not touch it) and a picture is the same in every language. Its speech
// language is the exercise's `speech.lang`, required for this kind.
export type SharedListenChooseTestExerciseDefinition = {
  kind: "listen-choose";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; options: string[] }>>;
  media?: SharedExerciseMedia;
  spoken: string;
  // A course asset's filename per option, or null for a text option.
  optionImages?: (string | null)[];
  correctOptionIndexes: number[];
  selectionMode: "single" | "multiple";
  tags: string[];
};

// On disk (SLJ-176): the pairs in order, each language's texts in `locales`,
// pictures (a course asset's filename or null) outside it. `listenLeft`: the
// left items are heard (their text, never shown, in `speech.lang`).
export type SharedMatchPairsTestExerciseDefinition = {
  kind: "match-pairs";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; left: string[]; right: string[] }>>;
  media?: SharedExerciseMedia;
  leftImages?: (string | null)[];
  rightImages?: (string | null)[];
  listenLeft?: boolean;
  tags: string[];
};

// On disk (SLJ-177): the items in the right order, each language's texts in
// `locales`, pictures (a course asset's filename or null) outside it.
// `listen`: the items are heard (their text, never shown, in `speech.lang`).
export type SharedPutInOrderTestExerciseDefinition = {
  kind: "put-in-order";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; items: string[] }>>;
  media?: SharedExerciseMedia;
  images?: (string | null)[];
  listen?: boolean;
  tags: string[];
};

// On disk (SLJ-178): group names and card texts per language in `locales`;
// which group each card belongs in and its picture (a course asset's filename
// or null) outside it.
export type SharedSortGroupsTestExerciseDefinition = {
  kind: "sort-groups";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; groups: string[]; cards: string[] }>>;
  media?: SharedExerciseMedia;
  cardGroups: number[];
  cardImages?: (string | null)[];
  listen?: boolean;
  noRightAnswer?: boolean;
  tags: string[];
};

// On disk (SLJ-179): the picture (a course asset's filename) and its areas
// outside `locales`; the alt text and the areas' names per language.
export type SharedFindInPictureTestExerciseDefinition = {
  kind: "find-in-picture";
  locales: Partial<Record<Locale, { hint?: string; prompt: string; imageAlt: string; areaLabels?: string[] }>>;
  imageAssetFilename: string;
  areas: PictureArea[];
  tags: string[];
};

// On disk (SLJ-231): the numbers' ranges and the settings outside `locales`;
// `regrouping` and `gradeCarries` are written only when set.
export type SharedColumnArithmeticTestExerciseDefinition = {
  kind: "column-arithmetic";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string }>>;
  media?: SharedExerciseMedia;
  operation: ColumnArithmeticOperation;
  operands: ColumnArithmeticOperandRange[];
  regrouping?: "required" | "none";
  gradeCarries?: boolean;
  space?: CourseExerciseSolutionSpace;
  tags: string[];
};

export type SharedMultipleChoiceTestExerciseDefinition = {
  kind: "multiple-choice";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; options: string[] }>>;
  media?: SharedExerciseMedia;
  // `selectionMode` is explicit teacher intent, not derived from the option
  // count — a file written before multi-select existed has neither field and
  // is normalized at read time (see `normalizeMultipleChoiceCorrectOptions`
  // in lib/exercise-kinds/multiple-choice.ts) from its legacy
  // `correctOptionIndex: number`.
  correctOptionIndexes: number[];
  selectionMode: "single" | "multiple";
  tags: string[];
};

export type SharedWordTypeTestExerciseDefinition = {
  // Every word can be clicked, and those without a type are right left
  // unmarked (see `parseWordTypeMarkup`); otherwise only the marked ones.
  everyWord?: boolean;
  kind: "word-types";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; text: string }>>;
  media?: SharedExerciseMedia;
  tags: string[];
  wordTypes: WordTypeDefinition[];
};

export type SharedMissingWordTestExerciseDefinition = {
  kind: "missing-word";
  locales: Partial<
    Record<
      Locale,
      { hint?: string; mediaAlt?: string; prompt: string; text: string; variables: MissingWordVariable[] }
    >
  >;
  media?: SharedExerciseMedia;
  tags: string[];
};

export type SharedRegionPickerTestExerciseDefinition = {
  kind: "region-picker";
  locales: Partial<Record<Locale, { hint?: string; prompt: string }>>;
  // The diagram and its correct regions aren't localized — same convention
  // as word-types' top-level `wordTypes`.
  svgAssetFilename: string;
  correctShapeIds: string[];
  viewBox?: string;
  markerColor?: string;
  tags: string[];
};

export type SharedRegionMarkerTestExerciseDefinition = {
  kind: "region-marker";
  locales: Partial<Record<Locale, { hint?: string; prompt: string }>>;
  // Same convention as region-picker: the diagram and its marked regions
  // aren't localized, only each region's own label is.
  svgAssetFilename: string;
  regions: RegionMarkerRegionDefinition[];
  viewBox?: string;
  tags: string[];
};

export type SharedRegionLabelTestExerciseDefinition = {
  kind: "region-label";
  locales: Partial<Record<Locale, { hint?: string; prompt: string }>>;
  // Same convention as region-marker: the diagram and its marked regions
  // aren't localized, only each region's own answers are.
  svgAssetFilename: string;
  regions: RegionLabelRegionDefinition[];
  viewBox?: string;
  tags: string[];
};

// On disk: each language's sentence with its marks, and the marks the
// student places (`lib/punctuation.ts`'s default set when missing).
export type SharedPunctuationTestExerciseDefinition = {
  kind: "punctuation";
  locales: Partial<Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; text: string }>>;
  marks?: string[];
  media?: SharedExerciseMedia;
  tags: string[];
};

// On disk: each language's prompt, sentence to rewrite and solutions. The
// three settings are written only when on.
export type SharedRewriteTestExerciseDefinition = {
  kind: "rewrite";
  acceptWithoutDiacritics?: boolean;
  locales: Partial<
    Record<Locale, { hint?: string; mediaAlt?: string; prompt: string; solutions: string[]; source?: string }>
  >;
  matchCase?: boolean;
  matchQuotes?: boolean;
  media?: SharedExerciseMedia;
  tags: string[];
};

export type SharedTestExerciseDefinition = (
  | SharedNumericTestExerciseDefinition
  | SharedMultipleChoiceTestExerciseDefinition
  | SharedWordTypeTestExerciseDefinition
  | SharedMissingWordTestExerciseDefinition
  | SharedRegionPickerTestExerciseDefinition
  | SharedRegionMarkerTestExerciseDefinition
  | SharedRegionLabelTestExerciseDefinition
  | SharedPunctuationTestExerciseDefinition
  | SharedRewriteTestExerciseDefinition
  | SharedListenChooseTestExerciseDefinition
  | SharedMatchPairsTestExerciseDefinition
  | SharedPutInOrderTestExerciseDefinition
  | SharedSortGroupsTestExerciseDefinition
  | SharedFindInPictureTestExerciseDefinition
  | SharedColumnArithmeticTestExerciseDefinition
) &
  ExercisePointsField &
  ExerciseSpeechField;

export type SharedTestDefinition = {
  exercises: SharedTestExerciseDefinition[];
  // See `CourseTest.graded` and `.gradeBands`; missing means a practice test
  // (older files may still carry `strictAdvancement`, no longer read).
  graded?: boolean;
  gradeBands?: GradeBand[];
  // See `CourseTest.includeCourseExercises` and `.exerciseCount` (SLJ-136);
  // missing means only the test's own exercises, all of them.
  includeCourseExercises?: boolean;
  exerciseCount?: number;
  // See `CourseTest.partialCredit`; missing means all or nothing.
  partialCredit?: boolean;
  // See `CourseTest.showStartScreen`; written only when it isn't the default.
  showStartScreen?: boolean;
  // See `CourseTest.showSummary`; written only as `false`.
  showSummary?: boolean;
  // See `CourseTest.allowShowAnswer`; written only as `false`.
  allowShowAnswer?: boolean;
  // See `CourseTest.showMnemonics`; missing means off.
  showMnemonics?: boolean;
  structure?: CourseTestStructureRule[];
  template: string;
};

export type LessonPreview = {
  description: string;
  id: string;
  iconUrl: string | null;
  title: string;
};

export type CoursePreviewItem = {
  iconUrl: string | null;
  id: string;
  kind: "lesson" | "test";
  title: string;
};

export type CourseLesson = LessonPreview & {
  body: string;
  // What's missing in a written language (course-gaps.ts): its title, and
  // its test's exercise prompts.
  gaps?: CourseItemGap[];
  // Its title and description in every language, as written (the fields
  // above fall back to the default language where one is missing): what the
  // document editor edits.
  locales?: Partial<Record<Locale, LocalizedLessonMetadata>>;
  test: CourseTest | null;
  testGaps?: CourseItemGap[];
};

// A test that stands on its own as a section item — no parent lesson, no
// document. Distinct from `CourseLesson.test`, which is attached to (and
// whose file identity is derived from) a lesson. `test` is `null` until the
// author saves at least one exercise, mirroring `CourseLesson.test` — a
// standalone test's own file exists (holding its title) before its content
// does. See docs/contracts.md.
export type CourseSectionTest = LessonPreview & {
  // Only ever populated for a real standalone test (never for a
  // lesson-attached one, whose file has no identity/locales at all — see
  // `updateLocalCourseLessonTest`) — the full per-locale map backing
  // `title`/`description` above, which are just the resolved-for-the-
  // current-app-locale projection of it. Needed so the editor can offer
  // per-locale title/description editing the same way a section does.
  locales?: Record<Locale, LocalizedSectionMetadata>;
  // Its title or exercise prompts missing in a written language (course-gaps.ts).
  gaps?: CourseItemGap[];
  test: CourseTest | null;
};

export type CourseSectionPreview = {
  // The section summary (SLJ-45): one line, max SECTION_SUMMARY_MAX_LENGTH
  // characters, shown wherever sections are listed. Stored as each locale's
  // `description` (older courses' longer descriptions are cut off when shown).
  description?: string;
  // Its title missing in a written language (course-gaps.ts).
  gaps?: CourseItemGap[];
  id: string;
  // The section intro document (`locales/<lang>/intro.md`, the lesson body
  // format), in the reader's language or the course's default; null when the
  // section has no intro. Students see it first when starting the section.
  intro: string | null;
  // Your own course only: whether any committed version has an intro for this
  // section, so removing it from the draft can say whether it's recoverable.
  introInCommittedVersion?: boolean;
  lessons: CourseLesson[];
  locales: Record<Locale, LocalizedSectionMetadata>;
  tests: CourseSectionTest[];
  title: string;
};

export type StoredSectionDefinition = {
  id: string;
  // The section's lessons and standalone tests in order (see
  // electron/course-order.ts); missing in older packages.
  lessonIds?: string[];
  locales: Record<Locale, LocalizedSectionMetadata>;
  slug: string;
  testIds?: string[];
};

export type CourseSummary = {
  contentRating: ContentRating;
  defaultLocale: Locale;
  descriptiveTags: CourseTagDefinition[];
  description: string;
  distribution: CourseDistribution;
  id: string;
  // The course shipped with the app (Getting Started): "Built in", and hidden
  // rather than removed. Bundled, or imported once it's published (SLJ-115).
  isBuiltIn: boolean;
  lessonPreviews: LessonPreview[];
  // The first few lessons and tests, for a course card's preview.
  previewItems: CoursePreviewItem[];
  // Every lesson and test id, in order (a lesson's test as its own id; no
  // section intros): the steps a student's progress counts (SLJ-50).
  stepIds: string[];
  // Your own courses only: when the newest version was cut (committed), or
  // null if none was. Always null for bundled and imported courses.
  lastCutAt: string | null;
  // Your own courses only: the version marked published (`release.json`), or
  // null if none ever was. Always null for bundled and imported courses.
  publishedVersion: string | null;
  // Imported courses only: who it says published it, its publisher first,
  // then the other maintainers of one maintained together (source.json).
  // Empty for your own courses and the built-in one before it's published.
  publishedBy: CoursePublisher[];
  status: CourseStatus;
  supportedLocales: Locale[];
  title: string;
  // Last edit (the package's `course.json` `updatedAt`), or null if unknown.
  updatedAt: string | null;
  version: string;
  versionBadge: CourseVersionBadge;
};

// How much space a course takes (the course page's Details panel).
// - sizeBytes: the course as it's shown: an imported course's version in use,
//   your own course's draft, the bundled course's files.
// - onDeviceBytes: everything kept for it (with an imported course's previous
//   versions, your own course's cut versions). Kept versions share unchanged
//   files as hard links, so each file on disk counts once.
export type CourseDiskUsage = {
  onDeviceBytes: number;
  sizeBytes: number;
};

export type CourseDetails = CourseSummary & {
  // A proposed version shown as students would see it (SLJ-67, "Preview as
  // student"): not on this device as a course; its progress isn't kept.
  // `backPath`: its review page.
  preview?: { backPath: string; version: string };
  builtin: boolean;
  // Students can open the course index in the player (SLJ-158); false only
  // when the teacher switched it off (`course.json` `courseIndex`).
  courseIndex: boolean;
  // How lessons look (SLJ-258), or null for the app's look.
  style: CourseStyle | null;
  // When the course was first created (`course.json` `createdAt`), or null if
  // the package doesn't say.
  createdAt: string | null;
  entrySectionId: string | null;
  // The course's grade bands (SLJ-135), or null for the defaults.
  gradeBands: GradeBand[] | null;
  lessonIds: string[];
  locales: Record<Locale, LocalizedCourseMetadata>;
  sections: CourseSectionPreview[];
  serbianScript: SerbianScriptSetting | null;
  sectionIds: string[];
  slug: string;
  // When the version shown was cut (committed) by its author: an imported
  // course's version in use, or your own course's newest version. Null for the
  // bundled course and before the first commit.
  versionCutAt: string | null;
};

export type CreateCourseDraftInput = {
  contentRating?: ContentRating;
  defaultLocale: Locale;
  deriveSrCyrlFromSr?: boolean;
  locales: Partial<Record<Locale, LocalizedCourseMetadata>>;
  supportedLocales: Locale[];
};

export type CreateCourseDraftResult = {
  courseId: string;
};

export type CreateCourseSectionInput = {
  courseId: string;
  description?: string;
  title: string;
};

export type UpdateCourseSectionInput = {
  courseId: string;
  locales: Partial<Record<Locale, LocalizedSectionMetadata>>;
  sectionId: string;
};

export type CreateCourseSectionResult = {
  sectionId: string;
};

export type CreateCourseLessonInput = {
  courseId: string;
  description?: string;
  sectionId: string;
  title: string;
};

export type CreateCourseLessonResult = {
  lessonId: string;
};

// A document's (lesson's) title and description per language. Only the
// languages given change; everything else in the lesson's file is kept.
export type UpdateCourseLessonMetadataInput = {
  courseId: string;
  lessonId: string;
  // A missing description keeps the one saved.
  locales: Partial<Record<Locale, { description?: string; title: string }>>;
  sectionId: string;
};

export type UpdateLessonContentInput = {
  courseId: string;
  lessonId: string;
  locales: Partial<Record<Locale, { body: string }>>;
  sectionId: string;
};

// Writes the section intro in the given languages (SLJ-45). Creating the
// intro is the first write; Serbian is generated like a lesson body.
export type UpdateSectionIntroInput = {
  courseId: string;
  locales: Partial<Record<Locale, { body: string }>>;
  sectionId: string;
};

export type RemoveSectionIntroInput = {
  courseId: string;
  sectionId: string;
};

export type SaveLessonTestInput = {
  courseId: string;
  lessonId: string;
  sectionId: string;
  test: SharedTestDefinition;
};

export type GetLessonTestDraftInput = {
  courseId: string;
  lessonId: string;
  sectionId: string;
};

export type CreateCourseSectionTestInput = {
  courseId: string;
  sectionId: string;
  title: string;
};

export type CreateCourseSectionTestResult = {
  testId: string;
};

export type SaveSectionTestInput = {
  courseId: string;
  sectionId: string;
  test: SharedTestDefinition;
  testId: string;
};

// Sibling to `UpdateCourseSectionInput` — a standalone test's own
// title/description (its file's `locales`), never its exercise content.
// Lesson-attached tests have no identity of their own to update this way
// (see `updateLocalCourseLessonTest`).
export type UpdateCourseSectionTestMetadataInput = {
  courseId: string;
  locales: Partial<Record<Locale, LocalizedSectionMetadata>>;
  sectionId: string;
  testId: string;
};

export type GetSectionTestDraftInput = {
  courseId: string;
  sectionId: string;
  testId: string;
};

export type DeleteCourseSectionInput = {
  courseId: string;
  sectionId: string;
};

export type DeleteCourseLessonInput = {
  courseId: string;
  lessonId: string;
  sectionId: string;
};

export type DeleteCourseSectionTestInput = {
  courseId: string;
  sectionId: string;
  testId: string;
};

export type UpdateCourseDraftMetadataInput = {
  contentRating: ContentRating;
  // Omitted: keep the course's setting (SLJ-158).
  courseIndex?: boolean;
  courseId: string;
  defaultLocale: Locale;
  descriptiveTags: CourseTagDefinition[];
  locales: Partial<Record<Locale, LocalizedCourseMetadata>>;
  // Omitted: keep the course's setting. null: write both scripts by hand.
  // Choosing a source adds both Serbian locales and regenerates the other
  // script across the whole draft.
  serbianScript?: SerbianScriptSetting | null;
  // Omitted: keep the course's. null: back to the defaults (SLJ-135).
  gradeBands?: GradeBand[] | null;
  // Omitted: keep the course's. null: the app's look (SLJ-258).
  style?: CourseStyle | null;
  supportedLocales: Locale[];
};

export type UploadCourseAssetInput = {
  courseId: string;
  kind: CourseAssetKind;
};

export type UploadCourseAssetResult = {
  mimeType: string;
  path: string;
} | null;

// Sibling to `UploadCourseAssetInput`/`Result` above, for a file BlockNote's own
// "Upload from device" file input already picked in the renderer (a real `File`,
// not a path) — the main process has nothing to open its own dialog for here, it
// just writes the bytes it's handed into the course's `assets/` directory. See
// `uploadAsset` vs this method's very different call sites: the dialog-based one
// is for "add a new local file" UI (region-based exercise diagrams); this one is
// for BlockNote's image/video/audio blocks, which already collected a `File`
// themselves before the editor's `uploadFile` callback ever runs.
export type UploadCourseAssetBytesInput = {
  courseId: string;
  data: ArrayBuffer;
  filename: string;
  kind: CourseAssetKind;
};

export type UploadCourseAssetBytesResult = {
  mimeType: string;
  path: string;
};

export type ApplyCourseSvgPresetInput = {
  courseId: string;
  presetId: string;
};

export type ApplyCourseSvgPresetResult = {
  mimeType: string;
  path: string;
};

export type CutCourseVersionInput = {
  courseId: string;
  // The author's own release notes (markdown, their language); optional.
  notes?: string;
  // "This version fixes mistakes": followers see it as a recommended update.
  recommended?: boolean;
  releaseType: Exclude<CourseVersionReleaseType, "initial">;
};

// Where something in a course is, by the titles people know it by (in the
// course's default language at the time).
export type CourseChangeLocation =
  | { target: "course" }
  | { target: "section"; title: string }
  | { target: "section-intro"; section: string }
  | { target: "lesson" | "test"; title: string; section: string };

// One change between two versions of a course, stored as data so each reader
// sees it in their own language (see `describeCourseChange` in the renderer).
// A test change names its lesson (`title`) when it's a lesson's test.
export type CourseChange =
  | { kind: "added" | "edited" | "removed"; target: "section"; title: string }
  | { kind: "added" | "edited" | "removed"; target: "lesson" | "test"; title: string; section: string }
  | { kind: "added" | "edited" | "removed"; target: "section-intro"; section: string }
  | {
      kind: "edited";
      target: "course";
      field:
        | "contentRating"
        | "courseIndex"
        | "defaultLocale"
        | "description"
        | "gradeBands"
        | "mnemonics"
        | "serbianScript"
        | "style"
        | "tags"
        | "title";
    }
  | { kind: "added" | "removed"; target: "language"; locale: string }
  | { kind: "added" | "removed"; target: "files"; count: number };

// What committing the draft now would contain, for the Commit dialog.
export type DraftChangesPreview = {
  // The version the changes are measured against (the newest one), or null
  // before the first commit.
  baseVersion: string | null;
  changes: CourseChange[];
  // Files the content refers to that aren't in the draft's assets/.
  missingAssets: Array<{ filename: string; location: CourseChangeLocation }>;
};

// Which of the draft's items differ from its newest version (added or
// edited), by id, for the editor's explorer to mark (SLJ-157). Unlike
// `CourseChange` (stored in changelog.json, named by title), this is never
// stored. Empty before the first version.
export type DraftChangedItems = {
  // The version they're measured against, or null before the first commit.
  baseVersion: string | null;
  // course.json beyond the order of its sections: title, languages, tags, …
  course: boolean;
  // Sections removed or reordered: no row of their own, so the course shows
  // that something inside it changed.
  courseChangedInside: boolean;
  // A section itself: its section.json beyond its order of lessons and tests,
  // its intro, or the whole section when it's new.
  sectionIds: string[];
  // Sections whose lessons or tests were removed or reordered.
  sectionIdsChangedInside: string[];
  lessonIds: string[];
  // Lesson tests (`test-…`) and standalone ones (`section-test-…`).
  testIds: string[];
};

// One entry of a version's cumulative changelog.json (newest first).
export type CourseChangelogEntry = {
  changes: CourseChange[];
  cutAt: string;
  notes?: string;
  recommended?: boolean;
  version: string;
};

export type CutCourseVersionResult = {
  // Unused asset filenames the cut removed from the draft's `assets/` (see
  // `getUnusedDraftAssets`); versions that still use them keep their copies.
  removedAssets: string[];
  version: string;
};

// An asset in the draft that nothing in the draft references — what the next
// cut will remove from `draft/assets/`, shown as a warning before cutting.
export type UnusedDraftAsset = {
  filename: string;
  sizeBytes: number;
};

export type RevertCourseDraftInput = {
  courseId: string;
  version: string;
};

export type PublishCourseVersionInput = {
  courseId: string;
  // "Show on my channel" (SLJ-31). Unset: on at a course's first publish,
  // unchanged after.
  showOnChannel?: boolean;
  version: string;
};

export type CourseVersionHistoryEntry = {
  cutAt: string;
  isCurrentlyPublished: boolean;
  isEverPublished: boolean;
  releaseType: CourseVersionReleaseType;
  version: string;
};

export type CourseVersionHistory = {
  // Every version's changes and notes, newest first (from the newest
  // version's changelog.json); empty for versions cut before changelogs.
  changelog: CourseChangelogEntry[];
  currentDraftVersion: string;
  // Whether the draft's content still equals `currentDraftVersion` (the version
  // it was cut or reverted from). False when that version doesn't exist.
  draftMatchesCurrentVersion: boolean;
  publishedVersion: string | null;
  versions: CourseVersionHistoryEntry[];
};
