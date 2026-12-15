import { ImportButton } from "@/components/import-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Screen } from "@/components/ui/screen";
import { TabHeader } from "@/components/ui/screen-header";
import { copy } from "@/copy";

// Channels: the teachers' pages you follow. Empty until following lands.
export default function ChannelsScreen() {
  return (
    <Screen inTabs header={<TabHeader actions={<ImportButton />} title={copy.tabs.channels} />}>
      <EmptyState description={copy.channels.emptyDescription} title={copy.channels.emptyTitle} />
    </Screen>
  );
}
