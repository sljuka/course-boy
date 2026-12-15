import { Pressable, Text, View } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { fontWeight, radius, space } from "@/theme/theme";

// The desktop's ChoiceCard (text kind): an answer the student taps. `picked`
// while choosing; after checking, `correct` marks the right answer and
// `wrong` a picked one that isn't. A radio for screen readers; the caller
// passes `multiple` when several can be picked (a checkbox).
const useStyles = createStyles(({ colors }) => ({
  root: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: 56,
    paddingHorizontal: space[3.5],
    paddingVertical: space[3],
    borderWidth: 2,
    borderRadius: radius.xl,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.muted },
  picked: { borderColor: colors.primary, backgroundColor: withAlpha(colors.primary, 0.1) },
  correct: { borderColor: colors.success, backgroundColor: withAlpha(colors.success, 0.1) },
  wrong: { borderColor: colors.destructive, backgroundColor: withAlpha(colors.destructive, 0.05) },
  disabled: { opacity: 0.6 },
  marker: { width: 28, height: 28, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.secondary },
  markerText: { fontSize: 14, fontWeight: fontWeight.semibold, color: colors.mutedForeground },
  label: { flex: 1, fontSize: 16, lineHeight: 22, color: colors.foreground },
}));

export type ChoiceCardProps = {
  label: string;
  // A short marker before the label: "A", "B", …
  marker?: string;
  picked?: boolean;
  correct?: boolean;
  wrong?: boolean;
  multiple?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

export function ChoiceCard({ label, marker, picked = false, correct = false, wrong = false, multiple = false, disabled = false, onPress }: ChoiceCardProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityState={{ checked: picked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.root,
        pressed && styles.pressed,
        picked && styles.picked,
        correct && styles.correct,
        wrong && styles.wrong,
        disabled && !correct && !wrong && styles.disabled,
      ]}
    >
      {marker !== undefined && (
        <View style={styles.marker}>
          <Text style={styles.markerText}>{marker}</Text>
        </View>
      )}
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}
