import { useTranslation } from "react-i18next";
import { router } from "expo-router";
import { View } from "react-native";

import { QuestionView } from "@/components/exercises/question";
import { TestResult } from "@/components/test-result";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import type { PathStep } from "@/lib/course-path";
import type { Test } from "@/lib/courses";
import { solutionText } from "@/lib/test-run";
import { type Feedback, useTestRun } from "@/lib/use-test-run";
import { space } from "@/theme/theme";

// A test, one question at a time (the desktop's interactive mode). Practice:
// Check after each answer, with the hint after a wrong one and the answer on
// request; graded: Next without feedback, and the score at the end. A start
// screen first for a section's own test, or when the teacher asked for one,
// or when some questions can't be shown on the phone yet.
// After the result, Next goes on through the course (`next`, a lesson or a
// test), or back to the course after its last step.
export function TestPlayer({ data, isLessonTest, next, onNext }: { data: Test; isLessonTest: boolean; next?: PathStep; onNext: () => void }) {
  const { t } = useTranslation();
  const { test, title } = data;
  const state = useTestRun(data);
  const { run, question, index, phase, feedback } = state;
  const total = run.questions.length;
  const showStart = !state.started && ((test.showStartScreen ?? !isLessonTest) || run.skipped > 0);
  const close = () => router.back();

  const header = (
    <StackHeader
      leave="close"
      leaveLabel={t("mobile.test.close")}
      onLeave={close}
      subtitle={question && !showStart && !state.finished ? t("mobile.test.progress", { number: index + 1, total }) : undefined}
      title={title}
    />
  );

  if (total === 0) {
    return (
      <Screen header={header}>
        <EmptyState description={t("mobile.test.noneOnPhoneDescription")} title={t("mobile.test.noneOnPhone")} />
      </Screen>
    );
  }

  if (showStart) {
    return (
      <Screen
        footer={
          <Button onPress={state.start} size="lg" style={{ flex: 1 }}>
            {t("mobile.test.start")}
          </Button>
        }
        header={header}
      >
        <Card>
          <View style={{ gap: space[2] }}>
            <Text variant="heading">{title}</Text>
            <Text tone="muted">{t("mobile.test.questions", { count: total })}</Text>
            <Text tone="muted">{test.graded ? t("mobile.test.gradedAbout") : t("mobile.test.practiceAbout")}</Text>
          </View>
        </Card>
        {run.skipped > 0 && <Alert variant="info">{t("mobile.test.skipped", { count: run.skipped })}</Alert>}
      </Screen>
    );
  }

  if (state.finished || !question) {
    return (
      <Screen
        footer={
          <>
            <Button onPress={state.restart} size="lg" style={{ flex: 1 }} variant="secondary">
              {t("mobile.test.again")}
            </Button>
            <Button onPress={onNext} size="lg" style={{ flex: 1 }}>
              {next ? (next.kind === "test" ? t("mobile.lesson.nextTest") : t("mobile.lesson.next")) : t("mobile.test.finish")}
            </Button>
          </>
        }
        header={header}
      >
        <TestResult answers={state.answers} checks={state.checks} courseGradeBands={data.courseGradeBands} questions={run.questions} test={test} />
      </Screen>
    );
  }

  const done = phase === "right" || phase === "revealed";
  const nextLabel = state.isLast ? t("mobile.test.seeResult") : t("mobile.test.next");
  const footer = test.graded ? (
    <Button onPress={state.submit} size="lg" style={{ flex: 1 }}>
      {nextLabel}
    </Button>
  ) : done ? (
    <Button onPress={state.goNext} size="lg" style={{ flex: 1 }}>
      {nextLabel}
    </Button>
  ) : (
    <>
      {phase === "wrong" && test.allowShowAnswer !== false && (
        <Button onPress={state.reveal} size="lg" style={{ flex: 1 }} variant="secondary">
          {t("mobile.test.showAnswer")}
        </Button>
      )}
      <Button onPress={state.check} size="lg" style={{ flex: 1 }}>
        {phase === "wrong" ? t("mobile.test.checkAgain") : t("mobile.test.check")}
      </Button>
    </>
  );

  return (
    <Screen footer={footer} header={header} surface="page">
      <Progress accessibilityLabel={t("mobile.test.progressLabel")} size="sm" value={(index / total) * 100} />
      <QuestionView
        answer={state.answers[index]}
        assetsPath={data.assetsPath}
        key={question.exercise.id}
        locked={done}
        onAnswer={state.answer}
        parts={feedback && (feedback.kind === "wrong" || feedback.kind === "incomplete") ? feedback.parts : null}
        question={question}
        showSolution={phase === "revealed"}
      />
      <FeedbackAlert feedback={feedback} />
      {phase === "revealed" && (
        // Most kinds mark the answer on the question itself; numbers and
        // rewrite have nothing to mark, so their answer is written out.
        <SolutionAlert text={question.exercise.kind === "numeric" || question.exercise.kind === "rewrite" ? solutionText(question, state.answers[index]) : null} />
      )}
    </Screen>
  );
}

function FeedbackAlert({ feedback }: { feedback: Feedback }) {
  const { t } = useTranslation();
  if (!feedback) return null;
  if (feedback.kind === "right") return <Alert variant="success">{t("mobile.test.feedbackRight")}</Alert>;
  if (feedback.kind === "unanswered") return <Alert variant="info">{t("mobile.test.feedbackUnanswered")}</Alert>;
  if (feedback.kind === "incomplete") return <Alert variant="info">{t("mobile.test.feedbackIncomplete")}</Alert>;
  return (
    <Alert title={t("mobile.test.feedbackWrong")} variant="destructive">
      {feedback.hint ? t("mobile.test.hint", { hint: feedback.hint }) : undefined}
    </Alert>
  );
}

function SolutionAlert({ text }: { text: string | null }) {
  const { t } = useTranslation();
  return <Alert variant="info">{text ? t("mobile.test.solution", { solution: text }) : t("mobile.test.solutionMarked")}</Alert>;
}
