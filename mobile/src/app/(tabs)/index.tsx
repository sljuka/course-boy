import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { ImportButton } from "@/components/import-button";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list-group";
import { Screen } from "@/components/ui/screen";
import { TabHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { copy } from "@/copy";
import { type CourseSummary, listCourses } from "@/lib/courses";
import { space } from "@/theme/theme";

// Learn: the courses on this phone. (The Continue card and the Downloading
// group come with progress and background imports.)
export default function LearnScreen() {
  const [courses, setCourses] = useState<CourseSummary[]>([]);

  // Read again each time the tab shows, so a course imported meanwhile is there.
  useFocusEffect(
    useCallback(() => {
      setCourses(listCourses());
    }, []),
  );

  return (
    <Screen
      inTabs
      header={
        <TabHeader
          actions={
            <>
              {__DEV__ && (
                <Button onPress={() => router.push("/ui-kit")} size="sm" variant="ghost">
                  {copy.learn.uiKit}
                </Button>
              )}
              <ImportButton />
            </>
          }
          title={copy.tabs.learn}
        />
      }
    >
      {courses.length === 0 ? (
        <EmptyState
          action={<Button onPress={() => router.push("/import")}>{copy.learn.importButton}</Button>}
          description={copy.learn.emptyDescription}
          title={copy.learn.emptyTitle}
        />
      ) : (
        <View style={{ gap: space[2] }}>
          <Text tone="muted" variant="caption" weight="semibold">
            {copy.learn.myCourses}
          </Text>
          <ListGroup>
            {courses.map((course) => (
              <ListRow
                description={course.description || undefined}
                key={course.id}
                onPress={() => router.push(`/course/${course.id}`)}
                title={course.title}
              />
            ))}
          </ListGroup>
        </View>
      )}
    </Screen>
  );
}
