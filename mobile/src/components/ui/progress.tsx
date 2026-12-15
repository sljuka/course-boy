import { View } from "react-native";

import { createStyles } from "@/theme/create-styles";
import { radius } from "@/theme/theme";

// The desktop's Progress: a rounded track with a filled part. `value` is a
// percentage (0–100), like the desktop's.
const useStyles = createStyles(({ colors }) => ({
  track: { width: "100%", overflow: "hidden", borderRadius: radius.full, backgroundColor: colors.muted },
  default: { height: 8 },
  sm: { height: 4 },
  indicator: { height: "100%", borderRadius: radius.full },
  primary: { backgroundColor: colors.primary },
  success: { backgroundColor: colors.success },
  warning: { backgroundColor: colors.warning },
}));

export type ProgressProps = {
  value: number;
  tone?: "primary" | "success" | "warning";
  size?: "default" | "sm";
  // What the bar measures, for screen readers ("Course progress").
  accessibilityLabel?: string;
};

export function Progress({ value, tone = "primary", size = "default", accessibilityLabel }: ProgressProps) {
  const styles = useStyles();
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      style={[styles.track, styles[size]]}
    >
      <View style={[styles.indicator, styles[tone], { width: `${clamped}%` }]} />
    </View>
  );
}
