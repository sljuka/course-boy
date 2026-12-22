import { useTranslation } from "react-i18next";
import { View } from "react-native";
import type { CourseTest } from "@matko/course/course-package";
import { getExercisePromptSource } from "@matko/course/course-player-utils";
import type { GradeBand, GradeBandColor } from "@matko/course/grade-bands";

import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ListGroup, ListRow } from "@/components/ui/list-group";
import { Text, type TextTone } from "@/components/ui/text";
import { plain } from "@/lib/lesson-text";
import { type Checked, type Question, scoreTest, solutionText } from "@/lib/test-run";
import { space } from "@/theme/theme";

// The grade band's colour as the phone's tones: the desktop's palette has
// more colours than the phone's primitives yet.
const BAND_TONE: Record<GradeBandColor, TextTone> = {
  gold: "success",
  green: "success",
  yellow: "warning",
  orange: "warning",
  red: "destructive",
  purple: "primary",
  blue: "primary",
  grey: "muted",
};

type TestResultProps = {
  test: CourseTest;
  courseGradeBands?: GradeBand[];
  questions: Question[];
  answers: string[];
  checks: (Checked | null)[];
};

// After the last question. Practice: how many were right the first time.
// Graded: the score in its grade band's colour and, unless the teacher turned
// it off, each question with the student's result and the right answer.
export function TestResult({ test, courseGradeBands, questions, answers, checks }: TestResultProps) {
  const { t } = useTranslation();
  const total = questions.length;

  if (!test.graded) {
    const right = checks.filter((check) => check?.outcome === "right").length;
    return (
      <Card>
        <View style={{ gap: space[1.5], alignItems: "center" }}>
          <Text variant="title">{right === total ? t("mobile.test.allRight") : t("mobile.test.done")}</Text>
          <Text tone="muted">{t("mobile.test.firstTry", { right, total })}</Text>
        </View>
      </Card>
    );
  }

  const settled = checks.map((check) => check ?? ({ outcome: "unanswered" } as const));
  const score = scoreTest(test, courseGradeBands, questions, settled);
  const badge = (check: Checked): { variant: BadgeVariant; label: string } => {
    if (check.outcome === "right") return { variant: "success", label: t("mobile.test.right") };
    if (check.outcome === "unanswered") return { variant: "secondary", label: t("mobile.test.notAnswered") };
    if (test.partialCredit && check.share > 0) return { variant: "warning", label: t("mobile.test.partlyRight") };
    return { variant: "destructive", label: t("mobile.test.wrong") };
  };

  return (
    <View style={{ gap: space[4] }}>
      <Card>
        <View style={{ gap: space[1.5], alignItems: "center" }}>
          <Text tone={BAND_TONE[score.color]} variant="title">
            {t("mobile.test.percent", { percent: score.percent })}
          </Text>
          <Text tone="muted">{t("mobile.test.points", { points: score.points, max: score.maxPoints })}</Text>
        </View>
      </Card>
      {test.showSummary !== false && (
        <ListGroup>
          {questions.map((question, index) => {
            const check = settled[index];
            const { variant, label } = badge(check);
            const solution = check.outcome === "right" ? null : solutionText(question, answers[index]);
            return (
              <ListRow
                description={solution ? t("mobile.test.solution", { solution }) : undefined}
                key={question.exercise.id}
                title={plain(getExercisePromptSource(question.exercise, question.instance)) || t("mobile.test.questionNumber", { number: index + 1 })}
                trailing={<Badge variant={variant}>{label}</Badge>}
              />
            );
          })}
        </ListGroup>
      )}
    </View>
  );
}
