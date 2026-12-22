import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import type { MissingWordSegment } from "@matko/course/course-package";
import { decodeMissingWordAnswers, encodeMissingWordAnswers } from "@matko/course/exercise-kinds/missing-word";

import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import type { ExerciseInputProps } from "./types";

// The text with a box in each blank, flowing like a sentence: the text is
// laid out word by word so a box can sit between words and the lines wrap
// around it. With the answer shown, each box holds its first accepted answer.
export function MissingWordInput({ exercise, answer, onAnswer, locked, showSolution }: ExerciseInputProps<"missing-word">) {
  const { t } = useTranslation();
  const blanks = exercise.segments.filter((segment): segment is Extract<MissingWordSegment, { kind: "blank" }> => segment.kind === "blank");
  const answers = decodeMissingWordAnswers(answer, blanks.length);
  const variables = new Map(exercise.variables.map((variable) => [variable.name, variable]));
  const change = (index: number, text: string) => onAnswer(encodeMissingWordAnswers(answers.map((value, at) => (at === index ? text : value))));

  let blankIndex = -1;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: space[2], columnGap: space[1.5] }}>
      {exercise.segments.map((segment, segmentIndex) => {
        if (segment.kind === "text") {
          return (
            <Fragment key={segmentIndex}>
              {segment.value
                .split(/\s+/)
                .filter(Boolean)
                .map((word, wordIndex) => (
                  <Text key={wordIndex} variant="lesson">
                    {word}
                  </Text>
                ))}
            </Fragment>
          );
        }
        blankIndex += 1;
        const index = blankIndex;
        const solution = variables.get(segment.variableName)?.answers[0] ?? "";
        return (
          <Input
            accessibilityLabel={t("mobile.test.blankLabel", { number: index + 1 })}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!locked}
            key={segmentIndex}
            onChangeText={(text) => change(index, text)}
            style={{ minWidth: 96 }}
            value={showSolution ? solution : answers[index]}
          />
        );
      })}
    </View>
  );
}
