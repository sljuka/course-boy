import { useTranslation } from "react-i18next";
import { type BarcodeScanningResult, CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, View } from "react-native";

import { FoundCourse } from "@/components/found-course";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Screen } from "@/components/ui/screen";
import { Spinner } from "@/components/ui/spinner";
import { StackHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { Viewfinder } from "@/components/ui/viewfinder";
import { shareCodeFromText } from "@matko/course/app-links";
import { type FoundCourse as Found, importCourse, PeekError, peekCode } from "@/lib/worker";
import { space } from "@/theme/theme";

// Import, like the desktop's (SLJ-153): a code (scanned, pasted, or from a
// tapped znamo://import/<code> link, `initialCode`) is first looked up among
// those sharing it, and the course is shown; nothing downloads until the
// student taps Import. Finding reads only the course's small files.
//
// For now the download runs on this screen; the desktop's background
// download (SLJ-43) comes later.

type Step =
  | { kind: "scan" }
  | { kind: "finding"; code: string }
  | { kind: "found"; code: string; found: Found }
  | { kind: "problem"; code: string; message: string }
  | { kind: "importing"; code: string; found: Found };

export function ImportScreen({ initialCode = "" }: { initialCode?: string }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>({ kind: "scan" });
  const [pasted, setPasted] = useState("");
  const [caption, setCaption] = useState<string>(t("mobile.import.scanCaption"));
  const [error, setError] = useState<string | null>(null);
  // The last QR code that wasn't a Znamo code: the camera reports it many
  // times a second while it's in view, so it's only looked at once.
  const lastRejected = useRef<string | null>(null);
  // Only the latest lookup may change the screen (Scan again while finding).
  const lookup = useRef(0);

  async function find(code: string) {
    const id = ++lookup.current;
    setError(null);
    setStep({ kind: "finding", code });
    try {
      const found = await peekCode(code);
      if (id !== lookup.current) return;
      if (found.kind !== "course") {
        setStep({ kind: "problem", code, message: t("mobile.import.programNotYet") });
      } else {
        setStep({ kind: "found", code, found });
      }
    } catch (failure) {
      if (id !== lookup.current) return;
      const message =
        failure instanceof PeekError && failure.code === "NOT_FOUND"
          ? t("mobile.import.nobodyOnline")
          : failure instanceof PeekError && failure.code === "NOT_MATKO"
            ? t("mobile.import.notMatko")
            : t("mobile.import.lookupFailed", { message: (failure as Error).message });
      setStep({ kind: "problem", code, message });
    }
  }

  // A tapped link: look it up straight away (finding imports nothing).
  useEffect(() => {
    const code = shareCodeFromText(initialCode);
    if (code) void find(code);
    // Only for the code the screen opened with.
  }, []);

  function onScanned({ data }: BarcodeScanningResult) {
    if (step.kind !== "scan" || data === lastRejected.current) return;
    const code = shareCodeFromText(data);
    if (!code) {
      lastRejected.current = data;
      setCaption(t("mobile.import.notMatkoQr"));
      return;
    }
    void find(code);
  }

  function scanAgain() {
    lookup.current += 1;
    lastRejected.current = null;
    setCaption(t("mobile.import.scanCaption"));
    setError(null);
    setStep({ kind: "scan" });
  }

  async function onImport(code: string, found: Found) {
    setStep({ kind: "importing", code, found });
    setError(null);
    try {
      const courseId = await importCourse(code);
      router.replace(`/course/${courseId}`);
    } catch (failure) {
      setError(t("mobile.import.failed", { message: (failure as Error).message }));
      setStep({ kind: "found", code, found });
    }
  }

  const pastedCode = shareCodeFromText(pasted);

  return (
    <Screen
      header={
        <StackHeader leave="close" leaveLabel={t("mobile.import.close")} onLeave={() => router.back()} subtitle={t("mobile.import.subtitle")} title={t("mobile.import.title")} />
      }
    >
      {step.kind === "scan" && (
        <>
          <Camera caption={caption} onScanned={onScanned} />
          <Card>
            <Text tone="muted" variant="caption" weight="semibold">
              {t("mobile.import.codeLabel")}
            </Text>
            <Input
              accessibilityLabel={t("mobile.import.codeLabel")}
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setPasted}
              placeholder={t("mobile.import.codePlaceholder")}
              value={pasted}
            />
            {pasted.trim() !== "" && !pastedCode && (
              <Text tone="destructive" variant="caption">
                {t("mobile.import.codeInvalid")}
              </Text>
            )}
            <Button disabled={!pastedCode} onPress={() => pastedCode && find(pastedCode)} size="lg">
              {t("mobile.import.find")}
            </Button>
          </Card>
        </>
      )}

      {step.kind === "finding" && (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
            <Spinner />
            <Text style={{ flex: 1 }}>{t("mobile.import.finding")}</Text>
          </View>
          <Button onPress={scanAgain} size="lg" variant="secondary">
            {t("mobile.import.scanAgain")}
          </Button>
        </Card>
      )}

      {(step.kind === "found" || step.kind === "importing") && (
        <FoundCourse
          actions={
            <View style={{ flexDirection: "row", gap: space[2.5] }}>
              <Button disabled={step.kind === "importing"} onPress={scanAgain} size="lg" style={{ flex: 1 }} variant="secondary">
                {t("mobile.import.scanAgain")}
              </Button>
              <Button
                disabled={step.kind === "importing" || step.found.contents?.limit != null}
                onPress={() => onImport(step.code, step.found)}
                size="lg"
                style={{ flex: 1 }}
              >
                {t("mobile.import.importButton")}
              </Button>
            </View>
          }
          found={step.found}
        />
      )}
      {step.kind === "importing" && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
          <Spinner />
          <Text variant="caption">{t("mobile.import.importing")}</Text>
        </View>
      )}

      {step.kind === "problem" && (
        <Card>
          <Alert variant="warning">{step.message}</Alert>
          <View style={{ flexDirection: "row", gap: space[2.5] }}>
            <Button onPress={scanAgain} size="lg" style={{ flex: 1 }} variant="secondary">
              {t("mobile.import.scanAgain")}
            </Button>
            <Button onPress={() => find(step.code)} size="lg" style={{ flex: 1 }}>
              {t("mobile.import.tryAgain")}
            </Button>
          </View>
        </Card>
      )}

      {error && <Alert variant="destructive">{error}</Alert>}
    </Screen>
  );
}

// The viewfinder in its three states: asking for the camera, the camera
// turned off in Settings, and scanning.
function Camera({ caption, onScanned }: { caption: string; onScanned: (result: BarcodeScanningResult) => void }) {
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  if (!permission) return <Viewfinder caption={t("mobile.import.scanCaption")} />;
  if (!permission.granted) {
    return permission.canAskAgain ? (
      <Viewfinder action={<Button onPress={requestPermission}>{t("mobile.import.cameraAllow")}</Button>} caption={t("mobile.import.cameraAsk")} />
    ) : (
      <Viewfinder action={<Button onPress={() => Linking.openSettings()}>{t("mobile.import.openSettings")}</Button>} caption={t("mobile.import.cameraOff")} />
    );
  }
  return (
    <Viewfinder caption={caption}>
      <CameraView barcodeScannerSettings={{ barcodeTypes: ["qr"] }} facing="back" onBarcodeScanned={onScanned} style={{ flex: 1 }} />
    </Viewfinder>
  );
}
