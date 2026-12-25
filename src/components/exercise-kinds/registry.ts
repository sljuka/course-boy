import type { ExerciseKind } from "@znamo/course/course-package";

import { columnArithmeticExerciseEditor } from "@/components/exercise-kinds/column-arithmetic";
import { findInPictureExerciseEditor } from "@/components/exercise-kinds/find-in-picture";
import { listenChooseExerciseEditor } from "@/components/exercise-kinds/listen-choose";
import { matchPairsExerciseEditor } from "@/components/exercise-kinds/match-pairs";
import { missingWordExerciseEditor } from "@/components/exercise-kinds/missing-word";
import { multipleChoiceExerciseEditor } from "@/components/exercise-kinds/multiple-choice";
import { numericExerciseEditor } from "@/components/exercise-kinds/numeric";
import { punctuationExerciseEditor } from "@/components/exercise-kinds/punctuation";
import { putInOrderExerciseEditor } from "@/components/exercise-kinds/put-in-order";
import { regionLabelExerciseEditor } from "@/components/exercise-kinds/region-label";
import { regionMarkerExerciseEditor } from "@/components/exercise-kinds/region-marker";
import { regionPickerExerciseEditor } from "@/components/exercise-kinds/region-picker";
import { rewriteExerciseEditor } from "@/components/exercise-kinds/rewrite";
import { sortGroupsExerciseEditor } from "@/components/exercise-kinds/sort-groups";
import type { ExerciseKindEditor } from "@/components/exercise-kinds/types";
import { wordTypesExerciseEditor } from "@/components/exercise-kinds/word-types";

/**
 * Every exercise kind's renderer-only editor (authoring fields, player
 * answer UI, persistence conversion), keyed by `kind`. Pairs with
 * `packages/course/src/exercise-kinds/registry.ts` — see "Adding an exercise kind" in
 * docs/contracts.md.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- registry necessarily erases each kind's concrete exercise/shared type
const EXERCISE_KIND_EDITORS: Record<ExerciseKind, ExerciseKindEditor<any, any, any>> = {
  "column-arithmetic": columnArithmeticExerciseEditor,
  "find-in-picture": findInPictureExerciseEditor,
  "listen-choose": listenChooseExerciseEditor,
  "match-pairs": matchPairsExerciseEditor,
  "missing-word": missingWordExerciseEditor,
  "multiple-choice": multipleChoiceExerciseEditor,
  numeric: numericExerciseEditor,
  punctuation: punctuationExerciseEditor,
  "put-in-order": putInOrderExerciseEditor,
  "region-label": regionLabelExerciseEditor,
  "region-marker": regionMarkerExerciseEditor,
  "region-picker": regionPickerExerciseEditor,
  rewrite: rewriteExerciseEditor,
  "sort-groups": sortGroupsExerciseEditor,
  "word-types": wordTypesExerciseEditor,
};

export function getExerciseKindEditor(kind: ExerciseKind) {
  return EXERCISE_KIND_EDITORS[kind];
}

export function listExerciseKindEditors() {
  return Object.values(EXERCISE_KIND_EDITORS);
}
