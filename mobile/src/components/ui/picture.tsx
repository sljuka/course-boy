import { useState } from "react";
import { Image, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { readSvgPicture } from "@/lib/svg-picture";
import { useLoaded } from "@/lib/use-loaded";
import { createStyles } from "@/theme/create-styles";
import { radius } from "@/theme/theme";

// A course's picture (a question's image), like the desktop's MediaFrame:
// across the screen's width in its own proportions (a small one scaled up,
// so every question's picture reads alike), at most `MAX_HEIGHT` tall, in a
// rounded frame. PNG, JPEG and the like through Image; SVG drawn by
// react-native-svg, which Image can't do on Android. `alt` for screen
// readers; a decorative picture has none and is skipped by them.
// `PictureImage` is the picture alone, for a card that shows one (ChoiceCard).
const MAX_HEIGHT = 320;

const useStyles = createStyles(({ colors }) => ({
  root: { width: "100%", alignItems: "center", borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.muted },
}));

export function Picture({ uri, alt }: { uri: string; alt?: string }) {
  const styles = useStyles();
  const hidden = alt === undefined;
  return (
    <View accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? "no-hide-descendants" : "auto"} style={styles.root}>
      <PictureImage alt={alt} maxHeight={MAX_HEIGHT} uri={uri} />
    </View>
  );
}

// The picture alone, as wide as its parent allows and at most `maxHeight` tall.
export function PictureImage({ uri, alt, maxHeight }: { uri: string; alt?: string; maxHeight: number }) {
  return /\.svg$/i.test(decodeURI(uri)) ? <SvgPicture alt={alt} maxHeight={maxHeight} uri={uri} /> : <RasterPicture alt={alt} maxHeight={maxHeight} uri={uri} />;
}

// The picture's box: its parent's width, its aspect ratio, capped in height.
// Both caps are needed: React Native works out the height from the full
// width before `maxWidth` narrows it, which left a square picture as tall as
// the screen is wide.
function box(aspectRatio: number, maxHeight: number) {
  return { width: "100%", maxWidth: maxHeight * aspectRatio, maxHeight, aspectRatio } as const;
}

function RasterPicture({ uri, alt, maxHeight }: { uri: string; alt?: string; maxHeight: number }) {
  // 4:3 until the picture says its own size.
  const [aspectRatio, setAspectRatio] = useState(4 / 3);
  return (
    <Image
      accessibilityLabel={alt}
      accessible={alt !== undefined}
      onLoad={({ nativeEvent }) => {
        const { width, height } = nativeEvent.source;
        if (width > 0 && height > 0) setAspectRatio(width / height);
      }}
      resizeMode="contain"
      source={{ uri }}
      style={box(aspectRatio, maxHeight)}
    />
  );
}

function SvgPicture({ uri, alt, maxHeight }: { uri: string; alt?: string; maxHeight: number }) {
  const loaded = useLoaded(() => readSvgPicture(uri), [uri]);
  const picture = loaded.status === "done" ? loaded.value : null;
  return (
    <View accessibilityLabel={alt} accessibilityRole={alt !== undefined ? "image" : undefined} accessible={alt !== undefined} style={box(picture?.aspectRatio ?? 4 / 3, maxHeight)}>
      {picture && <SvgXml height="100%" width="100%" xml={picture.xml} />}
    </View>
  );
}
