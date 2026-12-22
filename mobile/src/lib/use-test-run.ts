import { useState } from "react";

import type { Test } from "./courses";
import { type Checked, checkAnswer, startTestRun, type TestRun } from "./test-run";

// Where a question stands. Practice: `wrong` after a wrong try (the student
// can change the answer and check again, or show the answer), `right` and
// `revealed` are done. A graded test only ever has `answering` and `done`.
export type QuestionPhase = "answering" | "wrong" | "right" | "revealed" | "done";

// The feedback under a question: what the last check said.
// `parts`: which boxes were right, to mark the wrong ones.
export type Feedback =
  | { kind: "right" }
  | { kind: "wrong"; hint?: string; parts: boolean[] | null }
  | { kind: "unanswered" }
  | { kind: "incomplete"; parts: boolean[] | null }
  | null;

// One attempt at a test: questions drawn when it starts (and again on
// "Try again"), the answers, and each question's first try, which is what
// the practice result counts. A graded test keeps each question's last check.
export function useTestRun({ test, courseTests }: Test) {
  const [run, setRun] = useState<TestRun>(() => startTestRun(test, courseTests));
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => run.questions.map(() => ""));
  const [checks, setChecks] = useState<(Checked | null)[]>(() => run.questions.map(() => null));
  const [phase, setPhase] = useState<QuestionPhase>("answering");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [finished, setFinished] = useState(false);

  const question = run.questions[index];
  const isLast = index === run.questions.length - 1;

  const restart = () => {
    const next = startTestRun(test, courseTests);
    setRun(next);
    setIndex(0);
    setAnswers(next.questions.map(() => ""));
    setChecks(next.questions.map(() => null));
    setPhase("answering");
    setFeedback(null);
    setFinished(false);
    setStarted(true);
  };

  const answer = (raw: string) => {
    setAnswers((current) => current.map((value, at) => (at === index ? raw : value)));
    if (feedback?.kind === "unanswered" || feedback?.kind === "incomplete") setFeedback(null);
    // Changing an answer after a wrong try clears the marks on its boxes.
    if (feedback?.kind === "wrong" && feedback.parts) setFeedback({ ...feedback, parts: null });
  };

  const recordCheck = (check: Checked, keepFirst: boolean) =>
    setChecks((current) => current.map((value, at) => (at === index ? (keepFirst ? (value ?? check) : check) : value)));

  // Practice: check the answer and say so.
  const check = () => {
    if (!question) return;
    const result = checkAnswer(question, answers[index]);
    if (result.outcome === "unanswered") {
      setFeedback({ kind: "unanswered" });
      return;
    }
    if (result.outcome === "incomplete") {
      setFeedback({ kind: "incomplete", parts: result.parts });
      return;
    }
    recordCheck(result, true);
    if (result.outcome === "right") {
      setPhase("right");
      setFeedback({ kind: "right" });
    } else {
      setPhase("wrong");
      setFeedback({ kind: "wrong", hint: question.exercise.hint, parts: result.parts });
    }
  };

  const reveal = () => {
    setPhase("revealed");
    setFeedback(null);
  };

  const goNext = () => {
    if (isLast) {
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    setPhase("answering");
    setFeedback(null);
  };

  // Graded: keep the answer as it is, right or not, and go on.
  const submit = () => {
    if (!question) return;
    recordCheck(checkAnswer(question, answers[index]), false);
    goNext();
  };

  return { run, started, start: () => setStarted(true), index, question, isLast, answers, checks, phase, feedback, finished, answer, check, reveal, goNext, submit, restart };
}
