import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { fontWeight, radius, space } from "@/theme/theme";

// Words marked in running text (the desktop's WordMarker and Tag, for word
// types): a passage whose words can be tapped, a word highlighted in its
// type's colour, and a chip naming a type in its colour. A word type's colour
// is a hex value or, in older courses, one of the course tag colours
// (`markColor`). Each word is a box of its own (a word nested in one Text
// can't be tapped reliably on Android), wrapping like a sentence, with the
// punctuation around it kept on its line (PassageUnit).
const TAG_COLORS: Record<string, string> = {
  // Tailwind's 300s, the desktop's accent border for a tag colour.
  amber: "#fcd34d",
  emerald: "#6ee7b7",
  rose: "#fda4af",
  sky: "#7dd3fc",
  stone: "#d6d3d1",
  teal: "#5eead4",
};

export function markColor(color: string): string {
  return TAG_COLORS[color] ?? color;
}

const useStyles = createStyles(({ colors }) => ({
  passage: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", columnGap: 6, rowGap: space[2] },
  unit: { flexDirection: "row", alignItems: "flex-end" },
  text: { fontSize: 18, lineHeight: 28, color: colors.foreground },
  // A word to tap: a line under it says so, its type's colour once marked.
  word: { borderBottomWidth: 2, borderBottomColor: withAlpha(colors.mutedForeground, 0.6), paddingHorizontal: 2, minHeight: 32, justifyContent: "flex-end" },
  // Rounded only when highlighted: a rounded underline alone curves up at its ends.
  markedBox: { borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm },
  pressed: { opacity: 0.6 },
  marked: { fontWeight: fontWeight.medium },
  wrong: { borderBottomColor: colors.destructive },
  wrongText: { color: colors.destructive },
  chip: { flexDirection: "row", alignItems: "center", gap: space[1.5], paddingHorizontal: space[2.5], paddingVertical: space[1], borderRadius: radius.full, borderWidth: 2 },
  chipText: { fontSize: 14, fontWeight: fontWeight.medium, color: colors.foreground },
}));

// The passage: its pieces (PassageText, MarkableWord) wrap like a sentence.
export function WordPassage({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.passage}>{children}</View>;
}

// A piece that stays on one line: a word with the punctuation around it.
export function PassageUnit({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.unit}>{children}</View>;
}

export function PassageText({ children }: { children: string }) {
  const styles = useStyles();
  return <Text style={styles.text}>{children}</Text>;
}

export type MarkableWordProps = {
  children: string;
  // The colour of the type it's marked with; none while unmarked.
  color?: string;
  // Marked against the answer after "Show the answer": shown in red.
  wrong?: boolean;
  accessibilityLabel: string;
  onPress?: () => void;
};

export function MarkableWord({ children, color, wrong = false, accessibilityLabel, onPress }: MarkableWordProps) {
  const styles = useStyles();
  const tone = color ? markColor(color) : null;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      disabled={!onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.word,
        tone && styles.markedBox,
        tone && { backgroundColor: withAlpha(tone, 0.85), borderBottomColor: tone },
        wrong && styles.wrong,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.text, tone && styles.marked, wrong && styles.wrongText]}>{children}</Text>
    </Pressable>
  );
}

// A word type's name in its colour, with its sign ("—", "=") when it has one.
export function WordTypeChip({ color, icon, label }: { color: string; icon?: string; label: string }) {
  const styles = useStyles();
  const tone = markColor(color);
  return (
    <View style={[styles.chip, { borderColor: tone, backgroundColor: withAlpha(tone, 0.35) }]}>
      {icon ? <Text style={styles.chipText}>{icon}</Text> : null}
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}
