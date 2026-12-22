import { useTranslation } from "react-i18next";
import { router, useLocalSearchParams } from "expo-router";

import { TestPlayer } from "@/components/test-player";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Screen } from "@/components/ui/screen";
import { Spinner } from "@/components/ui/spinner";
import { StackHeader } from "@/components/ui/screen-header";
import { coursePath, neighbours, stepRoute } from "@/lib/course-path";
import { readCourse, readTest } from "@/lib/courses";
import { currentLocale } from "@/lib/i18n";
import { useLoaded } from "@/lib/use-loaded";

// A lesson's test (test-<…>) or a section's own test (section-test-<…>).
export default function TestScreen() {
  const { t } = useTranslation();
  const { courseId, sectionId, testId } = useLocalSearchParams<{ courseId: string; sectionId: string; testId: string }>();
  const loaded = useLoaded(() => readTest(courseId, sectionId, testId, currentLocale()), [courseId, sectionId, testId]);
  const loadedCourse = useLoaded(() => readCourse(courseId, currentLocale()), [courseId]);
  // What comes after this test in the course, for Next after the result.
  const next = loadedCourse.status === "done" && loadedCourse.value ? neighbours(coursePath(loadedCourse.value), "test", sectionId, testId).next : undefined;

  if (loaded.status === "done" && loaded.value) {
    // Keyed so another test opened in its place starts afresh.
    return (
      <TestPlayer
        data={loaded.value}
        isLessonTest={testId.startsWith("test-")}
        key={`${sectionId}/${testId}`}
        next={next}
        onNext={() => (next ? router.replace(stepRoute(courseId, next)) : router.back())}
      />
    );
  }

  return (
    <Screen header={<StackHeader leave="close" leaveLabel={t("mobile.test.close")} onLeave={() => router.back()} />}>
      {loaded.status === "loading" && <Spinner />}
      {loaded.status === "failed" && <Alert variant="destructive">{t("mobile.test.loadFailed", { message: loaded.error.message })}</Alert>}
      {loaded.status === "done" && <EmptyState title={t("mobile.test.notFound")} />}
    </Screen>
  );
}
