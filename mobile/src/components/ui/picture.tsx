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
const MAX_HEIGHT = 320;

const useStyles = createStyles(({ colors }) => ({
  root: { width: "100%", alignItems: "center", borderRadius: radius.xl, overflow: "hidden", backgroundColor: colors.muted },
}));

export function Picture({ uri, alt }: { uri: string; alt?: string }) {
  const styles = useStyles();
  const isSvg = /\.svg$/i.test(decodeURI(uri));
  const hidden = alt === undefined;
  return (
    <View accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? "no-hide-descendants" : "auto"} style={styles.root}>
      {isSvg ? <SvgPicture alt={alt} uri={uri} /> : <RasterPicture alt={alt} uri={uri} />}
    </View>
  );
}

// The picture's box: the frame's width, its aspect ratio, capped in height.
function box(aspectRatio: number) {
  return { width: "100%", maxWidth: MAX_HEIGHT * aspectRatio, aspectRatio } as const;
}

function RasterPicture({ uri, alt }: { uri: string; alt?: string }) {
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
      style={box(aspectRatio)}
    />
  );
}

function SvgPicture({ uri, alt }: { uri: string; alt?: string }) {
  const loaded = useLoaded(() => readSvgPicture(uri), [uri]);
  const picture = loaded.status === "done" ? loaded.value : null;
  return (
    <View accessibilityLabel={alt} accessibilityRole={alt !== undefined ? "image" : undefined} accessible={alt !== undefined} style={box(picture?.aspectRatio ?? 4 / 3)}>
      {picture && <SvgXml height="100%" width="100%" xml={picture.xml} />}
    </View>
  );
}
