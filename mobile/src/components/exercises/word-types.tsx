import { useTranslation } from "react-i18next";
import { View } from "react-native";
import type { WordTypeToken } from "@matko/course/course-package";
import { cycleWordTypeSelection, decodeWordTypeSelections } from "@matko/course/exercise-kinds/word-types";

import { Text } from "@/components/ui/text";
import { MarkableWord, PassageText, PassageUnit, WordPassage, WordTypeChip } from "@/components/ui/word-marks";
import { space } from "@/theme/theme";

import type { ExerciseInputProps } from "./types";

// The types as chips, then the text: tapping a word marks it with the first
// type, the next tap the next type, and after the last it's unmarked again
// (the desktop's cycle; with one type, a tap marks and unmarks). With the
// answer shown, every word has its right type, and one the student got
// wrong is in red.
export function WordTypesInput({ exercise, answer, onAnswer, locked, showSolution }: ExerciseInputProps<"word-types">) {
  const { t } = useTranslation();
  const words = exercise.tokens.filter((token): token is Extract<WordTypeToken, { kind: "word" }> => token.kind === "word");
  const selections = decodeWordTypeSelections(answer, words.length);
  const typeIds = exercise.wordTypes.map((type) => type.id);
  const typeOf = (id: string) => exercise.wordTypes.find((type) => type.id === id);

  const units = passageUnits(exercise.tokens);

  return (
    <View style={{ gap: space[3] }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {exercise.wordTypes.map((type) => (
          <WordTypeChip color={type.color} icon={type.icon} key={type.id} label={type.name || type.symbol} />
        ))}
      </View>
      <Text variant="caption">{exercise.wordTypes.length > 1 ? t("mobile.test.wordTypesHelpMany") : t("mobile.test.wordTypesHelpOne")}</Text>
      <WordPassage>
        {units.map((unit, unitIndex) => {
          if (!unit.word) return <PassageText key={unitIndex}>{unit.before + unit.after}</PassageText>;
          const { index, value, wordTypeId } = unit.word;
          const chosen = selections[index] ?? "";
          const shown = typeOf(showSolution ? wordTypeId : chosen);
          return (
            <PassageUnit key={unitIndex}>
              {unit.before !== "" && <PassageText>{unit.before}</PassageText>}
              <MarkableWord
                accessibilityLabel={`${value}: ${shown?.name ?? t("mobile.test.wordUnmarked")}`}
                color={shown?.color}
                onPress={locked ? undefined : () => onAnswer(cycleWordTypeSelection(answer, index, typeIds, words.length))}
                wrong={showSolution && chosen !== wordTypeId}
              >
                {value}
              </MarkableWord>
              {unit.after !== "" && <PassageText>{unit.after}</PassageText>}
            </PassageUnit>
          );
        })}
      </WordPassage>
    </View>
  );
}

// The passage as pieces that each stay on one line: a word to mark with the
// punctuation right before and after it ("„", "."), or plain text up to the
// next space. Spaces are where lines may break.
type Unit = { before: string; after: string; word?: { index: number; value: string; wordTypeId: string } };

export function passageUnits(tokens: WordTypeToken[]): Unit[] {
  const units: Unit[] = [];
  // Whether the last thing added ended without a space: what comes next joins it.
  let joined = false;
  let wordIndex = -1;
  for (const token of tokens) {
    if (token.kind === "word") {
      wordIndex += 1;
      const word = { index: wordIndex, value: token.value, wordTypeId: token.wordTypeId };
      const last = units[units.length - 1];
      if (joined && last && !last.word) units[units.length - 1] = { before: last.before + last.after, after: "", word };
      else if (joined && last?.word) units.push({ before: "", after: "", word }); // two words touching: rare, kept apart
      else units.push({ before: "", after: "", word });
      joined = true;
      continue;
    }
    for (const part of token.value.split(/(\s+)/)) {
      if (part === "") continue;
      if (/^\s+$/.test(part)) {
        joined = false;
        continue;
      }
      const last = units[units.length - 1];
      if (joined && last) last.after += part;
      else units.push({ before: part, after: "" });
      joined = true;
    }
  }
  return units;
}
