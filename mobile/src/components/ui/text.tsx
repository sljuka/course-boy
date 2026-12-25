import { Text as NativeText, type TextProps as NativeTextProps } from "react-native";

import { createStyles } from "@/theme/create-styles";
import { fontWeight } from "@/theme/theme";

// All text in the app. The web inherits type from CSS; React Native doesn't,
// so each piece of text names its role (`variant`) and, if not the default,
// its colour (`tone`).
const useStyles = createStyles(({ colors }) => ({
  // Variants: the type scale.
  title: { fontSize: 28, lineHeight: 34, fontWeight: fontWeight.bold, letterSpacing: -0.5 },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: fontWeight.semibold },
  body: { fontSize: 15, lineHeight: 21 },
  // A lesson's own text: larger, with room between lines for reading.
  lesson: { fontSize: 17, lineHeight: 27 },
  caption: { fontSize: 13, lineHeight: 18 },
  // A small heading above a group (the desktop's Eyebrow).
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: fontWeight.semibold, letterSpacing: 0.7, textTransform: "uppercase" },
  // Tones.
  default: { color: colors.foreground },
  muted: { color: colors.mutedForeground },
  primary: { color: colors.primary },
  success: { color: colors.success },
  warning: { color: colors.warning },
  destructive: { color: colors.destructive },
  // Weights, for a word or a line that needs it.
  medium: { fontWeight: fontWeight.medium },
  semibold: { fontWeight: fontWeight.semibold },
}));

export type TextVariant = "title" | "heading" | "body" | "lesson" | "caption" | "eyebrow";
export type TextTone = "default" | "muted" | "primary" | "success" | "warning" | "destructive";

export type TextProps = Omit<NativeTextProps, "style"> & {
  variant?: TextVariant;
  tone?: TextTone;
  weight?: "medium" | "semibold";
  // Layout only (margins, flex, alignment): the look comes from the variants.
  style?: NativeTextProps["style"];
};

export function Text({ variant = "body", tone, weight, style, ...props }: TextProps) {
  const styles = useStyles();
  // An eyebrow or caption is muted unless told otherwise; the rest are default.
  const resolvedTone = tone ?? (variant === "eyebrow" || variant === "caption" ? "muted" : "default");
  return (
    <NativeText
      accessibilityRole={variant === "title" || variant === "heading" ? "header" : undefined}
      style={[styles[variant], styles[resolvedTone], weight && styles[weight], style]}
      {...props}
    />
  );
}
