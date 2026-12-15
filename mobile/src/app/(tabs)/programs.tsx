import { router } from "expo-router";

import { ImportButton } from "@/components/import-button";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Screen } from "@/components/ui/screen";
import { TabHeader } from "@/components/ui/screen-header";
import { copy } from "@/copy";

// Programs: sets of courses to take in order. Empty until the phone can
// import programs (the worker already can; the screen comes next).
export default function ProgramsScreen() {
  return (
    <Screen inTabs header={<TabHeader actions={<ImportButton />} title={copy.tabs.programs} />}>
      <EmptyState
        action={<Button onPress={() => router.push("/import")}>{copy.programs.importButton}</Button>}
        description={copy.programs.emptyDescription}
        title={copy.programs.emptyTitle}
      />
    </Screen>
  );
}
