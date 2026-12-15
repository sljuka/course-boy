import { router } from "expo-router";

import { Button } from "@/components/ui/button";
import { Glyph } from "@/components/ui/glyph";
import { copy } from "@/copy";

// The round + at the top of every tab: opens Import.
export function ImportButton() {
  return (
    <Button
      accessibilityLabel={copy.learn.importAction}
      icon={(color) => <Glyph color={color} name="plus" />}
      onPress={() => router.push("/import")}
      shape="circle"
      size="icon"
    />
  );
}
