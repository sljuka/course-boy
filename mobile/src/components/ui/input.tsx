import { TextInput, type TextInputProps } from "react-native";

import { createStyles } from "@/theme/create-styles";
import { control, radius, space, useTheme } from "@/theme/theme";

// The desktop's Input at finger size: one line of text, 44pt tall.
const useStyles = createStyles(({ colors }) => ({
  root: {
    height: control.default,
    paddingHorizontal: space[3],
    borderWidth: 1,
    borderColor: colors.input,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
    color: colors.foreground,
    fontSize: 15,
  },
}));

export type InputProps = Omit<TextInputProps, "placeholderTextColor">;

export function Input({ style, ...props }: InputProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  return <TextInput placeholderTextColor={colors.mutedForeground} style={[styles.root, style]} {...props} />;
}
