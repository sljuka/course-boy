import { Children, Fragment, type ReactNode } from "react";
import { Pressable, Text, View, type ViewProps } from "react-native";

import { withAlpha } from "@/lib/color";
import { createStyles } from "@/theme/create-styles";
import { fontWeight, radius, space } from "@/theme/theme";

// Rows in one card with a line between them: a list of courses, a course's
// lessons, settings. Each row is a ListRow.
const useStyles = createStyles(({ colors }) => ({
  group: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: withAlpha(colors.foreground, 0.1),
    overflow: "hidden",
  },
  divider: { height: 1, backgroundColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[3.5], paddingVertical: space[3], minHeight: 48 },
  pressed: { backgroundColor: colors.muted },
  selected: { backgroundColor: withAlpha(colors.primary, 0.1) },
  body: { flex: 1, minWidth: 0, gap: space[0.5] },
  title: { fontSize: 15, lineHeight: 20, fontWeight: fontWeight.medium, color: colors.foreground },
  description: { fontSize: 13, lineHeight: 18, color: colors.mutedForeground },
  chevron: { fontSize: 22, lineHeight: 22, color: colors.mutedForeground },
}));

export function ListGroup({ children, style, ...props }: ViewProps) {
  const styles = useStyles();
  const rows = Children.toArray(children);
  return (
    <View style={[styles.group, style]} {...props}>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 && <View style={styles.divider} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export type ListRowProps = {
  title: string;
  description?: string;
  // Before the text: a course's cover, a status icon.
  leading?: ReactNode;
  // After the text: a badge, a count, a small button. A row with `onPress`
  // and nothing here gets a chevron.
  trailing?: ReactNode;
  // The current one (the lesson you're on).
  selected?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

export function ListRow({ title, description, leading, trailing, selected = false, onPress, accessibilityLabel }: ListRowProps) {
  const styles = useStyles();
  const content = (
    <>
      {leading}
      <View style={styles.body}>
        <Text numberOfLines={2} style={styles.title}>
          {title}
        </Text>
        {description !== undefined && (
          <Text numberOfLines={1} style={styles.description}>
            {description}
          </Text>
        )}
      </View>
      {trailing ?? (onPress && <Text style={styles.chevron}>›</Text>)}
    </>
  );
  if (!onPress) return <View style={[styles.row, selected && styles.selected]}>{content}</View>;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}
