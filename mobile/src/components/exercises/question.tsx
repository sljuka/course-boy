import { View } from "react-native";
import { getExercisePromptSource } from "@matko/course/course-player-utils";

import { Picture } from "@/components/ui/picture";
import { Text } from "@/components/ui/text";
import { assetUri } from "@/lib/course-assets";
import { plain } from "@/lib/lesson-text";
import type { Question } from "@/lib/test-run";
import { space } from "@/theme/theme";

import { ColumnArithmeticInput } from "./column-arithmetic";
import { MatchPairsInput } from "./match-pairs";
import { MissingWordInput } from "./missing-word";
import { MultipleChoiceInput } from "./multiple-choice";
import { NumericInput } from "./numeric";
import { PutInOrderInput } from "./put-in-order";
import { RewriteInput } from "./rewrite";
import { SortGroupsInput } from "./sort-groups";
import { WordTypesInput } from "./word-types";

type QuestionViewProps = {
  question: Question;
  assetsPath: string;
  answer: string;
  onAnswer: (raw: string) => void;
  locked: boolean;
  showSolution: boolean;
  parts?: boolean[] | null;
};

// One question: its picture, its prompt (a number question's with this
// attempt's numbers) and its kind's input. Only the kinds `phoneCanShow`
// lets through ever get here.
export function QuestionView({ question, ...input }: QuestionViewProps) {
  const { assetsPath } = input;
  const { exercise, instance } = question;
  const media = "media" in exercise ? exercise.media : undefined;
  const pictureUri = media?.kind === "image" ? assetUri(media.url, assetsPath) : null;

  return (
    <View style={{ gap: space[4] }}>
      {pictureUri && <Picture alt={media?.decorative ? undefined : (media?.alt ?? "")} uri={pictureUri} />}
      {exercise.prompt !== "" && <Text variant="heading">{plain(getExercisePromptSource(exercise, instance))}</Text>}
      {exercise.kind === "multiple-choice" && <MultipleChoiceInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "numeric" && <NumericInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "rewrite" && <RewriteInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "missing-word" && <MissingWordInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "word-types" && <WordTypesInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "column-arithmetic" && <ColumnArithmeticInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "put-in-order" && <PutInOrderInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "match-pairs" && <MatchPairsInput exercise={exercise} instance={instance} {...input} />}
      {exercise.kind === "sort-groups" && <SortGroupsInput exercise={exercise} instance={instance} {...input} />}
    </View>
  );
}
