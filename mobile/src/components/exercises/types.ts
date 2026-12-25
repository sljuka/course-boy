import type { CourseExercise } from "@znamo/course/course-package";
import type { ExerciseInstance } from "@znamo/course/course-player-utils";

import { assetUri } from "@/lib/course-assets";

// What every question's input gets from the test screen. `answer` is the raw
// answer string @znamo/course grades (each kind's encode/decode); `locked`
// once it can't change any more (right, answer shown, or a graded test's
// finished question); `showSolution` marks the right choices; `parts`, from
// the last check of an answer in several boxes, which boxes are right;
// `assetsPath`, the course's pictures folder (`itemPicture`).
export type ExerciseInputProps<K extends CourseExercise["kind"]> = {
  exercise: Extract<CourseExercise, { kind: K }>;
  instance: ExerciseInstance;
  answer: string;
  onAnswer: (raw: string) => void;
  locked: boolean;
  showSolution: boolean;
  parts?: boolean[] | null;
  assetsPath: string;
};

// An item's picture as the phone opens it, or undefined for a text item.
export function itemPicture(urls: (string | null)[], index: number, assetsPath: string): string | undefined {
  const url = urls[index];
  return url ? (assetUri(url, assetsPath) ?? undefined) : undefined;
}

export const markerLetter = (index: number) => String.fromCharCode(65 + (index % 26));
