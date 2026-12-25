import { useEffect, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import type { CourseExercise, CourseTest } from "@znamo/course/course-package";
import type { ExerciseInstance } from "@znamo/course/course-player-utils";
import { getExerciseKindRuntime } from "@znamo/course/exercise-kinds/registry";
import {
  buildTestAttempt,
  createTestSeed,
  fingerprintTest,
  formatTestCode,
  parseTestCode,
  type TestAttempt,
  type TestCode,
} from "@/lib/test-code";

// What typing in a test code did (SLJ-232): rebuilt that attempt, or not,
// because it isn't a code or was made for another version of the test.
export type ApplyTestCodeResult = "applied" | "invalid" | "otherVersion";

export type ExerciseResult = {
  feedback: string | null;
  // The exercise's raw hint, only when this result is a wrong-but-answered
  // attempt on an exercise that actually has one — `feedback` already has it
  // baked in (for consumers like `CourseTestContent` that always show it),
  // but `InteractiveTestPlayer` uses this to gate it behind a "Show hint"
  // button instead of revealing it immediately.
  hint: string | null;
  // False when nothing was given (graded "not answered"): not a try.
  isAnswered: boolean;
  isCorrect: boolean;
  // How much of it is right, 0 to 1: partial credit in a graded test.
  share: number;
  // Answered in several boxes (SLJ-139): some left empty, which in practice
  // isn't a try; and which boxes are right, to mark the wrong ones.
  isIncomplete: boolean;
  parts: boolean[] | null;
};

// Exported for reuse by the inline exercise block
// (`src/components/editor-prototype/exercise-block.tsx`), which grades a
// single exercise outside of any "test" wrapper.
export function deriveExerciseResult(
  exercise: CourseExercise,
  instance: ExerciseInstance,
  rawAnswer: string,
  t: TFunction,
): ExerciseResult {
  const result = getExerciseKindRuntime(exercise.kind).grade(exercise, instance, rawAnswer);

  if (result.isCorrect) {
    return { feedback: null, hint: null, isAnswered: true, isCorrect: true, isIncomplete: false, parts: null, share: 1 };
  }

  if (!result.isAnswered) {
    return {
      feedback: t(result.noAnswerMessageKey),
      hint: null,
      isAnswered: false,
      isCorrect: false,
      isIncomplete: false,
      parts: null,
      share: 0,
    };
  }

  // Some boxes still empty: ask for them all, not a wrong answer yet.
  if (result.incomplete) {
    return {
      feedback: t("courseDetails.enterAllAnswers"),
      hint: null,
      isAnswered: true,
      isCorrect: false,
      isIncomplete: true,
      parts: result.parts ?? null,
      share: result.share ?? 0,
    };
  }

  return {
    feedback: exercise.hint
      ? t("courseDetails.incorrectAnswerWithHint", { hint: exercise.hint })
      : t("courseDetails.incorrectAnswer"),
    hint: exercise.hint ?? null,
    isAnswered: true,
    isCorrect: false,
    isIncomplete: false,
    parts: result.parts ?? null,
    share: result.share ?? 0,
  };
}

const NO_TESTS: CourseTest[] = [];

function createEmptyResults(exercises: CourseExercise[]): ExerciseResult[] {
  return exercises.map(() => ({
    feedback: null,
    hint: null,
    isAnswered: false,
    isCorrect: false,
    isIncomplete: false,
    parts: null,
    share: 0,
  }));
}

// `startInteractive`: whether a test opens in interactive mode (SLJ-132; the
// person's setting in the test player, paper mode for the editors' examples).
// `onFirstTry`: each question's first try in interactive mode, right or not
// (the course's spree, SLJ-134). `courseTests`: every test in the course, for
// a final test's pool (SLJ-136). `onChecked`: every answer checked in
// interactive mode, right or not (its sound, SLJ-147).
export function useTestPlayerState(
  activeLesson?: { test: CourseTest | null },
  {
    courseTests = NO_TESTS,
    onChecked,
    onFirstTry,
    startInteractive = false,
  }: {
    courseTests?: CourseTest[];
    onChecked?: (isCorrect: boolean) => void;
    onFirstTry?: (isCorrect: boolean) => void;
    startInteractive?: boolean;
  } = {},
) {
  // Read when exercises are picked, not watched: the course refreshing in
  // the background mustn't start a test over.
  const courseTestsRef = useRef(courseTests);
  useEffect(() => {
    courseTestsRef.current = courseTests;
  }, [courseTests]);
  const { t } = useTranslation();
  const [activeTestExercises, setActiveTestExercises] = useState<
    CourseExercise[]
  >([]);
  const [activeTestInstances, setActiveTestInstances] = useState<
    ExerciseInstance[]
  >([]);
  const [exerciseAnswers, setExerciseAnswers] = useState<string[]>([]);
  const [exerciseResults, setExerciseResults] = useState<ExerciseResult[]>([]);
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const [isTestPassed, setIsTestPassed] = useState(false);
  // Each exercise's first graded answer: right, wrong, or not answered yet
  // (null). The score kept for the student (SLJ-50) counts first tries only;
  // a fresh set of exercises (Refresh) starts a new attempt.
  const [firstTryCorrect, setFirstTryCorrect] = useState<(boolean | null)[]>([]);
  // Exercises whose correct answer the student chose to see after a wrong
  // one (SLJ-141): done, like a right answer, so the test can go on; the
  // first try still counts as wrong.
  const [revealedAnswers, setRevealedAnswers] = useState<boolean[]>([]);
  const [isPrintHintVisible, setIsPrintHintVisible] = useState(true);
  const [isInteractiveMode, setIsInteractiveMode] = useState(startInteractive);
  // This attempt's code (SLJ-232): its seed rebuilds it exactly.
  const [attemptCode, setAttemptCode] = useState<TestCode | null>(null);

  function resetExerciseState() {
    setAttemptCode(null);
    setActiveTestExercises([]);
    setActiveTestInstances([]);
    setExerciseAnswers([]);
    setExerciseResults([]);
    setFirstTryCorrect([]);
    setRevealedAnswers([]);
    setTestFeedback(null);
    setIsTestPassed(false);
  }

  function hydrateAttempt({ code, exercises, instances }: TestAttempt) {
    setAttemptCode(code);
    setActiveTestExercises(exercises);
    setActiveTestInstances(instances);
    setExerciseAnswers(exercises.map(() => ""));
    setExerciseResults(createEmptyResults(exercises));
    setFirstTryCorrect(exercises.map(() => null));
    setRevealedAnswers(exercises.map(() => false));
  }

  // Every exercise either right or with its answer shown.
  function isAllDone(results: ExerciseResult[], revealed: boolean[]) {
    return results.length > 0 && results.every((result, index) => result.isCorrect || revealed[index] === true);
  }

  // "Show correct answer" (SLJ-141): only after a wrong answer, which is
  // already recorded as the first try.
  function revealAnswer(index: number) {
    const nextRevealed = revealedAnswers.map((revealed, revealedIndex) => revealed || revealedIndex === index);
    setRevealedAnswers(nextRevealed);
    const allDone = isAllDone(exerciseResults, nextRevealed);
    setIsTestPassed(allDone);
    if (allDone) setTestFeedback(null);
  }

  function recordFirstTries(results: { index: number; isCorrect: boolean }[]) {
    setFirstTryCorrect((current) =>
      current.map((firstTry, index) => firstTry ?? results.find((result) => result.index === index)?.isCorrect ?? null),
    );
  }

  // A new attempt from its seed, a new random one unless a code gives it:
  // the exercises picked and every number drawn from that seed alone. A
  // final test (SLJ-136) can have no exercises of its own: what's picked
  // decides, and with nothing picked there's no attempt.
  function startAttempt(seed: number = createTestSeed()) {
    resetExerciseState();
    if (!activeLesson?.test) return;
    const attempt = buildTestAttempt(activeLesson.test, courseTestsRef.current, seed);
    if (attempt.exercises.length > 0) hydrateAttempt(attempt);
  }

  useEffect(() => {
    setIsInteractiveMode(startInteractive);
    setIsPrintHintVisible(true);
    startAttempt();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new attempt only for another test or mode
  }, [activeLesson, startInteractive]);

  function updateExerciseAnswer(index: number, value: string) {
    setExerciseAnswers((currentAnswers) =>
      currentAnswers.map((answer, answerIndex) =>
        answerIndex === index ? value : answer,
      ),
    );
    setExerciseResults((currentResults) =>
      currentResults.map((result, resultIndex) =>
        resultIndex === index ? { feedback: null, hint: null, isAnswered: false, isCorrect: false, isIncomplete: false, parts: null, share: 0 }
          : result,
      ),
    );
    setTestFeedback(null);
    setIsTestPassed(false);
  }

  // A graded test (SLJ-135) grades nothing while it's taken: this grades
  // every answer as it stands, for "Finish test", without showing anything.
  function gradeAll(): ExerciseResult[] {
    return activeTestExercises.map((exercise, index) =>
      deriveExerciseResult(exercise, activeTestInstances[index], exerciseAnswers[index] ?? "", t),
    );
  }

  // Try again, and Randomize: a new attempt with a new code, so a new pick
  // of exercises (if the test picks them at random) and new numbers.
  function restart() {
    startAttempt();
  }

  // A code typed in (SLJ-232) rebuilds its attempt, from the start. A code
  // made for another version of the test (its fingerprint differs) would
  // give a different attempt, so it's refused instead.
  function applyTestCode(text: string): ApplyTestCodeResult {
    const parsed = parseTestCode(text);
    if (parsed.status === "invalid") return "invalid";
    if (!activeLesson?.test || parsed.code.fingerprint !== fingerprintTest(activeLesson.test, courseTestsRef.current)) {
      return "otherVersion";
    }
    startAttempt(parsed.code.seed);
    return "applied";
  }

  // Anything typed or checked in this attempt, which a new one would lose.
  const hasProgress =
    exerciseAnswers.some((answer) => answer.trim() !== "") || firstTryCorrect.some((firstTry) => firstTry !== null);

  function submitExercise() {
    if (activeTestExercises.length === 0 || activeTestInstances.length === 0) {
      return;
    }

    const nextResults = activeTestExercises.map((exercise, index) =>
      deriveExerciseResult(exercise, activeTestInstances[index], exerciseAnswers[index] ?? "", t),
    );
    const allCorrect = nextResults.every((result) => result.isCorrect);

    recordFirstTries(nextResults.map((result, index) => ({ index, isCorrect: result.isCorrect })));
    setExerciseResults(nextResults);
    setIsTestPassed(isAllDone(nextResults, revealedAnswers));
    setTestFeedback(
      allCorrect
        ? t("courseDetails.correctAnswer")
        : t("courseDetails.incorrectAnswer"),
    );
  }

  // Grades a single exercise for interactive mode, leaving every other
  // exercise's result untouched — unlike `submitExercise`, this never writes
  // a whole-test "incorrect" banner, since interactive mode shows its own
  // per-exercise feedback instead. The whole-test passed state still gets
  // set once every exercise (across however many separate calls to this
  // function it took) ends up correct, so finishing the walkthrough
  // satisfies the exact same `isTestPassed` condition the all-at-once view
  // gates "Continue" on.
  function submitSingleExercise(index: number) {
    const exercise = activeTestExercises[index];
    const instance = activeTestInstances[index];

    if (!exercise || !instance) {
      return;
    }

    const result = deriveExerciseResult(exercise, instance, exerciseAnswers[index] ?? "", t);

    // "Check answer" with nothing given (a stray Enter), or with some of
    // several boxes empty, isn't a try: it shows what's missing but neither
    // counts as wrong nor ends a spree.
    if (result.isAnswered && !result.isIncomplete) {
      if (firstTryCorrect[index] === null) onFirstTry?.(result.isCorrect);
      onChecked?.(result.isCorrect);
      recordFirstTries([{ index, isCorrect: result.isCorrect }]);
    }
    setExerciseResults((currentResults) => {
      const nextResults = currentResults.map((currentResult, resultIndex) =>
        resultIndex === index ? result : currentResult,
      );
      const allDone = isAllDone(nextResults, revealedAnswers);

      setIsTestPassed(allDone);
      setTestFeedback(allDone ? t("courseDetails.correctAnswer") : null);

      return nextResults;
    });
  }

  return {
    activeTestExercises,
    activeTestInstances,
    applyTestCode,
    hasProgress,
    exerciseAnswers,
    exerciseResults,
    firstTryCorrect,
    gradeAll,
    isInteractiveMode,
    isPrintHintVisible,
    isTestPassed,
    restart,
    revealAnswer,
    revealedAnswers,
    setIsInteractiveMode,
    setIsPrintHintVisible,
    submitExercise,
    submitSingleExercise,
    testCode: attemptCode ? formatTestCode(attemptCode) : null,
    testFeedback,
    updateExerciseAnswer,
  };
}
