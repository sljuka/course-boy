import { ActivityIndicator } from "react-native";

import { useTheme } from "@/theme/theme";

// Something is on its way (finding a course, downloading it): the system's
// spinner in the primary colour, like the desktop's Spinner.
export function Spinner({ accessibilityLabel }: { accessibilityLabel?: string }) {
  const { colors } = useTheme();
  return <ActivityIndicator accessibilityLabel={accessibilityLabel} color={colors.primary} />;
}
