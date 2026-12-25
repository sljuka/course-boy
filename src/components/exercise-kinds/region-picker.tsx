import { useMemo } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import exampleSvgUrl from "@/assets/region-picker-example-europe.svg?url";

import type {
  CourseTest,
  RegionPickerCourseExercise,
  SharedRegionPickerTestExerciseDefinition,
} from "@znamo/course/course-package";
import {
  decodeRegionPickerSelection,
  DEFAULT_REGION_PICKER_MARKER_COLOR,
  encodeRegionPickerSelection,
} from "@znamo/course/exercise-kinds/region-picker";

import { RegionPickerExerciseFields } from "@/components/region-picker-exercise-fields";
import { RegionPickerCanvas } from "@/components/region-picker-canvas";
import { InlineMarkdown } from "@/components/course-player/inline-markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardDescription } from "@/components/ui/card";
import { useTestPlayerState } from "@/components/test-player/use-test-player-state";
import type { RegionPickerTestExercise } from "@/components/test-editor-prototype-types";
import type {
  AnswerComponentProps,
  ExerciseKindEditor,
  ReviewComponentProps,
} from "@/components/exercise-kinds/types";
import {
  createExercise,
  fromShared,
  toShared,
  validate,
} from "@/components/exercise-kinds/region-picker-logic";

function AnswerComponent({
  exercise,
  onAnswerChange,
  value,
}: AnswerComponentProps<RegionPickerCourseExercise>) {
  const selectedShapeIds = decodeRegionPickerSelection(value);

  return (
    // The diagram itself IS the printable answer area — a student marks it
    // by hand on paper, so unlike other kinds' `<Input>`-based answers this
    // has nothing to swap out for print; only the interactive click
    // wiring (harmless on paper) stays.
    <div>
      <RegionPickerCanvas
        onToggleShape={(shapeId) =>
          onAnswerChange(
            encodeRegionPickerSelection(
              selectedShapeIds.includes(shapeId)
                ? selectedShapeIds.filter((selectedId) => selectedId !== shapeId)
                : [...selectedShapeIds, shapeId],
            ),
          )
        }
        selectedFillColor={exercise.markerColor}
        selectedShapeIds={selectedShapeIds}
        svgUrl={exercise.svgAssetUrl}
        viewBox={exercise.viewBox}
      />
    </div>
  );
}

// A real map, bundled as a static asset (not a course asset — this example
// has no course/upload behind it) so the wizard's example is the real thing
// a teacher would upload, not a simplified stand-in. Shape ids are the
// actual country names Inkscape assigned when the map was authored.
// The example in the "Add exercise" picker, in the app's language. The
// right answers are the map's shapes, by id.
function buildExampleTest(t: TFunction): CourseTest {
  const exercise: RegionPickerCourseExercise = {
    correctShapeIds: ["Norway", "Sweden"],
    id: "example",
    kind: "region-picker",
    markerColor: DEFAULT_REGION_PICKER_MARKER_COLOR,
    prompt: t("exerciseExamples.regionPicker"),
    svgAssetUrl: exampleSvgUrl,
    tags: [],
  };

  return { exercises: [exercise], graded: false, id: "example", includeCourseExercises: false, partialCredit: false };
}

// A live, gradeable instance of the example — reuses the exact same state
// machine (`useTestPlayerState`) and grading runtime the real player and
// "Preview test" use.
function ExampleComponent() {
  const { t } = useTranslation();
  // Rebuilt only when the language changes: a new one starts the example over.
  const exampleLesson = useMemo(() => ({ test: buildExampleTest(t) }), [t]);
  const {
    activeTestExercises,
    activeTestInstances,
    exerciseAnswers,
    exerciseResults,
    isTestPassed,
    submitExercise,
    testFeedback,
    updateExerciseAnswer,
  } = useTestPlayerState(exampleLesson);

  const exercise = activeTestExercises[0];
  const instance = activeTestInstances[0];

  if (
    !exercise ||
    !instance ||
    exercise.kind !== "region-picker" ||
    instance.kind !== "region-picker"
  ) {
    return null;
  }

  const exerciseResult = exerciseResults[0];

  return (
    <div className="flex flex-col gap-3">
      <CardDescription className="flex items-start gap-1.5">
        <Badge className="size-6 shrink-0 justify-center" variant="secondary">
          1
        </Badge>
        <InlineMarkdown source={exercise.prompt} />
      </CardDescription>
      <AnswerComponent
        exercise={exercise}
        index={0}
        instance={instance}
        onAnswerChange={(value) => updateExerciseAnswer(0, value)}
        value={exerciseAnswers[0] ?? ""}
      />
      {exerciseResult?.feedback && (
        <div className="text-sm font-medium text-destructive">{exerciseResult.feedback}</div>
      )}
      {testFeedback && (
        <div
          className={
            isTestPassed
              ? "text-sm font-medium text-success"
              : "text-sm font-medium text-destructive"
          }
        >
          {testFeedback}
        </div>
      )}
      <Button className="self-start" onClick={submitExercise} size="sm" variant="secondary">
        {t("courseDetails.checkExampleAnswer")}
      </Button>
    </div>
  );
}

// The summary after a graded test (SLJ-140), on the diagram itself: every
// shape to pick in green, a ✓ on those the student picked; shapes picked
// that shouldn't have been in red.
function ReviewComponent({ exercise, value }: ReviewComponentProps<RegionPickerCourseExercise>) {
  const { t } = useTranslation();
  const picked = new Set(decodeRegionPickerSelection(value));
  const correct = new Set(exercise.correctShapeIds);
  const shapeColors = Object.fromEntries([
    ...[...correct].map((id) => [id, "var(--success)"]),
    ...[...picked].filter((id) => !correct.has(id)).map((id) => [id, "var(--destructive)"]),
  ]);
  const shapeLabels = Object.fromEntries([...picked].map((id) => [id, correct.has(id) ? "✓" : "✗"]));

  return (
    <div className="flex flex-col gap-2" data-testid="region-picker-review">
      <RegionPickerCanvas
        onToggleShape={() => {}}
        shapeColors={shapeColors}
        shapeLabels={shapeLabels}
        svgUrl={exercise.svgAssetUrl}
        viewBox={exercise.viewBox}
      />
      <CardDescription>{t("courseDetails.summaryRegionLegend")}</CardDescription>
    </div>
  );
}

export const regionPickerExerciseEditor: ExerciseKindEditor<
  RegionPickerTestExercise,
  SharedRegionPickerTestExerciseDefinition,
  RegionPickerCourseExercise
> = {
  AnswerComponent,
  ReviewComponent,
  ExampleComponent,
  FieldsComponent: RegionPickerExerciseFields,
  createExercise,
  fromShared,
  kind: "region-picker",
  labelKey: "exerciseEditor.kinds.regionPicker.label",
  descriptionKey: "exerciseEditor.kinds.regionPicker.description",
  toShared,
  validate,
};
