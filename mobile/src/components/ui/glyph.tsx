import { View } from "react-native";

import { createStyles } from "@/theme/create-styles";

// The few marks the app needs (back, close, add, a check), drawn with views
// so they need no icon package. Stand-ins until the app gets an icon set
// (react-native-svg with the desktop's lucide icons).
export type GlyphName = "back" | "close" | "plus" | "check" | "chevron";

const useStyles = createStyles(() => ({
  box: { width: 20, height: 20, alignItems: "center", justifyContent: "center" },
  bar: { position: "absolute", width: 16, height: 2, borderRadius: 1 },
  vertical: { transform: [{ rotate: "90deg" }] },
  slash: { transform: [{ rotate: "45deg" }] },
  backslash: { transform: [{ rotate: "-45deg" }] },
  // Two sides of a square, turned: a chevron.
  corner: { width: 10, height: 10, borderLeftWidth: 2, borderBottomWidth: 2 },
  pointLeft: { transform: [{ translateX: 2 }, { rotate: "45deg" }] },
  pointRight: { transform: [{ translateX: -2 }, { rotate: "-135deg" }] },
  tick: { width: 12, height: 7, borderLeftWidth: 2, borderBottomWidth: 2, transform: [{ translateY: -2 }, { rotate: "-45deg" }] },
}));

export function Glyph({ name, color }: { name: GlyphName; color: string }) {
  const styles = useStyles();
  const bar = [styles.bar, { backgroundColor: color }];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.box}>
      {name === "plus" && (
        <>
          <View style={bar} />
          <View style={[bar, styles.vertical]} />
        </>
      )}
      {name === "close" && (
        <>
          <View style={[bar, styles.slash]} />
          <View style={[bar, styles.backslash]} />
        </>
      )}
      {name === "back" && <View style={[styles.corner, styles.pointLeft, { borderColor: color }]} />}
      {name === "chevron" && <View style={[styles.corner, styles.pointRight, { borderColor: color }]} />}
      {name === "check" && <View style={[styles.tick, { borderColor: color }]} />}
    </View>
  );
}
