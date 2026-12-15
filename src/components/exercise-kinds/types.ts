import type { ComponentType, ReactNode } from "react";

import type { SolutionValidationResult, TestExercise } from "@/components/test-editor-prototype-types";
import type { CourseExercise, ExerciseKind, SharedTestExerciseDefinition } from "@matko/course/course-package";
import type { ExerciseInstance } from "@matko/course/course-player-utils";
import { isLocale, type Locale } from "@/lib/i18n";
import type { CoursePrintAnswerStyle } from "@/lib/print-options";

/**
 * Every kind's on-disk shape stores per-locale content the same way — drop
 * any key that isn't a supported locale before persisting.
 */
export function filterValidLocaleEntries<T>(
  entries: Record<string, T>,
): Partial<Record<Locale, T>> {
  return Object.fromEntries(
    Object.entries(entries).filter(([locale]) => isLocale(locale)),
  ) as Partial<Record<Locale, T>>;
}

export type FieldsComponentProps<TExercise extends TestExercise> = {
  // Only region-picker's fields need this today (to upload/render this
  // course's SVG asset), but every kind receives it uniformly rather than
  // making it kind-specific — see `ResolveForPlayerContext.courseId`.
  courseId: string;
  exercise: TExercise;
  locale: Locale;
  // Extra fields for the kind's "Show more options", the same for every kind
  // that has them (the exercise's image or video); rendered there by each
  // kind's fields. Nothing shown when absent.
  moreOptions?: ReactNode;
  onChange: (updater: (exercise: TExercise) => TExercise) => void;
};

export type AnswerComponentProps<TCourse extends CourseExercise> = {
  exercise: TCourse;
  index: number;
  instance: ExerciseInstance;
  onAnswerChange: (value: string) => void;
  // After a check in a practice test, which of several answer boxes are
  // right (SLJ-139); the kind marks the others. Never in a graded test.
  parts?: boolean[] | null;
  // The exercise is shown on its own (the one-at-a-time test player), so a
  // kind may start by itself, e.g. Listen and choose playing what's heard.
  // Never in a lesson or the all-at-once view, where several would start at
  // once.
  autoPlay?: boolean;
  // Only consumed by kinds that render `Input` (numeric, missing-word,
  // region-label). Both real student-facing player surfaces
  // (`CourseTestContent` and `InteractiveTestPlayer`) pass `"lg"`; absent
  // (e.g. a kind's own `ExampleComponent` preview) means the default size.
  size?: "default" | "lg";
  value: string;
};

// A graded test's summary for a kind whose solution is best shown on its own
// diagram (SLJ-140): the student's answer (`value`) and the right one, drawn.
export type ReviewComponentProps<TCourse extends CourseExercise> = {
  exercise: TCourse;
  instance: ExerciseInstance;
  value: string;
};

export type PrintAnswerComponentProps<TCourse extends CourseExercise> = {
  exercise: TCourse;
  // This sheet's attempt: e.g. the numbers drawn for a written calculation.
  instance: ExerciseInstance;
  printAnswerStyle: CoursePrintAnswerStyle;
};

/**
 * The renderer-only half of an exercise kind (React, authoring + player UI).
 * Pairs with `ExerciseKindRuntime` in `packages/course/src/exercise-kinds/` — split at the
 * process boundary CLAUDE.md already establishes (Electron main never sees
 * React). See "Adding an exercise kind" in docs/contracts.md.
 */
export type ExerciseKindEditor<
  TExercise extends TestExercise,
  TShared extends SharedTestExerciseDefinition,
  TCourse extends CourseExercise,
> = {
  kind: ExerciseKind;
  /** Translation key of the kind's name, e.g. "exerciseEditor.kinds.rewrite.label"; rendered with `t`. */
  labelKey: string;
  /**
   * Translation key of one sentence shown while choosing an exercise kind —
   * see the "Add exercise" wizard in test-editor-prototype.tsx.
   */
  descriptionKey: string;
  /** Values interpolated into the description, if it needs any. */
  descriptionValues?: Record<string, string>;
  /**
   * A static, non-interactive rendering of what this kind looks like to a
   * student — shown under an "Example" label below the description in the
   * "Add exercise" wizard's kind-choosing step. Optional: a kind with no
   * illustrative example yet simply shows no example section.
   */
  ExampleComponent?: ComponentType<Record<string, never>>;
  createExercise(locales: Locale[]): TExercise;
  validate(exercise: TExercise, locale: Locale): SolutionValidationResult;
  toShared(exercise: TExercise): TShared;
  fromShared(definition: TShared): TExercise;
  FieldsComponent: ComponentType<FieldsComponentProps<TExercise>>;
  AnswerComponent: ComponentType<AnswerComponentProps<TCourse>>;
  PrintAnswerComponent?: ComponentType<PrintAnswerComponentProps<TCourse>>;
  // The answer and the solution drawn, for the summary after a graded test;
  // a kind without it lists them as text (`ExerciseKindRuntime.review`).
  ReviewComponent?: ComponentType<ReviewComponentProps<TCourse>>;
  // `ReviewComponent` labels the answer and the solution itself, so the
  // correct answer shown after a wrong one (SLJ-141) needs no title above.
  reviewIsLabelled?: boolean;
};
