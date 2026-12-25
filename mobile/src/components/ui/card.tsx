import { View, type ViewProps } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { radius, space } from "@/theme/theme";

// The desktop's Card: a white panel with a faint ring (`ring-foreground/10`)
// on the frame's grey. `padding="none"` for a card whose rows reach its edges
// (ListGroup does that itself).
const useStyles = createStyles(({ colors }) => ({
  root: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: withAlpha(colors.foreground, 0.1),
    overflow: "hidden",
  },
  default: { padding: space[4], gap: space[3] },
  sm: { padding: space[3], gap: space[2] },
  none: {},
}));

export type CardProps = ViewProps & {
  padding?: "default" | "sm" | "none";
};

export function Card({ padding = "default", style, ...props }: CardProps) {
  const styles = useStyles();
  return <View style={[styles.root, styles[padding], style]} {...props} />;
}
