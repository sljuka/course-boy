import type { ComponentRef, Ref } from "react";
import { Text, TextInput, type TextInputProps, View } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { fontWeight, radius, useTheme } from "@/theme/theme";

// Written addition and subtraction on squared paper (the desktop's
// ColumnSumCell): cells of one width, a digit or sign in each, boxes to write
// the answer's digits in, smaller ones for carries, and the line under the
// numbers. The caller sets the cell width (`width`) to fit the screen.
const useStyles = createStyles(({ colors }) => ({
  cell: { alignItems: "center", justifyContent: "center" },
  digit: { fontSize: 24, lineHeight: 32, fontWeight: fontWeight.medium, color: colors.foreground, fontVariant: ["tabular-nums"] },
  box: {
    borderWidth: 2,
    borderColor: colors.input,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    color: colors.foreground,
    textAlign: "center",
    padding: 0,
    fontVariant: ["tabular-nums"],
  },
  digitBox: { height: 48, fontSize: 24, fontWeight: fontWeight.medium },
  carryBox: { height: 30, fontSize: 15, borderWidth: 1 },
  wrong: { borderColor: colors.destructive, backgroundColor: withAlpha(colors.destructive, 0.05) },
  correct: { borderColor: colors.success, backgroundColor: withAlpha(colors.success, 0.1) },
  rule: { height: 2, backgroundColor: colors.foreground },
}));

// A digit, a sign or nothing, in a cell `width` wide.
export function ColumnCell({ children, width }: { children?: string; width: number }) {
  const styles = useStyles();
  return (
    <View style={[styles.cell, { width }]}>
      <Text style={styles.digit}>{children ?? " "}</Text>
    </View>
  );
}

export type ColumnBoxHandle = ComponentRef<typeof TextInput>;

export type ColumnBoxProps = Omit<TextInputProps, "style" | "placeholderTextColor" | "ref"> & {
  ref?: Ref<ColumnBoxHandle>;
  width: number;
  size?: "digit" | "carry";
  wrong?: boolean;
  correct?: boolean;
};

// One box to write a digit in: the answer's (`digit`) or a carry (`carry`).
export function ColumnBox({ ref, width, size = "digit", wrong = false, correct = false, ...props }: ColumnBoxProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.cell, { width }]}>
      <TextInput
        inputMode="numeric"
        maxLength={1}
        placeholderTextColor={colors.mutedForeground}
        ref={ref}
        selectTextOnFocus
        style={[styles.box, size === "digit" ? styles.digitBox : styles.carryBox, { width: width - 6 }, wrong && styles.wrong, correct && styles.correct]}
        {...props}
      />
    </View>
  );
}

// The line between the numbers and the answer.
export function ColumnRule() {
  const styles = useStyles();
  return <View style={styles.rule} />;
}
