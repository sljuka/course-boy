import type { ReactNode } from "react";
import { Platform, ScrollView, StatusBar, View } from "react-native";

import { createStyles } from "@/theme/create-styles";
import { space } from "@/theme/theme";

// A screen: the app's frame colour (the desktop's sidebar grey) behind a
// scrolling column of content, cards on top of it.
//
// For now it keeps clear of the status bar with Android's StatusBar height.
// When navigation arrives (Expo Router), this takes its insets from
// react-native-safe-area-context instead, top and bottom, on both platforms.
const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.sidebar },
  content: { padding: space[4], gap: space[4] },
}));

const topInset = Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 48;

export type ScreenProps = {
  // Fixed above the scrolling content: the screen's title row.
  header?: ReactNode;
  children: ReactNode;
};

export function Screen({ header, children }: ScreenProps) {
  const styles = useStyles();
  return (
    <View style={[styles.root, { paddingTop: topInset }]}>
      {header}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}
