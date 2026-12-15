import { type BarcodeScanningResult, CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { Viewfinder } from "@/components/ui/viewfinder";
import { copy } from "@/copy";
import { shareCodeFromText } from "@/lib/share-code";
import { importCourse } from "@/lib/worker";
import { space } from "@/theme/theme";

// Import: scan the teacher's QR code, or paste a code. A scanned code (or a
// tapped matko://import/<code> link, `initialCode`) only fills the code in:
// the student still taps Import. Nothing is ever imported by itself (the
// same rule as the desktop's links, SLJ-8).
//
// For now the download runs here; the desktop's "find it first, then
// download in the background" (SLJ-153, SLJ-43) comes later.
export function ImportScreen({ initialCode = "" }: { initialCode?: string }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState(initialCode);
  const [scanned, setScanned] = useState(initialCode !== "");
  const [caption, setCaption] = useState<string>(copy.import.scanCaption);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The last QR code that wasn't a Matko code: the camera reports it many
  // times a second while it's in view, so it's only looked at once.
  const lastRejected = useRef<string | null>(null);

  const shareCode = shareCodeFromText(code);

  function onScanned({ data }: BarcodeScanningResult) {
    if (data === lastRejected.current) return;
    const found = shareCodeFromText(data);
    if (!found) {
      lastRejected.current = data;
      setCaption(copy.import.notMatko);
      return;
    }
    setCode(found);
    setScanned(true);
    setError(null);
  }

  function scanAgain() {
    lastRejected.current = null;
    setCaption(copy.import.scanCaption);
    setCode("");
    setScanned(false);
  }

  async function onImport() {
    if (!shareCode) return;
    setBusy(true);
    setError(null);
    try {
      const courseId = await importCourse(shareCode);
      router.replace(`/course/${courseId}`);
    } catch (failure) {
      setError(copy.import.failed((failure as Error).message));
      setBusy(false);
    }
  }

  return (
    <Screen
      header={
        <StackHeader leave="close" leaveLabel={copy.import.close} onLeave={() => router.back()} subtitle={copy.import.subtitle} title={copy.import.title} />
      }
    >
      {!scanned && <Camera caption={caption} onScanned={onScanned} permission={permission} requestPermission={requestPermission} />}

      <Card>
        {scanned ? (
          <Text variant="heading">{copy.import.found}</Text>
        ) : (
          <Text tone="muted" variant="caption" weight="semibold">
            {copy.import.codeLabel}
          </Text>
        )}
        <Input
          accessibilityLabel={copy.import.codeLabel}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
          onChangeText={setCode}
          placeholder={copy.import.codePlaceholder}
          value={code}
        />
        {code.trim() !== "" && !shareCode && (
          <Text tone="destructive" variant="caption">
            {copy.import.codeInvalid}
          </Text>
        )}
        <View style={{ flexDirection: "row", gap: space[2.5] }}>
          {scanned && !busy && (
            <Button onPress={scanAgain} size="lg" style={{ flex: 1 }} variant="secondary">
              {copy.import.scanAgain}
            </Button>
          )}
          <Button disabled={!shareCode || busy} onPress={onImport} size="lg" style={{ flex: 1 }}>
            {copy.import.importButton}
          </Button>
        </View>
        {busy && <Text variant="caption">{copy.import.starting}</Text>}
      </Card>
      {error && <Alert variant="destructive">{error}</Alert>}
    </Screen>
  );
}

type CameraProps = {
  caption: string;
  onScanned: (result: BarcodeScanningResult) => void;
  permission: ReturnType<typeof useCameraPermissions>[0];
  requestPermission: ReturnType<typeof useCameraPermissions>[1];
};

// The viewfinder in its three states: asking for the camera, the camera
// turned off in Settings, and scanning.
function Camera({ caption, onScanned, permission, requestPermission }: CameraProps) {
  if (!permission) return <Viewfinder caption={copy.import.scanCaption} />;
  if (!permission.granted) {
    return permission.canAskAgain ? (
      <Viewfinder action={<Button onPress={requestPermission}>{copy.import.cameraAllow}</Button>} caption={copy.import.cameraAsk} />
    ) : (
      <Viewfinder action={<Button onPress={() => Linking.openSettings()}>{copy.import.openSettings}</Button>} caption={copy.import.cameraOff} />
    );
  }
  return (
    <Viewfinder caption={caption}>
      <CameraView barcodeScannerSettings={{ barcodeTypes: ["qr"] }} facing="back" onBarcodeScanned={onScanned} style={{ flex: 1 }} />
    </Viewfinder>
  );
}
