import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { CourseChannelLink } from "@/components/channels/course-channel-link";
import { PeersCount } from "@/components/peers-count";
import { PanelCard } from "@/components/ui/panel-card";
import { PropertyList, PropertyRow } from "@/components/ui/property-list";
import type { CourseDetails } from "@znamo/course/course-package";
import type { Locale } from "@/lib/i18n";
import { useCourseDiskUsageQuery, useCourseVersionHistoryQuery } from "@/lib/course-queries";
import { useSidePanelPreference } from "@/lib/explorer-panel-queries";
import { getLocaleFlag } from "@/lib/locale-flags";
import { useCourseSharingQuery } from "@/lib/sharing-queries";
import { formatBytes } from "@znamo/course/transfer-progress";
import { useAppState } from "@/lib/use-app-state";
import { PublisherConfirmation } from "@/components/publishers/publisher-confirmation";
import { PublishedBy } from "@/components/publishers/publisher-name";
import { useCourseChannelQuery } from "@/lib/channel-queries";
import { PageSidePanelsContext, type PageSidePanels } from "@/lib/use-page-side-panel";

const contentRatingKeys = {
  "all-ages": "contentRating.allAges",
  explicit: "contentRating.explicit",
  "mature-themes": "contentRating.matureThemes",
} as const;

// Facts about the course, as a card for a right-hand panel (the course page's,
// and the editor's under Versions): facts that don't need the
// page's space. Dates show in the reader's language, with the exact time on
// hover; a fact the course doesn't record (e.g. creation date in a hand-made
// package) is left out rather than shown empty.
export function CourseInfoCard({
  course,
  variant,
}: {
  course: CourseDetails;
  // "section": inside the editor's combined card (with Versions).
  variant?: "card" | "section";
}) {
  const { t } = useTranslation();
  const { locale } = useAppState();
  const isImported = course.distribution === "imported";
  // Imported and your own courses can be shared from here; the bundled one can't.
  const { data: sharing } = useCourseSharingQuery(course.distribution === "bundled" ? undefined : course.id, {
    watchPeers: true,
  });
  // Refetched after edits (the editor saves as you type), not polled.
  const { data: diskUsage } = useCourseDiskUsageQuery(course.id, course.updatedAt);
  const lessonCount = course.sections.reduce((count, section) => count + section.lessons.length, 0);
  // Versions kept on this device: an imported course's (the one in use and
  // the previous ones, SLJ-40), or your own course's committed versions.
  const { data: history } = useCourseVersionHistoryQuery(course.distribution === "local" ? course.id : undefined);
  const keptVersions = isImported
    ? (sharing?.versions?.kept.length ?? null)
    : course.distribution === "local"
      ? (history?.versions.length ?? null)
      : null;
  // Who published it (SLJ-108): their name in Publishers, else the short id.
  const { data: channel } = useCourseChannelQuery(isImported ? course.id : undefined);

  return (
    <PanelCard title={t("courseInfo.title")} variant={variant}>
      <PropertyList data-testid="course-info">
        <PropertyRow label={t("courseInfo.id")} mono>
          {course.id}
        </PropertyRow>
        <PropertyRow label={t("courseInfo.version")}>{course.version}</PropertyRow>
        <DateRow date={course.versionCutAt} label={t("courseInfo.versionDate")} locale={locale} />
        {isImported && <DateRow date={sharing?.importedAt ?? null} label={t("courseInfo.imported")} locale={locale} />}
        <DateRow date={course.createdAt} label={t("courseInfo.created")} locale={locale} />
        {keptVersions !== null && (
          <PropertyRow label={t("courseInfo.keptVersions")}>
            <span data-testid="course-info-kept-versions">{keptVersions}</span>
          </PropertyRow>
        )}
        {sharing?.peers !== null && sharing?.peers !== undefined && (
          <PropertyRow label={t("courseInfo.connectedNow")}>
            <PeersCount count={sharing.peers} subject="course" testId="course-info-peers" variant="value" />
          </PropertyRow>
        )}
        <PropertyRow label={t("courseInfo.languages")}>
          {[...new Set(course.supportedLocales.map((supportedLocale) => getLocaleFlag(supportedLocale)))].join(" ")}
        </PropertyRow>
        {diskUsage && (
          <PropertyRow label={t("courseInfo.size")}>
            <span data-testid="course-info-size">{formatBytes(diskUsage.sizeBytes, locale)}</span>
          </PropertyRow>
        )}
        {/* Only when it adds something: previous or cut versions take extra space. */}
        {diskUsage && diskUsage.onDeviceBytes > diskUsage.sizeBytes * 1.05 && (
          <PropertyRow label={t("courseInfo.onDevice")}>{formatBytes(diskUsage.onDeviceBytes, locale)}</PropertyRow>
        )}
        <PropertyRow label={t("courseInfo.sections")}>{course.sections.length}</PropertyRow>
        <PropertyRow label={t("courseInfo.lessons")}>{lessonCount}</PropertyRow>
        <PropertyRow label={t("contentRating.label")}>{t(contentRatingKeys[course.contentRating])}</PropertyRow>
        <PropertyRow label={t("courseInfo.source")}>
          {t(`courseInfo.sources.${course.distribution}`)}
        </PropertyRow>
        {course.publishedBy.length > 0 && (
          <PropertyRow label={t("courseInfo.publisher")}>
            <span className="flex flex-wrap items-center gap-1.5">
              <PublishedBy publishers={course.publishedBy} testId="course-info-publisher" withBy={false} />
              {typeof sharing?.publisherConfirmed === "boolean" && (
                <PublisherConfirmation isConfirmed={sharing.publisherConfirmed} />
              )}
            </span>
          </PropertyRow>
        )}
        {isImported && channel?.code && (
          <PropertyRow label={t("channels.channel")}>
            <CourseChannelLink courseId={course.id} />
          </PropertyRow>
        )}
      </PropertyList>
    </PanelCard>
  );
}

// The course page's right panel: just the Details card.
export function CourseInfoPanel({ course }: { course: CourseDetails }) {
  return (
    <div className="p-2">
      <CourseInfoCard course={course} />
    </div>
  );
}

function DateRow({ date, label, locale }: { date: string | null; label: string; locale: Locale }) {
  if (!date || Number.isNaN(Date.parse(date))) {
    return null;
  }

  return (
    <PropertyRow label={label} title={new Date(date).toLocaleString(locale)}>
      {new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(date))}
    </PropertyRow>
  );
}

// Gives the course page (`Page`, inside) its right panel: Details, open or
// closed as last left (the `courseInfoPanel` preference).
export function CourseInfoSidePanel({ children, course }: { children: ReactNode; course: CourseDetails }) {
  const { t } = useTranslation();
  const [panel, updatePanel] = useSidePanelPreference("courseInfoPanel");
  const sidePanels = useMemo<PageSidePanels>(
    () => ({
      right: {
        content: <CourseInfoPanel course={course} />,
        label: t("courseInfo.title"),
        onOpenChange: (open) => updatePanel({ open }),
        open: panel.open,
        toggleLabel: t("courseInfo.togglePanel"),
      },
    }),
    [course, panel.open, t, updatePanel],
  );

  return <PageSidePanelsContext.Provider value={sidePanels}>{children}</PageSidePanelsContext.Provider>;
}
