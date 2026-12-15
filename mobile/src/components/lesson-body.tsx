import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { lessonBlocks } from "@/lib/lesson-text";
import { space } from "@/theme/theme";

// A lesson's text, block by block (see lesson-text.ts for what it shows).
export function LessonBody({ markdown }: { markdown: string }) {
  return (
    <View style={{ gap: space[3.5] }}>
      {lessonBlocks(markdown).map((block, index) => {
        if (block.kind === "heading") {
          return (
            <Text key={index} style={index > 0 ? { marginTop: space[2] } : undefined} variant={block.level === 1 ? "title" : "heading"}>
              {block.text}
            </Text>
          );
        }
        if (block.kind === "item") {
          return (
            <View key={index} style={{ flexDirection: "row", gap: space[2], paddingLeft: space[1] }}>
              <Text variant="lesson">•</Text>
              <Text style={{ flex: 1 }} variant="lesson">
                {block.text}
              </Text>
            </View>
          );
        }
        return (
          <Text key={index} variant="lesson">
            {block.text}
          </Text>
        );
      })}
    </View>
  );
}
