import { router } from "expo-router";

import { Button } from "@/components/ui/button";
import { Glyph } from "@/components/ui/glyph";
import { copy } from "@/copy";

// The Import button at the top of every tab: a QR mark and "Import". It opens
// Import, which starts with the camera.
export function ImportButton() {
  return (
    <Button
      accessibilityLabel={copy.learn.importAction}
      icon={(color) => <Glyph color={color} name="qr" />}
      onPress={() => router.push("/import")}
      shape="circle"
    >
      {copy.learn.importLabel}
    </Button>
  );
}
