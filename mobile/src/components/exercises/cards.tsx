import type { ReactNode } from "react";
import { View } from "react-native";

import { CardGrid } from "@/components/ui/choice-card";
import { space } from "@/theme/theme";

// A kind's cards: one under another for text, three to a row when every
// item is a picture.
export function Cards({ pictures, children }: { pictures: boolean; children: ReactNode }) {
  return pictures ? <CardGrid>{children}</CardGrid> : <View style={{ gap: space[2.5] }}>{children}</View>;
}

export const allPictures = (urls: (string | null)[]) => urls.length > 0 && urls.every((url) => url !== null);
