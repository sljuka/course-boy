import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CourseStyle } from "@matko/course/course-style";
import { useIsMutating } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";

import { AppSidebar } from "@/components/app-sidebar";
import { RegisterTitleBarSidebarToggle } from "@/components/app-title-bar/register-title-bar-sidebar-toggle";
import { CourseInfoCard } from "@/components/course-details/course-info-panel";
import { VersionsPanel } from "@/components/course-details/versions-panel";
import { MaintainersPanel } from "@/components/maintainers/maintainers-panel";
import { CourseStructurePrototype } from "@/components/course-structure-prototype/course-structure-prototype";
import {
  courseRootId,
  type StructureSelection,
} from "@/components/course-structure-prototype/course-structure-prototype-types";
import { AppStatusBarEnd } from "@/components/app-frame/app-status-bar-end";
import { buildEditorBreadcrumbs } from "@/components/draft-details/editor-breadcrumbs";
import { OnboardingGuard } from "@/components/onboarding-guard";
import { PagePanel } from "@/components/ui/page-panel";
import { EditorStatusBar } from "@/components/ui/editor-status-bar";
import { PanelCard, PanelCardGroup } from "@/components/ui/panel-card";
import { SidebarProvider } from "@/components/ui/sidebar";
import type { CourseTagDefinition } from "@matko/course/course-tags";
import { courseContentSaveMutationKey, useCourseDetailsQuery } from "@/lib/course-queries";
import { editorNodeHref, findEditorNodeTitle, parseEditorNode } from "@/lib/editor-node";
import type {
  ContentRating,
  CourseSectionPreview,
  CourseVersionBadge,
  LocalizedCourseMetadata,
} from "@matko/course/course-package";
import type { GradeBand } from "@matko/course/grade-bands";
import type { EntityAutosaveStatus } from "@/lib/use-entity-autosave";
import { useAppState } from "@/lib/use-app-state";
import { useSidePanelPreference } from "@/lib/explorer-panel-queries";
import { LayoutBreadcrumbsContext } from "@/lib/use-layout-breadcrumbs";
import { LayoutActionBarStartContext } from "@/lib/use-layout-action-bar-start";
import { LayoutActionsInToolbarContext } from "@/lib/use-layout-actions-in-toolbar";
import { CourseViewTabs } from "@/components/course-board/course-view-tabs";
import { useCourseBoardQuery } from "@/lib/board-queries";
import { useCourseActivityQuery } from "@/lib/activity-queries";
import { CourseViewContext, courseViewFromState, type CourseView } from "@/lib/course-view";
import { boardIfOn } from "@matko/course/course-board";
import { PageSidePanelsContext, type PageSidePanels } from "@/lib/use-page-side-panel";
import { SerbianScriptContext } from "@/lib/use-serbian-script";
import type { Locale } from "@/lib/i18n";
import { useImmersiveMode } from "@/lib/use-immersive-mode";
import { usePersistentPanelContent } from "@/lib/use-persistent-panel-content";

type CourseLayoutOutletContext = {
  // The course itself or its board (SLJ-149); "board" only while it's on.
  courseView: CourseView;
  contentRating: ContentRating;
  courseDescriptiveTags: CourseTagDefinition[];
  courseDescription: string;
  // Graded tests' grade bands (SLJ-135); null: the defaults.
  courseGradeBands: GradeBand[] | null;
  // Students can open the course index in the player (SLJ-158).
  courseIndex: boolean;
  courseSections: CourseSectionPreview[];
  // How lessons look (SLJ-258); null: the app's look.
  courseStyle: CourseStyle | null;
  courseTitle: string;
  defaultLocale: Locale;
  isCourseDetailsLoading: boolean;
  localizedCourse: Partial<Record<Locale, LocalizedCourseMetadata>>;
  reportAutosaveStatus: (
    status: EntityAutosaveStatus | null,
    errorMessage: string | null,
    retry?: () => void,
  ) => void;
  selectedNode: StructureSelection;
  setEditorStatusAction: (action: ReactNode | null) => void;
  setSelectedNode: (selection: StructureSelection) => void;
  supportedLocales: Locale[];
  versionBadge: CourseVersionBadge | undefined;
};

export type { ContentRating, CourseLayoutOutletContext };

function getCourseTitle(
  localizedCourse: Partial<Record<Locale, LocalizedCourseMetadata>>,
  defaultLocale: Locale,
) {
  return localizedCourse[defaultLocale]?.title || "Course";
}

function getCourseDescription(
  localizedCourse: Partial<Record<Locale, LocalizedCourseMetadata>>,
  defaultLocale: Locale,
) {
  return localizedCourse[defaultLocale]?.description || "";
}

export const CourseLayout = () => {
  const { courseId } = useParams<{ courseId: string }>();

  return <CourseLayoutForCourse courseId={courseId} key={courseId ?? "none"} />;
};

const CourseLayoutForCourse = ({ courseId }: { courseId: string | undefined }) => {
  const { locale } = useAppState();
  const { t } = useTranslation();
  const location = useLocation();
  const [editorStatusAction, setEditorStatusAction] = useState<ReactNode | null>(null);
  const [forwardedAutosave, setForwardedAutosave] = useState<{
    errorMessage: string | null;
    retry: (() => void) | null;
    status: EntityAutosaveStatus | null;
  }>({ errorMessage: null, retry: null, status: null });
  // Restored from `location.state` when we're arriving back from the
  // "Preview test" route (`DraftTestPreviewPage`), which round-trips the
  // node that was selected before preview opened — otherwise this remount
  // (navigating to preview and back is a real route change, so this whole
  // layout unmounts and remounts) would silently reset the explorer back to
  // the course root instead of the test the teacher was just editing. Kept
  // in a ref (not just read once into `useState`) so the hydration effects
  // below — which otherwise unconditionally set `selectedNode` back to the
  // course root once query data resolves — know to leave a restored
  // selection alone.
  const restoredSelectedNodeRef = useRef(
    (location.state as { selectedNode?: StructureSelection } | null)?.selectedNode ?? null,
  );
  // Else the node in the address (`?node=`, SLJ-12): a tab coming back, or
  // an explorer node opened in a new tab. Its title is filled in once the
  // course has loaded (below).
  const [selectedNode, setSelectedNode] = useState<StructureSelection>(() => {
    if (restoredSelectedNodeRef.current) return restoredSelectedNodeRef.current;
    const fromAddress = parseEditorNode(location.search);
    return fromAddress ? { ...fromAddress, title: "" } : { id: courseRootId, title: "Course", type: "course" };
  });
  // The explorer as a drawer (narrow windows): kept open here, across the
  // pages it opens. A pick in it closes it ("show me the page"); selecting
  // what was just added doesn't, so the teacher sees it and can keep adding.
  const [isExplorerDrawerOpen, setIsExplorerDrawerOpen] = useState(false);
  // "Course | Board | Activity": Board while the course's board is on
  // (SLJ-149), Activity once it's published (SLJ-168). Arriving with
  // `{ courseView: "board" }` (Activity's link) opens the board; picking
  // something in the explorer goes back to the course.
  const [view, setView] = useState<CourseView>(() => courseViewFromState(location.state));
  const { data: board } = useCourseBoardQuery(courseId);
  const boardOn = boardIfOn(board);
  const { data: activity } = useCourseActivityQuery(courseId);
  const hasActivity = activity?.status === "ready";
  const courseView: CourseView =
    (view === "board" && boardOn) || (view === "activity" && hasActivity) ? view : "course";
  const courseViewContext = useMemo(() => ({ setView, view: courseView }), [courseView]);
  const handleExplorerSelection = useCallback((selection: StructureSelection) => {
    setView("course");
    setSelectedNode(selection);
    if (!selection.keepPanelOpen) setIsExplorerDrawerOpen(false);
  }, []);
  const courseDetailsQuery = useCourseDetailsQuery(courseId, locale);
  // Course metadata now hydrates directly from the course-details query —
  // there is no aggregate draft snapshot to reconcile it against. Each
  // consuming editor (the course-root branch in `DraftDetailPage`) seeds its
  // own local edit state from these persisted values and autosaves changes
  // straight back through `useUpdateDraftMetadataMutation`.
  const contentRating: ContentRating = courseDetailsQuery.data?.contentRating ?? "all-ages";
  const defaultLocale: Locale = courseDetailsQuery.data?.defaultLocale ?? locale;
  const localizedCourse = courseDetailsQuery.data?.locales ?? {};
  const supportedLocales = courseDetailsQuery.data?.supportedLocales ?? [locale];
  const courseTitle = getCourseTitle(localizedCourse, defaultLocale);
  const courseDescription = getCourseDescription(localizedCourse, defaultLocale);
  // "Saving…" reflects any in-flight entity-content mutation, anywhere in
  // the app — no need to plumb a per-entity boolean up through context.
  const isSavingAnyEntity = useIsMutating({ mutationKey: courseContentSaveMutationKey }) > 0;

  const breadcrumbs = useMemo(
    () =>
      buildEditorBreadcrumbs({
        courseTitle,
        myCoursesLabel: t("sidebar.myCourses"),
        onSelect: setSelectedNode,
        sections: courseDetailsQuery.data?.sections ?? [],
        selectedNode,
        testLabel: t("explorer.testLabel"),
      }),
    [courseDetailsQuery.data?.sections, courseTitle, selectedNode, t],
  );

  // A node from the address, titled once the course is here; one that's gone
  // since (removed) falls back to the course root.
  useEffect(() => {
    const loadedSections = courseDetailsQuery.data?.sections;
    if (!loadedSections || selectedNode.type === "course" || selectedNode.title !== "") return;
    const title = findEditorNodeTitle(loadedSections, { id: selectedNode.id, type: selectedNode.type });
    setSelectedNode(title === null ? { id: courseRootId, title: courseTitle, type: "course" } : { ...selectedNode, title });
  }, [courseDetailsQuery.data?.sections, courseTitle, selectedNode]);

  // The address changed from outside (another tab on this same editor, Back
  // or Forward): the selection follows it. The editor stays mounted across
  // those, so its first read alone isn't enough.
  useEffect(() => {
    const fromAddress = parseEditorNode(location.search);
    setSelectedNode((current) => {
      if (!fromAddress) {
        return current.type === "course" ? current : { id: courseRootId, title: courseTitle, type: "course" };
      }
      if (current.id === fromAddress.id && current.type === fromAddress.type) return current;
      const loadedSections = courseDetailsQuery.data?.sections;
      return { ...fromAddress, title: (loadedSections && findEditorNodeTitle(loadedSections, fromAddress)) || "" };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the address changes
  }, [location.search]);

  // The selection in the address, replacing it (no new history entry): the
  // tab then reopens on this node, and switching tabs comes back to it.
  const navigate = useNavigate();
  useEffect(() => {
    if (!courseId) return;
    const target = editorNodeHref(courseId, selectedNode.type === "course" ? null : selectedNode);
    if (`${location.pathname}${location.search}` !== target) {
      navigate(target, { replace: true, state: location.state });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the selection changes
  }, [courseId, selectedNode.id, selectedNode.type]);

  const [explorerPanel, updateExplorerPanel] = useSidePanelPreference("explorerPanel");
  const [versionsPanel, updateVersionsPanel] = useSidePanelPreference("versionsPanel");
  const sections = courseDetailsQuery.data?.sections;
  const courseDetails = courseDetailsQuery.data ?? null;
  // The explorer on the left on every editor page; on the right, only on the
  // course's own page (not a section, document or test), one card with the
  // course's Versions and its Details below.
  const isCoursePage = selectedNode.type === "course";
  // Full screen for writing (a document): no app sidebar, the page fills the window.
  const { isImmersive } = useImmersiveMode();
  // One explorer for the whole editor, kept alive as its pages change
  // (SLJ-131): a click that starts just before the page switches still lands,
  // and collapsed sections stay collapsed.
  const explorer = usePersistentPanelContent(
    <ExplorerPanelContent
      courseId={courseId ?? ""}
      courseTitle={courseTitle}
      defaultLocale={defaultLocale}
      onSelectionChange={handleExplorerSelection}
      sections={sections ?? []}
      selectedNodeId={selectedNode.id}
    />,
  );
  const explorerOutlet = explorer.outlet;
  const sidePanels = useMemo<PageSidePanels>(
    () => ({
      left: {
        content: explorerOutlet,
        drawer: { onOpenChange: setIsExplorerDrawerOpen, open: isExplorerDrawerOpen },
        label: t("explorer.title"),
        onOpenChange: (open) => updateExplorerPanel({ open }),
        open: explorerPanel.open,
        toggleLabel: t("explorer.toggle"),
      },
      right: isCoursePage
        ? {
            content: (
              <div className="p-2">
                <PanelCardGroup>
                  <VersionsPanel courseId={courseId ?? ""} variant="section" />
                  <MaintainersPanel courseId={courseId ?? ""} variant="section" />
                  {courseDetails && <CourseInfoCard course={courseDetails} variant="section" />}
                </PanelCardGroup>
              </div>
            ),
            label: t("courseVersions.panelTitle"),
            onOpenChange: (open) => updateVersionsPanel({ open }),
            open: versionsPanel.open,
            toggleLabel: t("courseVersions.togglePanel"),
          }
        : undefined,
    }),
    [
      courseDetails,
      courseId,
      explorerOutlet,
      explorerPanel.open,
      isExplorerDrawerOpen,
      isCoursePage,
      t,
      updateExplorerPanel,
      updateVersionsPanel,
      versionsPanel.open,
    ],
  );

  const reportAutosaveStatus = useCallback(
    (status: EntityAutosaveStatus | null, errorMessage: string | null, retry?: () => void) => {
      setForwardedAutosave({ errorMessage, retry: retry ?? null, status });
    },
    [],
  );

  useEffect(() => {
    setSelectedNode((currentSelection) =>
      currentSelection.id === courseRootId
        ? {
            ...currentSelection,
            title: courseTitle,
          }
        : currentSelection,
    );
  }, [courseTitle]);

  useEffect(() => {
    setEditorStatusAction(null);
    setForwardedAutosave({ errorMessage: null, retry: null, status: null });
  }, [selectedNode.id]);

  return (
    <OnboardingGuard>
      <SidebarProvider style={{ "--sidebar-width": "14rem" } as React.CSSProperties}>
        <RegisterTitleBarSidebarToggle />
        {!isImmersive && <AppSidebar />}
        <SerbianScriptContext.Provider value={courseDetailsQuery.data?.serbianScript ?? null}>
        <PageSidePanelsContext.Provider value={sidePanels}>
        <LayoutBreadcrumbsContext.Provider value={breadcrumbs}>
        <LayoutActionBarStartContext.Provider
          value={<CourseViewTabs activity={hasActivity} board={boardOn} onViewChange={setView} view={courseView} />}
        >
        {/* Every editor page's few buttons sit in the breadcrumb row. */}
        <LayoutActionsInToolbarContext.Provider value>
        <CourseViewContext.Provider value={courseViewContext}>
        <PagePanel immersive={isImmersive}>
          {explorer.portal}
          <div className="flex min-h-0 flex-1 flex-col">
            <Outlet
              context={
                {
                  contentRating,
                  courseDescriptiveTags:
                    courseDetailsQuery.data?.descriptiveTags ?? [],
                  courseDescription,
                  courseGradeBands: courseDetailsQuery.data?.gradeBands ?? null,
                  courseIndex: courseDetailsQuery.data?.courseIndex ?? true,
                  courseSections: courseDetailsQuery.data?.sections ?? [],
                  courseStyle: courseDetailsQuery.data?.style ?? null,
                  courseTitle,
                  courseView,
                  defaultLocale,
                  isCourseDetailsLoading: courseDetailsQuery.isLoading,
                  localizedCourse,
                  reportAutosaveStatus,
                  selectedNode,
                  setEditorStatusAction,
                  setSelectedNode,
                  supportedLocales,
                  versionBadge: courseDetailsQuery.data?.versionBadge,
                } satisfies CourseLayoutOutletContext
              }
            />
          </div>
          <AppStatusBarEnd>
            <EditorStatusBar
              action={editorStatusAction}
              message={
                courseDetailsQuery.isLoading
                  ? t("editorStatus.loading")
                  : forwardedAutosave.status === "error"
                    ? forwardedAutosave.errorMessage ?? t("editorStatus.saveFailed")
                    : isSavingAnyEntity
                      ? t("editorStatus.saving")
                      : forwardedAutosave.status === "dirty"
                        ? t("editorStatus.savingSoon")
                        : t("editorStatus.saved")
              }
              onRetry={forwardedAutosave.status === "error" ? forwardedAutosave.retry ?? undefined : undefined}
              retryLabel={t("editorStatus.retry")}
              status={
                courseDetailsQuery.isLoading
                  ? "saving"
                  : forwardedAutosave.status === "error"
                    ? "error"
                    : isSavingAnyEntity
                      ? "saving"
                      : forwardedAutosave.status === "dirty"
                        ? "dirty"
                        : "saved"
              }
            />
          </AppStatusBarEnd>
        </PagePanel>
        </CourseViewContext.Provider>
        </LayoutActionsInToolbarContext.Provider>
        </LayoutActionBarStartContext.Provider>
        </LayoutBreadcrumbsContext.Provider>
        </PageSidePanelsContext.Provider>
        </SerbianScriptContext.Provider>
      </SidebarProvider>
    </OnboardingGuard>
  );
};

// The explorer as the editor's left side panel (see `PageSidePanelsContext`).
function ExplorerPanelContent({
  courseId,
  courseTitle,
  defaultLocale,
  onSelectionChange,
  sections,
  selectedNodeId,
}: {
  courseId: string;
  courseTitle: string;
  defaultLocale: Locale;
  onSelectionChange: (selection: StructureSelection) => void;
  sections: CourseSectionPreview[];
  selectedNodeId: string;
}) {
  const { t } = useTranslation();

  return (
    <div className="p-2">
      <PanelCard title={t("explorer.title")}>
        <CourseStructurePrototype
          compact
          courseId={courseId}
          courseTitle={courseTitle || "Course"}
          defaultLocale={defaultLocale}
          framed={false}
          onSelectionChange={onSelectionChange}
          sections={sections}
          selectedNodeId={selectedNodeId}
          showFrameHeader={false}
        />
      </PanelCard>
    </div>
  );
}
