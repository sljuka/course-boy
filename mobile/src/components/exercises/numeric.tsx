import { View } from "react-native";
import { decodeNumericAnswers, encodeNumericAnswers, numericSolutions } from "@znamo/course/exercise-kinds/numeric";

import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import type { ExerciseInputProps } from "./types";

// One box per solution, each with its label when there are several.
export function NumericInput({ exercise, answer, onAnswer, locked }: ExerciseInputProps<"numeric">) {
  const count = numericSolutions(exercise).length;
  const answers = decodeNumericAnswers(answer, count);
  const change = (index: number, text: string) => onAnswer(encodeNumericAnswers(answers.map((value, at) => (at === index ? text : value))));

  return (
    <View style={{ gap: space[3] }}>
      {answers.map((value, index) => (
        <View key={index} style={{ gap: space[1.5] }}>
          {count > 1 && exercise.solutionLabels?.[index] ? <Text variant="caption">{exercise.solutionLabels[index]}</Text> : null}
          <Input
            accessibilityLabel={exercise.solutionLabels?.[index]}
            editable={!locked}
            inputMode="decimal"
            onChangeText={(text) => change(index, text)}
            placeholder={exercise.answerPlaceholder}
            value={value}
          />
        </View>
      ))}
    </View>
  );
}
