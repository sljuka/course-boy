import { useTranslation } from "react-i18next";
import { router } from "expo-router";

import { UiPreview } from "@/components/ui-preview";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/screen-header";

// Every primitive and variant, to check them on a phone. Development builds
// only: Learn shows its button when __DEV__.
export default function UiKitScreen() {
  const { t } = useTranslation();
  return (
    <Screen header={<StackHeader leave="back" leaveLabel={t("mobile.uiKit.back")} onLeave={() => router.back()} title={t("mobile.uiKit.title")} />}>
      <UiPreview />
    </Screen>
  );
}
