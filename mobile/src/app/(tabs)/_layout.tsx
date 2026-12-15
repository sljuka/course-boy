import { Tabs } from "expo-router";

import { tabBarOptions } from "@/components/ui/tab-bar";
import { copy } from "@/copy";
import { useTheme } from "@/theme/theme";

// The three tabs: Learn (your courses), Programs, Channels. Import isn't a
// tab: the + at the top of each opens it.
export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs screenOptions={tabBarOptions(theme)}>
      <Tabs.Screen name="index" options={{ title: copy.tabs.learn }} />
      <Tabs.Screen name="programs" options={{ title: copy.tabs.programs }} />
      <Tabs.Screen name="channels" options={{ title: copy.tabs.channels }} />
    </Tabs>
  );
}
