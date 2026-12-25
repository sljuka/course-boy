import { useLocalSearchParams } from "expo-router";

import { ImportScreen } from "@/components/import-screen";

// A tapped znamo://import/<code> link (SLJ-8): Import with the code filled in.
// It never imports by itself; the student taps Import.
export default function ImportLinkRoute() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <ImportScreen initialCode={code ?? ""} />;
}
