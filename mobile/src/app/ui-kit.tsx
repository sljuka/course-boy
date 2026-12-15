import { router } from "expo-router";

import { UiPreview } from "@/components/ui-preview";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/screen-header";
import { copy } from "@/copy";

// Every primitive and variant, to check them on a phone. Development builds
// only: Learn shows its button when __DEV__.
export default function UiKitScreen() {
  return (
    <Screen header={<StackHeader leave="back" leaveLabel={copy.uiKit.back} onLeave={() => router.back()} title={copy.uiKit.title} />}>
      <UiPreview />
    </Screen>
  );
}
