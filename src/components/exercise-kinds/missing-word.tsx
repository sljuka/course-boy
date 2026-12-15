import { useTranslation } from "react-i18next";

import type {
  MissingWordCourseExercise,
  SharedMissingWordTestExerciseDefinition,
} from "@matko/course/course-package";
import { decodeMissingWordAnswers, encodeMissingWordAnswers } from "@matko/course/exercise-kinds/missing-word";

import { MissingWordExerciseFields } from "@/components/missing-word-exercise-fields";
import { MissingWordText } from "@/components/missing-word-tokens";
import { FillInBlank } from "@/components/ui/fill-in-line";
import { Input } from "@/components/ui/input";
import type { MissingWordTestExercise } from "@/components/test-editor-prototype-types";
import type {
  AnswerComponentProps,
  ExerciseKindEditor,
  PrintAnswerComponentProps,
} from "@/components/exercise-kinds/types";
import {
  createExercise,
  fromShared,
  toShared,
  validate,
} from "@/components/exercise-kinds/missing-word-logic";

function AnswerComponent({
  exercise,
  index,
  onAnswerChange,
  size,
  value,
}: AnswerComponentProps<MissingWordCourseExercise>) {
  const { t } = useTranslation();
  const blankCount = exercise.segments.filter((segment) => segment.kind === "blank").length;
  const answers = decodeMissingWordAnswers(value, blankCount);

  return (
    <div className="print:hidden">
      <MissingWordText
        renderBlank={(blankIndex) => (
          <Input
            aria-label={t("courseDetails.answerPlaceholder")}
            className={size === "lg" ? "inline-block w-40" : "inline-block w-32"}
            id={`course-exercise-answer-${index}-${blankIndex}`}
            onChange={(event) =>
              onAnswerChange(
                encodeMissingWordAnswers(
                  answers.map((answer, currentIndex) =>
                    currentIndex === blankIndex ? event.target.value : answer,
                  ),
                ),
              )
            }
            size={size}
            value={answers[blankIndex] ?? ""}
          />
        )}
        segments={exercise.segments}
      />
    </div>
  );
}

// On paper: the sentence, with a line to write on in place of each blank.
// The answer style (lines, box, squares) doesn't apply: the answers go in
// the sentence itself.
function PrintAnswerComponent({ exercise }: PrintAnswerComponentProps<MissingWordCourseExercise>) {
  return (
    <div className="hidden print:block">
      <MissingWordText flow renderBlank={() => <FillInBlank className="mx-1 align-baseline" />} segments={exercise.segments} />
    </div>
  );
}

export const missingWordExerciseEditor: ExerciseKindEditor<
  MissingWordTestExercise,
  SharedMissingWordTestExerciseDefinition,
  MissingWordCourseExercise
> = {
  AnswerComponent,
  FieldsComponent: MissingWordExerciseFields,
  PrintAnswerComponent,
  createExercise,
  fromShared,
  kind: "missing-word",
  labelKey: "exerciseEditor.kinds.missingWord.label",
  descriptionKey: "exerciseEditor.kinds.missingWord.description",
  toShared,
  validate,
};
