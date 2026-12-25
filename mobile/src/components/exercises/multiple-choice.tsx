import { View } from "react-native";
import {
  decodeMultipleChoiceSelection,
  encodeMultipleChoiceSelection,
} from "@znamo/course/exercise-kinds/multiple-choice";

import { ChoiceCard } from "@/components/ui/choice-card";
import { space } from "@/theme/theme";

import { type ExerciseInputProps, markerLetter } from "./types";

// Options as cards in this attempt's order: one to pick, or several.
export function MultipleChoiceInput({ exercise, instance, answer, onAnswer, locked, showSolution }: ExerciseInputProps<"multiple-choice">) {
  const picked = decodeMultipleChoiceSelection(answer);
  const order = instance.kind === "multiple-choice" ? instance.optionOrder : exercise.options.map((_, index) => index);
  const multiple = exercise.selectionMode === "multiple";

  const toggle = (option: number) => {
    if (!multiple) return onAnswer(encodeMultipleChoiceSelection([option]));
    const next = picked.includes(option) ? picked.filter((index) => index !== option) : [...picked, option].sort((a, b) => a - b);
    onAnswer(encodeMultipleChoiceSelection(next));
  };

  return (
    <View style={{ gap: space[2.5] }}>
      {order.map((option, position) => {
        const isPicked = picked.includes(option);
        const isRight = exercise.correctOptionIndexes.includes(option);
        return (
          <ChoiceCard
            correct={showSolution && isRight}
            disabled={locked}
            key={option}
            label={exercise.options[option]}
            marker={markerLetter(position)}
            multiple={multiple}
            onPress={() => toggle(option)}
            picked={isPicked}
            wrong={showSolution && isPicked && !isRight}
          />
        );
      })}
    </View>
  );
}
