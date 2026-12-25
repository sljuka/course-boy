import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useWindowDimensions, View } from "react-native";
import {
  columnCarries,
  columnCount,
  columnResult,
  decodeColumnAnswer,
  digitsOf,
  encodeColumnAnswer,
} from "@znamo/course/exercise-kinds/column-arithmetic";

import { ColumnBox, type ColumnBoxHandle, ColumnCell, ColumnRule } from "@/components/ui/column-sum";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import type { ExerciseInputProps } from "./types";

const SIGNS = { add: "+", subtract: "−" } as const;

// The numbers stacked by place value, a sign before the last, the line, and a
// box per column for the answer, with a small carry box over every column but
// the ones. Columns run from the right (column 0: the ones), as the answer is
// written: typing a digit moves to the next column on the left. Marked after
// a check: `parts` are the answer's columns, then the carries.
export function ColumnArithmeticInput({ exercise, instance, answer, onAnswer, locked, showSolution, parts }: ExerciseInputProps<"column-arithmetic">) {
  const { t } = useTranslation();
  const { width: screenWidth } = useWindowDimensions();
  const operands = instance.kind === "column-arithmetic" ? instance.operands : [];
  const count = columnCount(exercise.operation, operands);
  const written = decodeColumnAnswer(answer, count);
  const digitRefs = useRef<(ColumnBoxHandle | null)[]>([]);

  // The sign's column plus one per digit, at most 48 wide, within the screen's padding.
  const cell = Math.min(48, Math.floor((screenWidth - space[4] * 2) / (count + 1)));
  // Left to right on screen: the highest column first.
  const columns = Array.from({ length: count }, (_, at) => count - 1 - at);

  const solutionDigits = digitsOf(columnResult(exercise.operation, operands));
  const solutionCarries = columnCarries(exercise.operation, operands);
  const shown = (row: "digits" | "carries", column: number) => {
    if (!showSolution) return written[row][column] ?? "";
    if (row === "digits") return column < solutionDigits.length ? String(solutionDigits[column]) : "";
    return solutionCarries[column] ? String(solutionCarries[column]) : "";
  };

  const write = (row: "digits" | "carries", column: number, typed: string) => {
    const digit = typed.replace(/\D/g, "").slice(-1);
    onAnswer(encodeColumnAnswer({ ...written, [row]: written[row].map((value, at) => (at === column ? digit : value)) }));
    if (row === "digits" && digit && column < count - 1) digitRefs.current[column + 1]?.focus();
  };

  const digitWrong = (column: number) => parts?.[column] === false;
  const carryWrong = (column: number) => exercise.gradeCarries && parts?.[count + column] === false;

  return (
    <View style={{ gap: space[2], alignItems: "center" }}>
      <View style={{ gap: space[1] }}>
        <View style={{ flexDirection: "row" }}>
          <ColumnCell width={cell} />
          {columns.map((column) =>
            column === 0 ? (
              <ColumnCell key={column} width={cell} />
            ) : (
              <ColumnBox
                accessibilityLabel={t("mobile.test.carryLabel", { number: column + 1 })}
                correct={showSolution}
                editable={!locked}
                key={column}
                onChangeText={(text) => write("carries", column, text)}
                size="carry"
                value={shown("carries", column)}
                width={cell}
                wrong={!showSolution && carryWrong(column)}
              />
            ),
          )}
        </View>
        {operands.map((operand, row) => {
          const digits = digitsOf(operand);
          return (
            <View key={row} style={{ flexDirection: "row" }}>
              <ColumnCell width={cell}>{row === operands.length - 1 ? SIGNS[exercise.operation] : undefined}</ColumnCell>
              {columns.map((column) => (
                <ColumnCell key={column} width={cell}>
                  {column < digits.length ? String(digits[column]) : undefined}
                </ColumnCell>
              ))}
            </View>
          );
        })}
        <ColumnRule />
        <View style={{ flexDirection: "row" }}>
          <ColumnCell width={cell} />
          {columns.map((column) => (
            <ColumnBox
              accessibilityLabel={t("mobile.test.digitLabel", { number: column + 1 })}
              autoFocus={!locked && column === 0}
              correct={showSolution}
              editable={!locked}
              key={column}
              onChangeText={(text) => write("digits", column, text)}
              ref={(input) => {
                digitRefs.current[column] = input;
              }}
              value={shown("digits", column)}
              width={cell}
              wrong={!showSolution && digitWrong(column)}
            />
          ))}
        </View>
      </View>
      <Text variant="caption">{t("mobile.test.columnHelp")}</Text>
    </View>
  );
}
