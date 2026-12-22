import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { decodeSortGroupsAnswer, encodeSortGroupsAnswer } from "@matko/course/exercise-kinds/sort-groups";

import { Button } from "@/components/ui/button";
import { ChoiceCard } from "@/components/ui/choice-card";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import type { ExerciseInputProps } from "./types";

// The pile of cards on top; tap one, then the group it goes in. Each group
// lists its cards, and tapping one there puts it back in the pile.
export function SortGroupsInput({ exercise, instance, answer, onAnswer, locked, showSolution }: ExerciseInputProps<"sort-groups">) {
  const { t } = useTranslation();
  const placed = decodeSortGroupsAnswer(answer, exercise.cards.length, exercise.groups.length);
  const [chosen, setChosen] = useState<number | null>(null);
  const order = instance.kind === "sort-groups" ? instance.cardOrder : exercise.cards.map((_, index) => index);
  const pile = order.filter((card) => placed[card] === null);
  const save = (next: (number | null)[]) => onAnswer(encodeSortGroupsAnswer(next));
  const isWrong = (card: number) => showSolution && !exercise.noRightAnswer && placed[card] !== exercise.cardGroups[card];

  return (
    <View style={{ gap: space[4] }}>
      {pile.length > 0 && (
        <View style={{ gap: space[2.5] }}>
          <Text variant="caption">{chosen === null ? t("mobile.test.sortGroupsPick") : t("mobile.test.sortGroupsPlace")}</Text>
          {pile.map((card) => (
            <ChoiceCard disabled={locked} key={card} label={exercise.cards[card]} onPress={() => setChosen(chosen === card ? null : card)} picked={chosen === card} />
          ))}
        </View>
      )}
      {exercise.groups.map((group, groupIndex) => {
        const cards = order.filter((card) => placed[card] === groupIndex);
        return (
          <View key={groupIndex} style={{ gap: space[2] }}>
            <Button
              disabled={locked || chosen === null}
              onPress={() => {
                if (chosen === null) return;
                save(placed.map((value, card) => (card === chosen ? groupIndex : value)));
                setChosen(null);
              }}
              variant={chosen === null ? "secondary" : "default"}
            >
              {group}
            </Button>
            {cards.map((card) => (
              <ChoiceCard
                correct={showSolution && !isWrong(card)}
                disabled={locked}
                key={card}
                label={exercise.cards[card]}
                onPress={() => save(placed.map((value, at) => (at === card ? null : value)))}
                wrong={isWrong(card)}
              />
            ))}
          </View>
        );
      })}
    </View>
  );
}
