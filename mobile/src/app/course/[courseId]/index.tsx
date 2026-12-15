import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list-group";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { copy } from "@/copy";
import { readCourse } from "@/lib/courses";
import { space } from "@/theme/theme";

// A course: its title and description, then its sections with their
// lessons. (Progress, the Update banner and the channel line come with
// progress tracking and following.)
export default function CourseScreen() {
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const course = useMemo(() => readCourse(courseId), [courseId]);
  const header = <StackHeader leave="back" leaveLabel={copy.course.back} onLeave={() => router.back()} />;

  if (!course) {
    return (
      <Screen header={header}>
        <EmptyState title={copy.course.notFound} />
      </Screen>
    );
  }

  const firstSection = course.sections.find((section) => section.lessons.length > 0);
  const openLesson = (sectionId: string, lessonId: string) => router.push(`/course/${course.id}/${sectionId}/${lessonId}`);

  return (
    <Screen
      footer={
        firstSection && (
          <Button onPress={() => openLesson(firstSection.id, firstSection.lessons[0].id)} size="lg" style={{ flex: 1 }}>
            {copy.course.start(firstSection.lessons[0].title)}
          </Button>
        )
      }
      header={header}
    >
      <View style={{ gap: space[1.5] }}>
        <Text variant="title">{course.title}</Text>
        {course.description !== "" && <Text tone="muted">{course.description}</Text>}
      </View>
      {course.sections.map((section) => (
        <View key={section.id} style={{ gap: space[2] }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text variant="heading">{section.title}</Text>
            <Text variant="caption">{copy.course.lessons(section.lessons.length)}</Text>
          </View>
          {section.lessons.length > 0 && (
            <ListGroup>
              {section.lessons.map((lesson) => (
                <ListRow key={lesson.id} onPress={() => openLesson(section.id, lesson.id)} title={lesson.title} />
              ))}
            </ListGroup>
          )}
        </View>
      ))}
    </Screen>
  );
}
