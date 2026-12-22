import { useState } from "react";
import { View } from "react-native";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChoiceCard } from "@/components/ui/choice-card";
import { ColumnBox, ColumnCell, ColumnRule } from "@/components/ui/column-sum";
import { Input } from "@/components/ui/input";
import { ListGroup, ListRow } from "@/components/ui/list-group";
import { Progress } from "@/components/ui/progress";
import { Text } from "@/components/ui/text";
import { MarkableWord, PassageText, PassageUnit, WordPassage, WordTypeChip } from "@/components/ui/word-marks";
import { space } from "@/theme/theme";

// Every primitive in src/components/ui with its variants, to check them on a
// phone (the ui kit board of the mobile mockup). A development screen: its
// words aren't translated and it isn't part of the app's navigation.
export function UiPreview() {
  const [picked, setPicked] = useState<string | null>("a");
  return (
    <View style={{ gap: space[6] }}>
      <View style={{ gap: space[2] }}>
        <Text variant="eyebrow">Text</Text>
        <Text variant="title">Title 28</Text>
        <Text variant="heading">Heading 17</Text>
        <Text variant="lesson">Lesson text 17, with room between the lines for reading.</Text>
        <Text>Body 15</Text>
        <Text variant="caption">Caption 13</Text>
      </View>

      <View style={{ gap: space[3] }}>
        <Text variant="eyebrow">Button</Text>
        <Button size="lg">default · lg</Button>
        <Button variant="secondary">secondary</Button>
        <Button variant="subtle">subtle</Button>
        <Button variant="ghost">ghost</Button>
        <Button variant="destructive">destructive</Button>
        <Button variant="success">success</Button>
        <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }}>
          <Button size="sm">sm</Button>
          <Button size="sm" variant="secondary">
            Get
          </Button>
          <Button size="sm" disabled>
            disabled
          </Button>
        </View>
      </View>

      <View style={{ gap: space[3] }}>
        <Text variant="eyebrow">Badge · Progress · Alert</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          <Badge>default</Badge>
          <Badge variant="secondary">secondary</Badge>
          <Badge variant="outline">outline</Badge>
          <Badge variant="warning">Update</Badge>
          <Badge variant="success">Finished</Badge>
          <Badge variant="info">info</Badge>
          <Badge variant="destructive">destructive</Badge>
        </View>
        <Progress value={46} accessibilityLabel="Course progress" />
        <Progress value={42} size="sm" tone="warning" />
        <Alert variant="warning" action={<Button size="sm">Update</Button>}>
          A newer version is available.
        </Alert>
        <Alert variant="success" title="Imported">
          The course is on this phone.
        </Alert>
      </View>

      <View style={{ gap: space[3] }}>
        <Text variant="eyebrow">Card · ListGroup · Input</Text>
        <Card>
          <Text variant="eyebrow">Continue</Text>
          <Text variant="heading">Intro to Chemistry</Text>
          <Progress value={46} />
          <Button>Resume lesson</Button>
        </Card>
        <ListGroup>
          <ListRow title="World Geography" description="Marko · 80%" trailing={<Badge variant="warning">Update</Badge>} onPress={() => {}} />
          <ListRow title="2.2 Ionic bonds" selected onPress={() => {}} />
          <ListRow title="Fractions for beginners" description="Finished" onPress={() => {}} />
        </ListGroup>
        <Input placeholder="Course code" autoCapitalize="none" autoCorrect={false} />
      </View>

      <View style={{ gap: space[2.5] }}>
        <Text variant="eyebrow">ChoiceCard</Text>
        <ChoiceCard marker="A" label="Sodium and chlorine" picked={picked === "a"} onPress={() => setPicked("a")} />
        <ChoiceCard marker="B" label="Two oxygen atoms" picked={picked === "b"} onPress={() => setPicked("b")} />
        <ChoiceCard marker="C" label="Checked: the right answer" correct />
        <ChoiceCard marker="D" label="Checked: a wrong pick" wrong />
      </View>

      <View style={{ gap: space[1], alignItems: "flex-start" }}>
        <Text variant="eyebrow">WordTypeChip · WordPassage · MarkableWord</Text>
        <View style={{ flexDirection: "row", gap: space[2] }}>
          <WordTypeChip color="#fecaca" icon="—" label="Subject" />
          <WordTypeChip color="sky" icon="=" label="Predicate" />
        </View>
        <WordPassage>
          <MarkableWord accessibilityLabel="The sun: subject" color="#fecaca">
            Sun
          </MarkableWord>
          <PassageUnit>
            <MarkableWord accessibilityLabel="shines: predicate" color="sky">
              shines
            </MarkableWord>
            <PassageText>.</PassageText>
          </PassageUnit>
          <MarkableWord accessibilityLabel="Birds: not marked">Birds</MarkableWord>
          <MarkableWord accessibilityLabel="sing: wrong" color="sky" wrong>
            sing
          </MarkableWord>
        </WordPassage>
      </View>

      <View style={{ gap: space[1], alignItems: "flex-start" }}>
        <Text variant="eyebrow">ColumnCell · ColumnBox · ColumnRule</Text>
        <View style={{ flexDirection: "row" }}>
          <ColumnCell width={44} />
          <ColumnBox size="carry" value="1" width={44} />
          <ColumnCell width={44} />
        </View>
        <View style={{ flexDirection: "row" }}>
          <ColumnCell width={44} />
          <ColumnCell width={44}>4</ColumnCell>
          <ColumnCell width={44}>7</ColumnCell>
        </View>
        <View style={{ flexDirection: "row" }}>
          <ColumnCell width={44}>+</ColumnCell>
          <ColumnCell width={44}>2</ColumnCell>
          <ColumnCell width={44}>8</ColumnCell>
        </View>
        <View style={{ width: 132 }}>
          <ColumnRule />
        </View>
        <View style={{ flexDirection: "row" }}>
          <ColumnCell width={44} />
          <ColumnBox correct value="7" width={44} />
          <ColumnBox wrong value="3" width={44} />
        </View>
      </View>
    </View>
  );
}
