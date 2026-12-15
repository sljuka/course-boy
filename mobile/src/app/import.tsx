import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { copy } from "@/copy";
import { importCourse } from "@/lib/worker";
import { space } from "@/theme/theme";

// Import, opened from the + on every tab. Paste a code (QR scanning comes
// next); the course downloads and opens. For now the download runs here, on
// this screen; the desktop's "find it first, then download in the
// background" (SLJ-153, SLJ-43) comes later.
export default function ImportScreen() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onImport() {
    setBusy(true);
    setError(null);
    try {
      const courseId = await importCourse(code);
      router.replace(`/course/${courseId}`);
    } catch (failure) {
      setError(copy.import.failed((failure as Error).message));
      setBusy(false);
    }
  }

  return (
    <Screen
      header={
        <StackHeader
          leave="close"
          leaveLabel={copy.import.close}
          onLeave={() => router.back()}
          subtitle={copy.import.subtitle}
          title={copy.import.title}
        />
      }
    >
      <Card>
        <View style={{ gap: space[1.5] }}>
          <Text tone="muted" variant="caption" weight="semibold">
            {copy.import.codeLabel}
          </Text>
          <Input
            accessibilityLabel={copy.import.codeLabel}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            onChangeText={setCode}
            placeholder={copy.import.codePlaceholder}
            value={code}
          />
        </View>
        <Button disabled={!code.trim() || busy} onPress={onImport} size="lg">
          {copy.import.importButton}
        </Button>
        {busy && <Text variant="caption">{copy.import.starting}</Text>}
      </Card>
      {error && <Alert variant="destructive">{error}</Alert>}
    </Screen>
  );
}
