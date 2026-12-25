import { useTranslation } from "react-i18next";
import { router } from "expo-router";

import { ImportButton } from "@/components/import-button";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Screen } from "@/components/ui/screen";
import { TabHeader } from "@/components/ui/screen-header";

// Programs: sets of courses to take in order. Empty until the phone can
// import programs (the worker already can; the screen comes next).
export default function ProgramsScreen() {
  const { t } = useTranslation();
  return (
    <Screen inTabs header={<TabHeader actions={<ImportButton />} title={t("mobile.tabs.programs")} />}>
      <EmptyState
        action={<Button onPress={() => router.push("/import")}>{t("mobile.programs.importButton")}</Button>}
        description={t("mobile.programs.emptyDescription")}
        title={t("mobile.programs.emptyTitle")}
      />
    </Screen>
  );
}
