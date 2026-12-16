import { useTranslation } from "react-i18next";
import { Tabs } from "expo-router";

import { tabBarOptions } from "@/components/ui/tab-bar";
import { useTheme } from "@/theme/theme";

// The three tabs: Learn (your courses), Programs, Channels. Import isn't a
// tab: the + at the top of each opens it.
export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Tabs screenOptions={tabBarOptions(theme)}>
      <Tabs.Screen name="index" options={{ title: t("mobile.tabs.learn") }} />
      <Tabs.Screen name="programs" options={{ title: t("mobile.tabs.programs") }} />
      <Tabs.Screen name="channels" options={{ title: t("mobile.tabs.channels") }} />
    </Tabs>
  );
}
