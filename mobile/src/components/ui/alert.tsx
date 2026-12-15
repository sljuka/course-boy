import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { type Colors, fontWeight, radius, space, useTheme } from "@/theme/theme";

// The desktop's Alert: a message in a tinted box ("A newer version is
// available."), with an optional action (a small Button) at its end.
export type AlertVariant = "default" | "destructive" | "success" | "warning" | "info";

type Look = { background: string; border: string; foreground: string };

function looks(colors: Colors): Record<AlertVariant, Look> {
  const tinted = (color: string): Look => ({ background: withAlpha(color, 0.1), border: withAlpha(color, 0.3), foreground: color });
  return {
    default: { background: colors.card, border: colors.border, foreground: colors.cardForeground },
    destructive: { ...tinted(colors.destructive), background: colors.card },
    success: tinted(colors.success),
    warning: tinted(colors.warning),
    info: tinted(colors.info),
  };
}

const useStyles = createStyles(() => ({
  root: { flexDirection: "row", alignItems: "center", gap: space[2.5], borderWidth: 1, borderRadius: radius.lg, paddingVertical: space[2.5], paddingHorizontal: space[3] },
  body: { flex: 1, gap: space[0.5] },
  title: { fontSize: 15, lineHeight: 20, fontWeight: fontWeight.semibold },
  description: { fontSize: 14, lineHeight: 20 },
}));

export type AlertProps = {
  variant?: AlertVariant;
  title?: string;
  children?: string;
  action?: ReactNode;
};

export function Alert({ variant = "default", title, children, action }: AlertProps) {
  const styles = useStyles();
  const look = looks(useTheme().colors)[variant];
  return (
    <View accessibilityRole="alert" style={[styles.root, { backgroundColor: look.background, borderColor: look.border }]}>
      <View style={styles.body}>
        {title !== undefined && <Text style={[styles.title, { color: look.foreground }]}>{title}</Text>}
        {children !== undefined && <Text style={[styles.description, { color: look.foreground }]}>{children}</Text>}
      </View>
      {action}
    </View>
  );
}
