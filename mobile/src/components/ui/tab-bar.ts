import type { ComponentProps } from "react";
import type { Tabs } from "expo-router";

import { fontWeight, type Theme } from "@/theme/theme";

// The bottom tab bar's look, for <Tabs screenOptions={tabBarOptions(theme)}>.
// Labels only until the app has an icon set (see glyph.tsx).
type TabsOptions = NonNullable<ComponentProps<typeof Tabs>["screenOptions"]>;

export function tabBarOptions({ colors }: Theme): Exclude<TabsOptions, (...args: never[]) => unknown> {
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.mutedForeground,
    tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border },
    tabBarIconStyle: { display: "none" },
    tabBarLabelStyle: { fontSize: 14, fontWeight: fontWeight.semibold },
    tabBarLabelPosition: "beside-icon",
  };
}
