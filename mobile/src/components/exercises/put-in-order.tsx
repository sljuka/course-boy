import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { decodePutInOrderAnswer, encodePutInOrderAnswer } from "@znamo/course/exercise-kinds/put-in-order";

import { Button } from "@/components/ui/button";
import { ChoiceCard } from "@/components/ui/choice-card";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import { allPictures, Cards } from "./cards";
import { type ExerciseInputProps, itemPicture } from "./types";

// The items shuffled; the student taps them in order and each gets its
// number. Tapping a numbered item takes it back, with those after it.
export function PutInOrderInput({ exercise, instance, answer, onAnswer, locked, showSolution, assetsPath }: ExerciseInputProps<"put-in-order">) {
  const { t } = useTranslation();
  const count = exercise.items.length;
  const sequence = decodePutInOrderAnswer(answer, count);
  const order = instance.kind === "put-in-order" ? instance.order : exercise.items.map((_, index) => index);

  const tap = (item: number) => {
    const at = sequence.indexOf(item);
    onAnswer(encodePutInOrderAnswer(at >= 0 ? sequence.slice(0, at) : [...sequence, item]));
  };

  return (
    <View style={{ gap: space[2.5] }}>
      <Text variant="caption">{t("mobile.test.putInOrderHelp")}</Text>
      <Cards pictures={allPictures(exercise.imageUrls)}>
        {order.map((item) => {
          const at = sequence.indexOf(item);
          return (
            <ChoiceCard
              correct={showSolution && at === item}
              disabled={locked}
              key={item}
              label={exercise.items[item]}
              marker={showSolution ? String(item + 1) : at >= 0 ? String(at + 1) : " "}
              onPress={() => tap(item)}
              picked={at >= 0}
              pictureUri={itemPicture(exercise.imageUrls, item, assetsPath)}
              wrong={showSolution && at >= 0 && at !== item}
            />
          );
        })}
      </Cards>
      {!locked && sequence.length > 0 && (
        <Button onPress={() => onAnswer(encodePutInOrderAnswer([]))} size="sm" variant="ghost">
          {t("mobile.test.startOver")}
        </Button>
      )}
    </View>
  );
}
