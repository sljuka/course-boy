import { useTranslation } from "react-i18next";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { ImportButton } from "@/components/import-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListGroup, ListRow } from "@/components/ui/list-group";
import { Screen } from "@/components/ui/screen";
import { TabHeader } from "@/components/ui/screen-header";
import { Text } from "@/components/ui/text";
import { type CourseSummary, listCourses } from "@/lib/courses";
import { currentLocale } from "@/lib/i18n";
import { space } from "@/theme/theme";

// Learn: the courses on this phone. (The Continue card and the Downloading
// group come with progress and background imports.)
export default function LearnScreen() {
  const { t } = useTranslation();
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Read again each time the tab shows, so a course imported meanwhile is there.
  useFocusEffect(
    useCallback(() => {
      let current = true;
      listCourses(currentLocale()).then(
        (found) => current && (setCourses(found), setError(null)),
        (failure: unknown) => current && setError((failure as Error).message),
      );
      return () => {
        current = false;
      };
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
                  {t("mobile.learn.uiKit")}
                </Button>
              )}
              <ImportButton />
            </>
          }
          title={t("mobile.tabs.learn")}
        />
      }
    >
      {error && <Alert variant="destructive">{t("mobile.learn.loadFailed", { message: error })}</Alert>}
      {courses === null ? null : courses.length === 0 ? (
        <EmptyState
          action={<Button onPress={() => router.push("/import")}>{t("mobile.learn.importButton")}</Button>}
          description={t("mobile.learn.emptyDescription")}
          title={t("mobile.learn.emptyTitle")}
        />
      ) : (
        <View style={{ gap: space[2] }}>
          <Text tone="muted" variant="caption" weight="semibold">
            {t("mobile.learn.myCourses")}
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
