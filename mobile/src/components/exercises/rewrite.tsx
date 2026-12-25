import { View } from "react-native";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { space } from "@/theme/theme";

import type { ExerciseInputProps } from "./types";

// The sentence to rewrite (when there is one), and a box for the answer.
export function RewriteInput({ exercise, answer, onAnswer, locked }: ExerciseInputProps<"rewrite">) {
  return (
    <View style={{ gap: space[3] }}>
      {exercise.source !== "" && (
        <Card>
          <Text variant="lesson">{exercise.source}</Text>
        </Card>
      )}
      <Input
        autoCapitalize="none"
        editable={!locked}
        multiline
        onChangeText={onAnswer}
        style={{ height: 96, paddingTop: space[2.5], textAlignVertical: "top" }}
        value={answer}
      />
    </View>
  );
}
