import type { CourseExercise, CourseTest } from "@matko/course/course-package";
import { buildExerciseInstance, buildTestExerciseSequence, type ExerciseInstance } from "@matko/course/course-player-utils";
import { getExerciseKindRuntime } from "@matko/course/exercise-kinds/registry";
import { exercisePoints, gradeBandColor, resolveGradeBands, scorePercent, type GradeBand, type GradeBandColor } from "@matko/course/grade-bands";

// A test on the phone: which questions, their draws, and checking answers,
// all through @matko/course, the code the desktop runs a test with, so a
// question is right or wrong on both alike. What's only the phone's: which
// kinds it can show yet (`PHONE_KINDS`); the others are left out of the run.

// The kinds the phone shows so far, with text items only: heard items
// (`listen`) need speech, and pictures as items a layout of their own, which
// the phone doesn't have yet. A picture above the question is shown; a video
// isn't yet, so a question with one is left out.
const PHONE_KINDS = new Set<CourseExercise["kind"]>([
  "multiple-choice",
  "numeric",
  "rewrite",
  "missing-word",
  "column-arithmetic",
  "put-in-order",
  "match-pairs",
  "sort-groups",
]);

const hasPictures = (urls: (string | null)[]) => urls.some((url) => url !== null);

export function phoneCanShow(exercise: CourseExercise): boolean {
  if (!PHONE_KINDS.has(exercise.kind)) return false;
  if ("media" in exercise && exercise.media?.kind === "video") return false;
  if (exercise.kind === "put-in-order") return !exercise.listen && !hasPictures(exercise.imageUrls);
  if (exercise.kind === "sort-groups") return !exercise.listen && !hasPictures(exercise.cardImageUrls);
  if (exercise.kind === "match-pairs") return !exercise.listenLeft && !hasPictures(exercise.leftImageUrls) && !hasPictures(exercise.rightImageUrls);
  return true;
}

export type Question = { exercise: CourseExercise; instance: ExerciseInstance };

export type TestRun = {
  questions: Question[];
  // Questions in the test the phone can't show yet.
  skipped: number;
};

export function startTestRun(test: CourseTest, courseTests: CourseTest[], random: () => number = Math.random): TestRun {
  const sequence = buildTestExerciseSequence({ test }, courseTests, random);
  const shown = sequence.filter(phoneCanShow);
  return {
    questions: shown.map((exercise) => ({ exercise, instance: buildExerciseInstance(exercise, random) })),
    skipped: sequence.length - shown.length,
  };
}

// One check of an answer. `unanswered`: nothing given (not a try);
// `incomplete`: some parts still empty (in practice, not a try yet).
export type Checked =
  | { outcome: "right" }
  | { outcome: "wrong"; share: number; parts: boolean[] | null }
  | { outcome: "incomplete"; share: number; parts: boolean[] | null }
  | { outcome: "unanswered" };

export function checkAnswer({ exercise, instance }: Question, rawAnswer: string): Checked {
  const result = getExerciseKindRuntime(exercise.kind).grade(exercise, instance, rawAnswer);
  if (result.isCorrect) return { outcome: "right" };
  if (!result.isAnswered) return { outcome: "unanswered" };
  return { outcome: result.incomplete ? "incomplete" : "wrong", share: result.share ?? 0, parts: result.parts ?? null };
}

export type Score = { points: number; maxPoints: number; percent: number; color: GradeBandColor; bands: GradeBand[] };

// A graded test's score: each question's points when right, and with partial
// credit its share of them when partly right (SLJ-135). The grade bands are
// the test's own, else the course's, else the defaults.
export function scoreTest(test: CourseTest, courseGradeBands: GradeBand[] | undefined, questions: Question[], checks: Checked[]): Score {
  let points = 0;
  let maxPoints = 0;
  questions.forEach((question, index) => {
    const worth = exercisePoints(question.exercise);
    maxPoints += worth;
    const check = checks[index];
    if (check?.outcome === "right") points += worth;
    else if (test.partialCredit && check && (check.outcome === "wrong" || check.outcome === "incomplete")) points += worth * check.share;
  });
  const percent = scorePercent(points, maxPoints);
  const bands = resolveGradeBands(test.gradeBands, courseGradeBands);
  return { points: Math.round(points * 10) / 10, maxPoints, percent, color: gradeBandColor(percent, bands), bands };
}

// The right answer in words, part by part ("before: answer"), for "Show the
// answer" and the summary after a graded test. Null for a kind without one.
export function solutionText({ exercise, instance }: Question, rawAnswer: string): string | null {
  const review = getExerciseKindRuntime(exercise.kind).review;
  if (!review) return null;
  const parts = review(exercise, instance, rawAnswer);
  if (parts.length === 0) return null;
  return parts.map((part) => (part.label ? `${part.label}: ${part.solution}` : part.solution)).join("\n");
}
