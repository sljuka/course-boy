import type { ReactNode } from "react";
import { Pressable, type PressableProps, StyleSheet, Text, View } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { type Colors, control, fontWeight, radius, space, useTheme } from "@/theme/theme";

// The desktop's Button (src/components/ui/button.tsx) at finger size: the same
// variant names, and every size at least 44pt tall except `sm`, which is for
// a button inside a row or card that's tall enough around it.

export type ButtonVariant = "default" | "secondary" | "subtle" | "ghost" | "destructive" | "success";
export type ButtonSize = "sm" | "default" | "lg" | "icon" | "icon-sm";

type Look = { background: string; pressed: string; border: string; foreground: string };

function looks(colors: Colors): Record<ButtonVariant, Look> {
  return {
    default: { background: colors.primary, pressed: withAlpha(colors.primary, 0.8), border: "transparent", foreground: colors.primaryForeground },
    secondary: { background: colors.secondary, pressed: colors.border, border: "transparent", foreground: colors.secondaryForeground },
    subtle: { background: colors.background, pressed: colors.secondary, border: colors.border, foreground: colors.mutedForeground },
    ghost: { background: "transparent", pressed: colors.muted, border: "transparent", foreground: colors.foreground },
    destructive: { background: withAlpha(colors.destructive, 0.1), pressed: withAlpha(colors.destructive, 0.2), border: "transparent", foreground: colors.destructive },
    success: { background: withAlpha(colors.success, 0.1), pressed: withAlpha(colors.success, 0.2), border: "transparent", foreground: colors.success },
  };
}

const useStyles = createStyles(() => ({
  base: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[1.5], borderWidth: 1 },
  label: { fontWeight: fontWeight.medium },
  disabled: { opacity: 0.5 },
  circle: { borderRadius: radius.full },
  sm: { height: control.sm, paddingHorizontal: space[3], borderRadius: radius.md },
  default: { height: control.default, paddingHorizontal: space[4], borderRadius: radius.lg },
  lg: { height: control.lg, paddingHorizontal: space[4], borderRadius: radius.lg },
  icon: { width: control.default, height: control.default, borderRadius: radius.lg },
  "icon-sm": { width: control.sm, height: control.sm, borderRadius: radius.md },
  smLabel: { fontSize: 14 },
  defaultLabel: { fontSize: 15 },
}));

export type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: "square" | "circle";
  // The button's text. An icon-only button has none: give it an
  // `accessibilityLabel` instead.
  children?: string;
  // Drawn before the text, in the button's text colour.
  icon?: (color: string) => ReactNode;
  // Layout only (flex, margins, alignSelf).
  style?: PressableProps["style"];
};

export function Button({ variant = "default", size = "default", shape = "square", children, icon, disabled, style, ...props }: ButtonProps) {
  const styles = useStyles();
  const look = looks(useTheme().colors)[variant];
  const labelSize = size === "sm" ? styles.smLabel : styles.defaultLabel;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      style={(state) => [
        styles.base,
        styles[size],
        shape === "circle" && styles.circle,
        { backgroundColor: state.pressed ? look.pressed : look.background, borderColor: look.border },
        disabled && styles.disabled,
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}
    >
      {icon && <View style={iconStyles.icon}>{icon(look.foreground)}</View>}
      {children !== undefined && <Text style={[styles.label, labelSize, { color: look.foreground }]}>{children}</Text>}
    </Pressable>
  );
}

const iconStyles = StyleSheet.create({ icon: { alignItems: "center", justifyContent: "center" } });
