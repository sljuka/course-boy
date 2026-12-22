import { Image, View } from "react-native";

import { createStyles } from "@/theme/create-styles";
import { radius } from "@/theme/theme";

// A course's picture (a question's image) at the screen's width, in its own
// proportions, with the card's rounded corners. `alt` for screen readers;
// a decorative picture has none and is skipped by them.
const useStyles = createStyles(({ colors }) => ({
  root: { width: "100%", borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.muted },
  image: { width: "100%", aspectRatio: 4 / 3 },
}));

export function Picture({ uri, alt }: { uri: string; alt?: string }) {
  const styles = useStyles();
  return (
    <View accessibilityElementsHidden={alt === undefined} importantForAccessibility={alt === undefined ? "no-hide-descendants" : "auto"} style={styles.root}>
      <Image accessibilityLabel={alt} accessible={alt !== undefined} resizeMode="contain" source={{ uri }} style={styles.image} />
    </View>
  );
}
