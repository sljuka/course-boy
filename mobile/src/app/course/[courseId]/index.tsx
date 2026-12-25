import { useTranslation } from "react-i18next";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list-group";
import { Screen } from "@/components/ui/screen";
import { Spinner } from "@/components/ui/spinner";
import { StackHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { readCourse } from "@/lib/courses";
import { currentLocale } from "@/lib/i18n";
import { useLoaded } from "@/lib/use-loaded";
import { space } from "@/theme/theme";

// A course: its title and description, then its sections with their
// lessons (each followed by its test, if it has one) and its own tests.
// (Progress, the Update banner and the channel line come with
// progress tracking and following.)
export default function CourseScreen() {
  const { t } = useTranslation();
  const { courseId } = useLocalSearchParams<{ courseId: string }>();
  const loaded = useLoaded(() => readCourse(courseId, currentLocale()), [courseId]);
  const header = <StackHeader leave="back" leaveLabel={t("mobile.course.back")} onLeave={() => router.back()} />;

  if (loaded.status !== "done" || !loaded.value) {
    return (
      <Screen header={header}>
        {loaded.status === "loading" && <Spinner />}
        {loaded.status === "failed" && <Alert variant="destructive">{t("mobile.course.loadFailed", { message: loaded.error.message })}</Alert>}
        {loaded.status === "done" && <EmptyState title={t("mobile.course.notFound")} />}
      </Screen>
    );
  }

  const course = loaded.value;

  const firstSection = course.sections.find((section) => section.lessons.length > 0);
  const openLesson = (sectionId: string, lessonId: string) => router.push(`/course/${course.id}/${sectionId}/${lessonId}`);
  const openTest = (sectionId: string, testId: string) => router.push(`/course/${course.id}/test/${sectionId}/${testId}`);

  return (
    <Screen
      footer={
        firstSection && (
          <Button onPress={() => openLesson(firstSection.id, firstSection.lessons[0].id)} size="lg" style={{ flex: 1 }}>
            {t("mobile.course.start", { lesson: firstSection.lessons[0].title })}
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
            <Text variant="caption">{t("mobile.course.lessons", { count: section.lessons.length })}</Text>
          </View>
          {(section.lessons.length > 0 || section.tests.length > 0) && (
            <ListGroup>
              {section.lessons.flatMap((lesson) => [
                <ListRow key={lesson.id} onPress={() => openLesson(section.id, lesson.id)} title={lesson.title} />,
                ...(lesson.testId
                  ? [
                      <ListRow
                        key={lesson.testId}
                        onPress={() => openTest(section.id, lesson.testId!)}
                        title={t("mobile.course.lessonTest", { lesson: lesson.title })}
                        trailing={<Badge variant="secondary">{t("mobile.course.testBadge")}</Badge>}
                      />,
                    ]
                  : []),
              ])}
              {section.tests.map((test) => (
                <ListRow
                  key={test.id}
                  onPress={() => openTest(section.id, test.id)}
                  title={test.title}
                  trailing={<Badge variant="secondary">{t("mobile.course.testBadge")}</Badge>}
                />
              ))}
            </ListGroup>
          )}
        </View>
      ))}
    </Screen>
  );
}
