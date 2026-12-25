import { useTranslation } from "react-i18next";
import { ImportButton } from "@/components/import-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Screen } from "@/components/ui/screen";
import { TabHeader } from "@/components/ui/screen-header";

// Channels: the teachers' pages you follow. Empty until following lands.
export default function ChannelsScreen() {
  const { t } = useTranslation();
  return (
    <Screen inTabs header={<TabHeader actions={<ImportButton />} title={t("mobile.tabs.channels")} />}>
      <EmptyState description={t("mobile.channels.emptyDescription")} title={t("mobile.channels.emptyTitle")} />
    </Screen>
  );
}
