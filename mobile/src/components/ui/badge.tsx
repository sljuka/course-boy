import { Text, View } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { type Colors, fontWeight, radius, space, useTheme } from "@/theme/theme";

// The desktop's Badge: a short status on a row or card ("Update",
// "Finished"). Same variant names; the tinted ones are a tenth of their
// colour, with a third of it for the border.
export type BadgeVariant = "default" | "secondary" | "outline" | "destructive" | "success" | "warning" | "info";

type Look = { background: string; border: string; foreground: string };

function looks(colors: Colors): Record<BadgeVariant, Look> {
  const tinted = (color: string): Look => ({ background: withAlpha(color, 0.1), border: withAlpha(color, 0.3), foreground: color });
  return {
    default: { background: colors.primary, border: "transparent", foreground: colors.primaryForeground },
    secondary: { background: colors.secondary, border: "transparent", foreground: colors.secondaryForeground },
    outline: { background: "transparent", border: colors.border, foreground: colors.foreground },
    destructive: tinted(colors.destructive),
    success: tinted(colors.success),
    warning: tinted(colors.warning),
    info: tinted(colors.info),
  };
}

const useStyles = createStyles(() => ({
  root: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", height: 22, paddingHorizontal: space[2], borderWidth: 1, borderRadius: radius.full },
  text: { fontSize: 12, lineHeight: 16, fontWeight: fontWeight.medium },
}));

export type BadgeProps = {
  variant?: BadgeVariant;
  children: string;
};

export function Badge({ variant = "default", children }: BadgeProps) {
  const styles = useStyles();
  const look = looks(useTheme().colors)[variant];
  return (
    <View style={[styles.root, { backgroundColor: look.background, borderColor: look.border }]}>
      <Text style={[styles.text, { color: look.foreground }]}>{children}</Text>
    </View>
  );
}
