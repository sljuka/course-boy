import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { decodeMatchPairsAnswer, encodeMatchPairsAnswer } from "@matko/course/exercise-kinds/match-pairs";

import { ChoiceCard } from "@/components/ui/choice-card";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import type { ExerciseInputProps } from "./types";

// Two columns. Tap an item on the left, then its partner on the right: both
// get the pair's number. Tapping a paired item on either side undoes the pair.
export function MatchPairsInput({ exercise, instance, answer, onAnswer, locked, showSolution }: ExerciseInputProps<"match-pairs">) {
  const { t } = useTranslation();
  const count = exercise.left.length;
  const pairs = decodeMatchPairsAnswer(answer, count);
  const [chosenLeft, setChosenLeft] = useState<number | null>(null);
  const leftOrder = instance.kind === "match-pairs" ? instance.leftOrder : exercise.left.map((_, index) => index);
  const rightOrder = instance.kind === "match-pairs" ? instance.rightOrder : exercise.right.map((_, index) => index);

  // A pair's number: where its left item stands in the column.
  const pairNumber = (left: number) => String(leftOrder.indexOf(left) + 1);
  const leftOf = (right: number) => pairs.findIndex((partner) => partner === right);
  const save = (next: (number | null)[]) => onAnswer(encodeMatchPairsAnswer(next));

  const tapLeft = (left: number) => {
    if (pairs[left] !== null) {
      save(pairs.map((partner, index) => (index === left ? null : partner)));
      setChosenLeft(left);
      return;
    }
    setChosenLeft(chosenLeft === left ? null : left);
  };

  const tapRight = (right: number) => {
    const pairedWith = leftOf(right);
    if (chosenLeft === null) {
      if (pairedWith >= 0) save(pairs.map((partner, index) => (index === pairedWith ? null : partner)));
      return;
    }
    save(pairs.map((partner, index) => (index === chosenLeft ? right : partner === right ? null : partner)));
    setChosenLeft(null);
  };

  return (
    <View style={{ gap: space[2.5] }}>
      <Text variant="caption">{t("mobile.test.matchPairsHelp")}</Text>
      <View style={{ flexDirection: "row", gap: space[2.5] }}>
        <View style={{ flex: 1, gap: space[2.5] }}>
          {leftOrder.map((left) => (
            <ChoiceCard
              correct={showSolution && pairs[left] === left}
              disabled={locked}
              key={left}
              label={exercise.left[left]}
              marker={pairNumber(left)}
              onPress={() => tapLeft(left)}
              picked={chosenLeft === left || pairs[left] !== null}
              wrong={showSolution && pairs[left] !== null && pairs[left] !== left}
            />
          ))}
        </View>
        <View style={{ flex: 1, gap: space[2.5] }}>
          {rightOrder.map((right) => {
            const pairedWith = showSolution ? right : leftOf(right);
            return (
              <ChoiceCard
                correct={showSolution && pairs[right] === right}
                disabled={locked}
                key={right}
                label={exercise.right[right]}
                marker={pairedWith >= 0 ? pairNumber(pairedWith) : " "}
                onPress={() => tapRight(right)}
                picked={leftOf(right) >= 0}
                wrong={showSolution && pairs[right] !== right}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}
