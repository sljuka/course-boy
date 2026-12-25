import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { decodeSortGroupsAnswer, encodeSortGroupsAnswer } from "@znamo/course/exercise-kinds/sort-groups";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChoiceCard } from "@/components/ui/choice-card";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import { allPictures, Cards } from "./cards";
import { type ExerciseInputProps, itemPicture } from "./types";

// The pile of cards on top; tap one, then the group it goes in. Each group is
// a card of its own, its button over the cards in it; tapping one there puts
// it back in the pile.
export function SortGroupsInput({ exercise, instance, answer, onAnswer, locked, showSolution, assetsPath }: ExerciseInputProps<"sort-groups">) {
  const { t } = useTranslation();
  const placed = decodeSortGroupsAnswer(answer, exercise.cards.length, exercise.groups.length);
  const [chosen, setChosen] = useState<number | null>(null);
  const order = instance.kind === "sort-groups" ? instance.cardOrder : exercise.cards.map((_, index) => index);
  const pile = order.filter((card) => placed[card] === null);
  const save = (next: (number | null)[]) => onAnswer(encodeSortGroupsAnswer(next));
  const pictures = allPictures(exercise.cardImageUrls);
  const isWrong = (card: number) => showSolution && !exercise.noRightAnswer && placed[card] !== exercise.cardGroups[card];

  return (
    <View style={{ gap: space[4] }}>
      {pile.length > 0 && (
        <View style={{ gap: space[2.5] }}>
          <Text variant="caption">{chosen === null ? t("mobile.test.sortGroupsPick") : t("mobile.test.sortGroupsPlace")}</Text>
          <Cards pictures={pictures}>
            {pile.map((card) => (
              <ChoiceCard
                disabled={locked}
                key={card}
                label={exercise.cards[card]}
                onPress={() => setChosen(chosen === card ? null : card)}
                picked={chosen === card}
                pictureUri={itemPicture(exercise.cardImageUrls, card, assetsPath)}
              />
            ))}
          </Cards>
        </View>
      )}
      {exercise.groups.map((group, groupIndex) => {
        const cards = order.filter((card) => placed[card] === groupIndex);
        return (
          <Card key={groupIndex} padding="sm">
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
            <Cards pictures={pictures}>
              {cards.map((card) => (
                <ChoiceCard
                  correct={showSolution && !isWrong(card)}
                  disabled={locked}
                  key={card}
                  label={exercise.cards[card]}
                  onPress={() => save(placed.map((value, at) => (at === card ? null : value)))}
                  pictureUri={itemPicture(exercise.cardImageUrls, card, assetsPath)}
                  wrong={isWrong(card)}
                />
              ))}
            </Cards>
          </Card>
        );
      })}
    </View>
  );
}
