import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

// Sets up the translations before any screen renders.
import "@/lib/i18n";
import { startWorker } from "@/lib/worker";

// The app's root: a stack of screens over the tabs. Every screen draws its
// own header (src/components/ui/screen-header.tsx), so the stack's are off.
export default function RootLayout() {
  useEffect(() => {
    startWorker();
  }, []);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="import/index" options={{ presentation: "modal" }} />
        <Stack.Screen name="import/[code]" options={{ presentation: "modal" }} />
      </Stack>
      <StatusBar style="dark" />
    </>
  );
}
