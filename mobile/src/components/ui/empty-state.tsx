import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { createStyles } from "@/theme/create-styles";
import { fontWeight, space } from "@/theme/theme";

// What a list shows when it has nothing yet: a title, a line saying what
// belongs here, and the action that adds the first one.
const useStyles = createStyles(({ colors }) => ({
  root: { alignItems: "center", gap: space[2], paddingVertical: space[8], paddingHorizontal: space[6] },
  title: { fontSize: 17, lineHeight: 22, fontWeight: fontWeight.semibold, color: colors.foreground, textAlign: "center" },
  description: { fontSize: 15, lineHeight: 21, color: colors.mutedForeground, textAlign: "center" },
  action: { marginTop: space[3], alignSelf: "stretch" },
}));

export type EmptyStateProps = { title: string; description?: string; action?: ReactNode };

export function EmptyState({ title, description, action }: EmptyStateProps) {
  const styles = useStyles();
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{title}</Text>
      {description !== undefined && <Text style={styles.description}>{description}</Text>}
      {action && <View style={styles.action}>{action}</View>}
    </View>
  );
}
