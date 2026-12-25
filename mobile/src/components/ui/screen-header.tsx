import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { Glyph } from "@/components/ui/glyph";
import { createStyles } from "@/theme/create-styles";
import { control, fontWeight, radius, space, useTheme } from "@/theme/theme";

// The top of a screen.
// - TabHeader: a tab's big title, with its actions (the + that opens Import).
// - StackHeader: a screen opened from another, with a back or close button,
//   an optional title and subtitle, and actions at the end.
const useStyles = createStyles(({ colors }) => ({
  tab: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[2] },
  tabTitle: { fontSize: 28, lineHeight: 34, fontWeight: fontWeight.bold, letterSpacing: -0.5, color: colors.foreground },
  stack: { flexDirection: "row", alignItems: "center", gap: space[1], paddingHorizontal: space[2], paddingVertical: space[1], minHeight: control.lg },
  stackText: { flex: 1, minWidth: 0 },
  stackTitle: { fontSize: 15, lineHeight: 20, fontWeight: fontWeight.semibold, color: colors.foreground },
  stackSubtitle: { fontSize: 12, lineHeight: 16, color: colors.mutedForeground },
  actions: { flexDirection: "row", alignItems: "center", gap: space[2] },
  navButton: { width: control.default, height: control.default, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  navPressed: { backgroundColor: colors.muted },
}));

export function TabHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.tab}>
      <Text accessibilityRole="header" style={styles.tabTitle}>
        {title}
      </Text>
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  );
}

export type StackHeaderProps = {
  // "back" returns to the screen before; "close" leaves a task (Import, a lesson).
  leave: "back" | "close";
  leaveLabel: string;
  onLeave: () => void;
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
};

export function StackHeader({ leave, leaveLabel, onLeave, title, subtitle, actions }: StackHeaderProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.stack}>
      <Pressable
        accessibilityLabel={leaveLabel}
        accessibilityRole="button"
        onPress={onLeave}
        style={({ pressed }) => [styles.navButton, pressed && styles.navPressed]}
      >
        <Glyph color={colors.foreground} name={leave} />
      </Pressable>
      <View style={styles.stackText}>
        {subtitle !== undefined && (
          <Text numberOfLines={1} style={styles.stackSubtitle}>
            {subtitle}
          </Text>
        )}
        {title !== undefined && (
          <Text accessibilityRole="header" numberOfLines={1} style={styles.stackTitle}>
            {title}
          </Text>
        )}
      </View>
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  );
}
