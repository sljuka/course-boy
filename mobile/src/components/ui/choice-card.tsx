import { Children, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { PictureImage } from "@/components/ui/picture";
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
  // A picture card stacks its marker over the picture, so it fits a grid.
  pictureRoot: { flexDirection: "column", alignItems: "stretch", gap: space[1.5], paddingHorizontal: space[2], paddingVertical: space[2] },
  pictureMarker: { alignSelf: "flex-start" },
  pairMarkerText: { color: "#ffffff" },
  picture: { alignItems: "center", borderRadius: radius.md, overflow: "hidden" },
}));

// A picture in a card: big enough to tell pictures apart, small enough that
// several cards fit on the screen, three to a row (CardGrid).
const PICTURE_HEIGHT = 96;

// Cards three to a row, all the same width (three of 31% plus the two gaps
// fit a phone's width): items that are pictures, which need less width than
// text and would otherwise push what comes after them off the screen.
export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2.5] }}>
      {Children.map(children, (child) => (
        <View style={{ width: "31%" }}>{child}</View>
      ))}
    </View>
  );
}

// Paired items share a colour (and a number, for those who can't tell the
// colours apart), told apart from the next pair's: the desktop's pair tones
// (Tailwind's sky, violet, emerald, fuchsia, lime, indigo, teal, yellow),
// the border at 500 and the number at 600/700. None is orange or red: those
// are a picked item (primary) and a wrong one (destructive).
const PAIR_TONES = [
  { border: "#0ea5e9", badge: "#0284c7" },
  { border: "#8b5cf6", badge: "#7c3aed" },
  { border: "#10b981", badge: "#059669" },
  { border: "#d946ef", badge: "#c026d3" },
  { border: "#84cc16", badge: "#4d7c0f" },
  { border: "#6366f1", badge: "#4f46e5" },
  { border: "#14b8a6", badge: "#0d9488" },
  { border: "#eab308", badge: "#a16207" },
];

export type ChoiceCardProps = {
  // Matched with another card (match pairs): the pair's index, for its colour.
  pair?: number | null;
  // With a picture, the label isn't shown: it's the picture's description
  // for screen readers (an item that is a picture, as on the desktop).
  label: string;
  pictureUri?: string;
  // A short marker before the label: "A", "B", …
  marker?: string;
  picked?: boolean;
  correct?: boolean;
  wrong?: boolean;
  multiple?: boolean;
  disabled?: boolean;
  onPress?: () => void;
};

export function ChoiceCard({ label, pictureUri, marker, pair, picked = false, correct = false, wrong = false, multiple = false, disabled = false, onPress }: ChoiceCardProps) {
  const styles = useStyles();
  const tone = pair !== undefined && pair !== null ? PAIR_TONES[pair % PAIR_TONES.length] : null;
  // A pair's colour unless the card is picked or marked by a check.
  const paired = tone && !picked && !correct && !wrong ? tone : null;
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityState={{ checked: picked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.root,
        pictureUri !== undefined && styles.pictureRoot,
        pressed && styles.pressed,
        picked && styles.picked,
        correct && styles.correct,
        wrong && styles.wrong,
        paired && { borderColor: paired.border, backgroundColor: withAlpha(paired.border, 0.1) },
        disabled && !correct && !wrong && styles.disabled,
      ]}
    >
      {marker !== undefined && (
        <View style={[styles.marker, pictureUri !== undefined && styles.pictureMarker, tone && { backgroundColor: tone.badge }]}>
          <Text style={[styles.markerText, tone && styles.pairMarkerText]}>{marker}</Text>
        </View>
      )}
      {pictureUri ? (
        <View style={styles.picture}>
          <PictureImage maxHeight={PICTURE_HEIGHT} uri={pictureUri} />
        </View>
      ) : (
        <Text style={styles.label}>{label}</Text>
      )}
    </Pressable>
  );
}
