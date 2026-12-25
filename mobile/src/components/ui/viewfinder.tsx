import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { createStyles } from "@/theme/create-styles";
import { fontWeight, radius, space } from "@/theme/theme";

// The camera's box on Import: dark, rounded, with corner marks showing
// where the QR code goes and a line of text under them. `children` is the
// camera (or nothing, while it isn't allowed); `action` sits under the text
// (the button that asks for the camera). The box stays dark in both themes,
// like a camera's picture, so its colours aren't theme tokens.
const CAMERA_DARK = "#1c1917";
const CAMERA_TEXT = "#f5f5f4";

const useStyles = createStyles(({ colors }) => ({
  root: { height: 320, borderRadius: radius.xl, overflow: "hidden", backgroundColor: CAMERA_DARK, alignItems: "center", justifyContent: "center" },
  target: { width: 190, height: 190 },
  corner: { position: "absolute", width: 36, height: 36, borderColor: colors.streak },
  topLeft: { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 12 },
  topRight: { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 12 },
  bottomLeft: { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 12 },
  bottomRight: { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 12 },
  footer: { position: "absolute", left: space[4], right: space[4], bottom: space[3.5], alignItems: "center", gap: space[2.5] },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: fontWeight.medium, color: CAMERA_TEXT, textAlign: "center" },
}));

export type ViewfinderProps = { caption: string; children?: ReactNode; action?: ReactNode };

export function Viewfinder({ caption, children, action }: ViewfinderProps) {
  const styles = useStyles();
  return (
    <View style={styles.root}>
      {children && <View style={StyleSheet.absoluteFill}>{children}</View>}
      <View pointerEvents="none" style={styles.target}>
        <View style={[styles.corner, styles.topLeft]} />
        <View style={[styles.corner, styles.topRight]} />
        <View style={[styles.corner, styles.bottomLeft]} />
        <View style={[styles.corner, styles.bottomRight]} />
      </View>
      <View style={styles.footer}>
        <Text style={styles.caption}>{caption}</Text>
        {action}
      </View>
    </View>
  );
}
