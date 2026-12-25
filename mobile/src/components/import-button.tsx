import { useTranslation } from "react-i18next";
import { router } from "expo-router";

import { Button } from "@/components/ui/button";
import { Glyph } from "@/components/ui/glyph";

// The Import button at the top of every tab: a QR mark and "Import". It opens
// Import, which starts with the camera.
export function ImportButton() {
  const { t } = useTranslation();
  return (
    <Button
      accessibilityLabel={t("mobile.learn.importAction")}
      icon={(color) => <Glyph color={color} name="qr" />}
      onPress={() => router.push("/import")}
      shape="circle"
    >
      {t("mobile.learn.importLabel")}
    </Button>
  );
}
