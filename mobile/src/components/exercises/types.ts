import type { CourseExercise } from "@matko/course/course-package";
import type { ExerciseInstance } from "@matko/course/course-player-utils";

// What every question's input gets from the test screen. `answer` is the raw
// answer string @matko/course grades (each kind's encode/decode); `locked`
// once it can't change any more (right, answer shown, or a graded test's
// finished question); `showSolution` marks the right choices; `parts`, from
// the last check of an answer in several boxes, which boxes are right.
export type ExerciseInputProps<K extends CourseExercise["kind"]> = {
  exercise: Extract<CourseExercise, { kind: K }>;
  instance: ExerciseInstance;
  answer: string;
  onAnswer: (raw: string) => void;
  locked: boolean;
  showSolution: boolean;
  parts?: boolean[] | null;
};

export const markerLetter = (index: number) => String.fromCharCode(65 + (index % 26));
