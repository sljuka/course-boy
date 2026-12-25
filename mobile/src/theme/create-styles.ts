import { useMemo } from "react";
import { type ImageStyle, StyleSheet, type TextStyle, type ViewStyle } from "react-native";

import { type Theme, useTheme } from "./theme";

// Each entry is one style object (React Native no longer exports this type).
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

// Styles that depend on the theme, built once per theme and shared by every
// instance of a component:
//
//   const useStyles = createStyles((t) => ({ root: { backgroundColor: t.colors.card } }));
//   function Card() { const styles = useStyles(); … }
//
// Only components in src/components/ui use it: screens lay out, they don't
// colour (see AGENTS.md, "Design system").
export function createStyles<T extends NamedStyles<T>>(build: (theme: Theme) => T) {
  const cache = new Map<Theme["scheme"], T>();
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(() => {
      let styles = cache.get(theme.scheme);
      if (!styles) {
        styles = StyleSheet.create(build(theme));
        cache.set(theme.scheme, styles);
      }
      return styles;
    }, [theme]);
  };
}
