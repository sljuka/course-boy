import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { Locale } from "@/lib/i18n";

import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  FolderPlus,
  Link2,
  PanelRightOpen,
  Pencil,
  SquarePlus,
  Trash2,
  type LucideIcon,
} from "lucide-react";

import { CourseCopyCodeItem } from "@/components/copy-code-menu-item";
import { Button } from "@/components/ui/button";
import { CardDescription } from "@/components/ui/card";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  courseRootId,
  type StructureSelection,
} from "@/components/course-structure-prototype/course-structure-prototype-types";
import {
  ExplorerDeleteDialog,
  type PendingExplorerDelete,
} from "@/components/course-structure-prototype/explorer-delete-dialog";
import type { CourseSectionPreview } from "@matko/course/course-package";
import { resolveTestIdForLesson } from "@matko/course/course-test-id";
import { courseAppLink, lessonAppLink } from "@matko/course/app-links";
import { editorNodeHref } from "@/lib/editor-node";
import { useOptionalAppTabs } from "@/lib/use-app-tabs";
import { useNewTabLink } from "@/lib/use-new-tab-link";
import {
  useCreateCourseLessonMutation,
  useCreateCourseSectionMutation,
  useCreateCourseSectionTestMutation,
} from "@/lib/course-queries";
import { describeCourseGap } from "@/components/draft-details/describe-course-gap";
import { IndicatorDot } from "@/components/ui/indicator-dot";
import { ExplorerItemTitle } from "@/components/ui/explorer-item-title";
import { useDraftChangedItemsQuery } from "@/lib/course-queries";
import type { CourseItemGap } from "@matko/course/course-gaps";

type DocumentNode = {
  gaps: CourseItemGap[];
  hasTest: boolean;
  id: string;
  testGaps: CourseItemGap[];
  title: string;
  type: "document";
};

// A standalone test — a section child in its own right, independent of any
// document. Distinct from the "Test" row nested under a DocumentNode above,
// which represents a lesson-attached test instead.
type TestNode = {
  gaps: CourseItemGap[];
  id: string;
  title: string;
  type: "test";
};

type SectionNode = {
  children: Array<DocumentNode | TestNode>;
  gaps: CourseItemGap[];
  id: string;
  title: string;
  type: "section";
};

// What changed since the newest version, for a row's color (SLJ-157):
// the item itself, or only something inside it.
type RowChange = "changed" | "inside" | undefined;

type ChangedItems = {
  // Null before the first version (and for an imported course): no marks.
  baseVersion: string | null;
  isChanged: (id: string) => boolean;
  // Lessons or tests removed or reordered in it.
  isChangedInside: (sectionId: string) => boolean;
};

type PendingCreate =
  | { type: "section" }
  | { sectionId: string; type: "document" }
  | { sectionId: string; type: "test" };

const courseRootTitle = "Course";

// Default names are saved into the course, so they're in the course's own
// language (`defaultLocale`), not the interface's: a Serbian course gets
// "Dokument 1", and its Cyrillic version is made from that.

// Defaults a new standalone test's name to the section's last document's
// title (see `startAddTest`) — but only when that name isn't already taken
// by another test in the section (case-insensitive, matching the duplicate
// check on confirm below); a colliding default would either silently fail
// to save or force the teacher to notice and fix it themselves before they
// even get to typing. Falls back to the existing "Test N" numbering,
// itself skipping past any "Test N" that's already in use.
function pickDefaultTestTitle(
  section: CourseSectionPreview | undefined,
  lastDocumentTitle: string | undefined,
  courseT: TFunction,
): string {
  const existingTitles = new Set(
    (section?.tests ?? []).map((test) => test.title.trim().toLowerCase()),
  );

  if (lastDocumentTitle && !existingTitles.has(lastDocumentTitle.trim().toLowerCase())) {
    return lastDocumentTitle;
  }

  let index = (section?.tests.length ?? 0) + 1;

  const numbered = (value: number) => courseT("explorer.defaultTestTitle", { index: value });

  while (existingTitles.has(numbered(index).toLowerCase())) {
    index += 1;
  }

  return numbered(index);
}

export function CourseStructurePrototype({
  compact = false,
  framed = true,
  courseId,
  courseTitle = courseRootTitle,
  defaultLocale,
  onSelectionChange,
  sections,
  selectedNodeId = courseRootId,
  showFrameHeader = true,
}: {
  compact?: boolean;
  // Draw its own bordered frame. Off when a container (the editor's
  // Explorer `PanelCard`) already frames it.
  framed?: boolean;
  courseId: string;
  courseTitle?: string;
  // The course's main language, for the default names of what's added
  // (the interface's language when not given).
  defaultLocale?: Locale;
  onSelectionChange?: (selection: StructureSelection) => void;
  sections: CourseSectionPreview[];
  selectedNodeId?: string;
  showFrameHeader?: boolean;
}) {
  const { i18n } = useTranslation();
  const courseT = i18n.getFixedT(defaultLocale ?? i18n.language);
  const [isCourseRootExpanded, setIsCourseRootExpanded] = useState(true);
  const [collapsedSectionIds, setCollapsedSectionIds] = useState<string[]>([]);
  const [pendingCreate, setPendingCreate] = useState<PendingCreate | null>(null);
  const [pendingTitle, setPendingTitle] = useState("");
  const [pendingError, setPendingError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingExplorerDelete | null>(null);

  const changedItemsQuery = useDraftChangedItemsQuery(courseId);
  const changedItemIds = new Set([
    ...(changedItemsQuery.data?.sectionIds ?? []),
    ...(changedItemsQuery.data?.lessonIds ?? []),
    ...(changedItemsQuery.data?.testIds ?? []),
  ]);
  const sectionIdsChangedInside = changedItemsQuery.data?.sectionIdsChangedInside ?? [];
  const changedItems: ChangedItems = {
    baseVersion: changedItemsQuery.data?.baseVersion ?? null,
    isChanged: (id) => changedItemIds.has(id),
    isChangedInside: (sectionId) => sectionIdsChangedInside.includes(sectionId),
  };
  const rootChange: RowChange = changedItemsQuery.data?.course
    ? "changed"
    : changedItemIds.size > 0 || sectionIdsChangedInside.length > 0 || changedItemsQuery.data?.courseChangedInside
      ? "inside"
      : undefined;

  const createSectionMutation = useCreateCourseSectionMutation();
  const createLessonMutation = useCreateCourseLessonMutation();
  const createSectionTestMutation = useCreateCourseSectionTestMutation();

  const sectionNodes: SectionNode[] = sections.map((section) => ({
    children: [
      ...section.lessons.map(
        (lesson): DocumentNode => ({
          gaps: lesson.gaps ?? [],
          hasTest: lesson.test !== null,
          id: lesson.id,
          testGaps: lesson.testGaps ?? [],
          title: lesson.title,
          type: "document",
        }),
      ),
      ...section.tests.map(
        (test): TestNode => ({
          gaps: test.gaps ?? [],
          id: test.id,
          title: test.title,
          type: "test",
        }),
      ),
    ],
    gaps: section.gaps ?? [],
    id: section.id,
    title: section.title,
    type: "section",
  }));

  function selectTest(lessonId: string) {
    onSelectionChange?.({
      id: resolveTestIdForLesson(lessonId),
      title: "Test",
      type: "test",
    });
  }

  function startAddSection() {
    setPendingCreate({ type: "section" });
    setPendingTitle(courseT("explorer.defaultSectionTitle", { index: sections.length + 1 }));
    setPendingError(null);
    setIsCourseRootExpanded(true);
  }

  function startAddDocument(sectionId: string) {
    const section = sections.find((candidate) => candidate.id === sectionId);

    setPendingCreate({ sectionId, type: "document" });
    setPendingTitle(courseT("explorer.defaultDocumentTitle", { index: (section?.lessons.length ?? 0) + 1 }));
    setPendingError(null);
    setCollapsedSectionIds((currentIds) => currentIds.filter((id) => id !== sectionId));
  }

  function startAddTest(sectionId: string) {
    const section = sections.find((candidate) => candidate.id === sectionId);
    // A standalone test always renders after every document in its section
    // (see `sectionNodes` above: lessons first, then tests) — so a new one
    // visually "follows" the last document there. Defaulting its name to
    // that document's title (rather than a generic "Test N") makes the
    // pairing obvious, e.g. a "Photosynthesis" lesson followed by a
    // "Photosynthesis" test instead of "Test 1". Only applies when the
    // section actually has a document to follow.
    const lastDocumentTitle = section?.lessons.at(-1)?.title;

    setPendingCreate({ sectionId, type: "test" });
    setPendingTitle(pickDefaultTestTitle(section, lastDocumentTitle, courseT));
    setPendingError(null);
    setCollapsedSectionIds((currentIds) => currentIds.filter((id) => id !== sectionId));
  }

  function cancelPendingCreate() {
    setPendingCreate(null);
    setPendingTitle("");
    setPendingError(null);
  }

  async function commitPendingCreate() {
    if (!pendingCreate) {
      return;
    }

    const title = pendingTitle.trim();

    if (!title) {
      cancelPendingCreate();
      return;
    }

    const normalizedTitle = title.toLowerCase();

    if (pendingCreate.type === "section") {
      const isDuplicate = sections.some(
        (section) => section.title.trim().toLowerCase() === normalizedTitle,
      );

      if (isDuplicate) {
        setPendingError(`A section titled "${title}" already exists`);
        return;
      }
    } else if (pendingCreate.type === "document") {
      const targetSection = sections.find(
        (section) => section.id === pendingCreate.sectionId,
      );
      const isDuplicate = targetSection?.lessons.some(
        (lesson) => lesson.title.trim().toLowerCase() === normalizedTitle,
      );

      if (isDuplicate) {
        setPendingError(`A document titled "${title}" already exists in this section`);
        return;
      }
    } else {
      const targetSection = sections.find(
        (section) => section.id === pendingCreate.sectionId,
      );
      const isDuplicate = targetSection?.tests.some(
        (test) => test.title.trim().toLowerCase() === normalizedTitle,
      );

      if (isDuplicate) {
        setPendingError(`A test titled "${title}" already exists in this section`);
        return;
      }
    }

    try {
      if (pendingCreate.type === "section") {
        const result = await createSectionMutation.mutateAsync({ courseId, title });
        onSelectionChange?.({ id: result.sectionId, keepPanelOpen: true, title, type: "section" });
      } else if (pendingCreate.type === "document") {
        const result = await createLessonMutation.mutateAsync({
          courseId,
          sectionId: pendingCreate.sectionId,
          title,
        });
        onSelectionChange?.({ id: result.lessonId, keepPanelOpen: true, title, type: "document" });
      } else {
        const result = await createSectionTestMutation.mutateAsync({
          courseId,
          sectionId: pendingCreate.sectionId,
          title,
        });
        onSelectionChange?.({ id: result.testId, keepPanelOpen: true, title, type: "test" });
      }

      cancelPendingCreate();
    } catch (error) {
      setPendingError(error instanceof Error ? error.message : "Could not save");
    }
  }

  function toggleSection(sectionId: string) {
    setCollapsedSectionIds((currentIds) =>
      currentIds.includes(sectionId)
        ? currentIds.filter((id) => id !== sectionId)
        : [...currentIds, sectionId],
    );
  }

  return (
    <div className={compact ? "flex flex-col gap-4" : "flex flex-col gap-8"}>
      {compact ? null : (
        <div className="space-y-3 border-b border-border pb-6">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground">
            Prototype 2
          </h1>
          <CardDescription className="max-w-3xl">
            Explore a course structure as a compact file tree with root
            sections and documents.
          </CardDescription>
        </div>
      )}

      <section
        className={
          framed
            ? "overflow-hidden rounded-sm border border-border bg-card shadow-[0_12px_30px_-24px_rgba(28,25,23,0.12)]"
            : undefined
        }
      >
        {showFrameHeader && (
          <div className="flex items-center justify-between border-b border-border bg-muted px-4 py-2">
            <Eyebrow>Explorer</Eyebrow>
          </div>
        )}

        <div className={compact ? "p-1.5" : "p-2"}>
          <div className="space-y-0.5">
            <ExplorerRow
              canMoveDown={false}
              canMoveUp={false}
              change={rootChange}
              changedSinceVersion={changedItems.baseVersion}
              icon={BookOpen}
              isExpanded={isCourseRootExpanded}
              isFixed
              isSelected={selectedNodeId === courseRootId}
              copyCode={<CourseCopyCodeItem courseId={courseId} />}
              copyLink={courseAppLink(courseId)}
              label="Root"
              newTabHref={editorNodeHref(courseId)}
              onSelect={() =>
                onSelectionChange?.({
                  id: courseRootId,
                  title: courseTitle,
                  type: "course",
                })
              }
              onInsertSection={startAddSection}
              onMoveDown={() => {}}
              onMoveUp={() => {}}
              onOpenInFileSystem={() => {
                void window.courses.openInFileSystem(courseId);
              }}
              onToggle={() => setIsCourseRootExpanded((current) => !current)}
              title={courseTitle}
            />
            {isCourseRootExpanded && (
              <div className="ml-3 border-l border-border pl-3">
                {sectionNodes.length === 0 && !pendingCreate ? (
                  <div className="rounded-sm px-3 py-3 text-sm text-muted-foreground">
                    No sections yet. Right-click the root folder to add one.
                  </div>
                ) : (
                  sectionNodes.map((node) => (
                    <SectionRow
                      changedItems={changedItems}
                      courseId={courseId}
                      key={node.id}
                      node={node}
                      onAddDocument={() => startAddDocument(node.id)}
                      onAddTest={() => startAddTest(node.id)}
                      onRequestDelete={setPendingDelete}
                      onSelectionChange={onSelectionChange}
                      onSelectTest={selectTest}
                      pendingDocument={
                        pendingCreate?.type === "document" &&
                        pendingCreate.sectionId === node.id
                          ? { error: pendingError, title: pendingTitle }
                          : null
                      }
                      pendingTest={
                        pendingCreate?.type === "test" &&
                        pendingCreate.sectionId === node.id
                          ? { error: pendingError, title: pendingTitle }
                          : null
                      }
                      onPendingCreateCancel={cancelPendingCreate}
                      onPendingCreateChange={setPendingTitle}
                      onPendingCreateCommit={commitPendingCreate}
                      onToggle={() => toggleSection(node.id)}
                      sectionIsExpanded={!collapsedSectionIds.includes(node.id)}
                      selectedNodeId={selectedNodeId}
                    />
                  ))
                )}
                {pendingCreate?.type === "section" && (
                  <PendingRow
                    error={pendingError}
                    icon={Folder}
                    label="Section"
                    onCancel={cancelPendingCreate}
                    onChange={setPendingTitle}
                    onCommit={commitPendingCreate}
                    title={pendingTitle}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </section>
      <ExplorerDeleteDialog
        courseId={courseId}
        onDeleted={() =>
          onSelectionChange?.({ id: courseRootId, title: courseTitle, type: "course" })
        }
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null);
          }
        }}
        pending={pendingDelete}
      />
    </div>
  );
}

function SectionRow({
  changedItems,
  courseId,
  node,
  onAddDocument,
  onAddTest,
  onPendingCreateCancel,
  onPendingCreateChange,
  onPendingCreateCommit,
  onRequestDelete,
  onSelectionChange,
  onSelectTest,
  onToggle,
  pendingDocument,
  pendingTest,
  sectionIsExpanded,
  selectedNodeId,
}: {
  changedItems: ChangedItems;
  courseId: string;
  node: SectionNode;
  onAddDocument: () => void;
  onAddTest: () => void;
  onPendingCreateCancel: () => void;
  onPendingCreateChange: (title: string) => void;
  onPendingCreateCommit: () => void;
  onRequestDelete: (pending: PendingExplorerDelete) => void;
  onSelectionChange?: (selection: StructureSelection) => void;
  onSelectTest: (lessonId: string) => void;
  onToggle: () => void;
  pendingDocument: { error: string | null; title: string } | null;
  pendingTest: { error: string | null; title: string } | null;
  sectionIsExpanded: boolean;
  selectedNodeId: string;
}) {
  const version = changedItems.baseVersion;
  const childChange = (id: string): RowChange => (changedItems.isChanged(id) ? "changed" : undefined);
  const sectionChange: RowChange = changedItems.isChanged(node.id)
    ? "changed"
    : changedItems.isChangedInside(node.id) ||
        node.children.some(
          (child) =>
            changedItems.isChanged(child.id) ||
            (child.type === "document" && changedItems.isChanged(resolveTestIdForLesson(child.id))),
        )
      ? "inside"
      : undefined;

  return (
    <div>
      <ExplorerRow
        canMoveDown={false}
        canMoveUp={false}
        change={sectionChange}
        changedSinceVersion={version}
        gaps={node.gaps}
        hasIncompleteChildren={node.children.some(
          (child) => child.gaps.length > 0 || (child.type === "document" && child.testGaps.length > 0),
        )}
        icon={Folder}
        isExpanded={sectionIsExpanded}
        isFixed
        isSelected={selectedNodeId === node.id}
        label="Section"
        newTabHref={editorNodeHref(courseId, { id: node.id, type: "section" })}
        onDelete={() =>
          onRequestDelete({ kind: "section", id: node.id, title: node.title })
        }
        onInsertDocument={onAddDocument}
        onInsertTest={onAddTest}
        onMoveDown={() => {}}
        onMoveUp={() => {}}
        onRename={() =>
          onSelectionChange?.({ id: node.id, renameRequest: Date.now(), title: node.title, type: node.type })
        }
        onSelect={() =>
          onSelectionChange?.({ id: node.id, title: node.title, type: node.type })
        }
        onToggle={onToggle}
        title={node.title}
      />

      {sectionIsExpanded && (
        <div className="ml-3 border-l border-border pl-3">
          {node.children.map((child) =>
            child.type === "document" ? (
              <div key={child.id}>
                <ExplorerRow
                  canMoveDown={false}
                  canMoveUp={false}
                  change={childChange(child.id)}
                  changedSinceVersion={version}
                  gaps={child.gaps}
                  icon={FileText}
                  isFixed
                  isSelected={selectedNodeId === child.id}
                  copyLink={lessonAppLink(courseId, child.id)}
                  label="Document"
                  newTabHref={editorNodeHref(courseId, { id: child.id, type: "document" })}
                  onDelete={() =>
                    onRequestDelete({
                      kind: "document",
                      id: child.id,
                      sectionId: node.id,
                      title: child.title,
                    })
                  }
                  onMoveDown={() => {}}
                  onMoveUp={() => {}}
                  onOpen={() => {}}
                  onRename={() =>
                    onSelectionChange?.({
                      id: child.id,
                      renameRequest: Date.now(),
                      title: child.title,
                      type: child.type,
                    })
                  }
                  onSelect={() =>
                    onSelectionChange?.({
                      id: child.id,
                      title: child.title,
                      type: child.type,
                    })
                  }
                  title={child.title}
                />
                {child.hasTest && (
                  <div className="ml-3 pl-3">
                    <ExplorerRow
                      canMoveDown={false}
                      canMoveUp={false}
                      change={childChange(resolveTestIdForLesson(child.id))}
                      changedSinceVersion={version}
                      gaps={child.testGaps}
                      icon={FlaskConical}
                      isFixed
                      isSelected={selectedNodeId === resolveTestIdForLesson(child.id)}
                      label="Test"
                      newTabHref={editorNodeHref(courseId, { id: resolveTestIdForLesson(child.id), type: "test" })}
                      onDelete={() =>
                        onRequestDelete({
                          kind: "test",
                          id: resolveTestIdForLesson(child.id),
                          sectionId: node.id,
                          title: `Test for "${child.title}"`,
                        })
                      }
                      onMoveDown={() => {}}
                      onMoveUp={() => {}}
                      onSelect={() => onSelectTest(child.id)}
                      title="Test"
                    />
                  </div>
                )}
              </div>
            ) : (
              <ExplorerRow
                canMoveDown={false}
                canMoveUp={false}
                change={childChange(child.id)}
                changedSinceVersion={version}
                gaps={child.gaps}
                icon={FlaskConical}
                isFixed
                isSelected={selectedNodeId === child.id}
                key={child.id}
                label="Test"
                newTabHref={editorNodeHref(courseId, { id: child.id, type: "test" })}
                onDelete={() =>
                  onRequestDelete({
                    kind: "test",
                    id: child.id,
                    sectionId: node.id,
                    title: child.title,
                  })
                }
                onMoveDown={() => {}}
                onMoveUp={() => {}}
                onRename={() =>
                  onSelectionChange?.({
                    id: child.id,
                    renameRequest: Date.now(),
                    title: child.title,
                    type: child.type,
                  })
                }
                onSelect={() =>
                  onSelectionChange?.({
                    id: child.id,
                    title: child.title,
                    type: child.type,
                  })
                }
                title={child.title}
              />
            ),
          )}
          {pendingDocument && (
            <PendingRow
              error={pendingDocument.error}
              icon={FileText}
              label="Document"
              onCancel={onPendingCreateCancel}
              onChange={onPendingCreateChange}
              onCommit={onPendingCreateCommit}
              title={pendingDocument.title}
            />
          )}
          {pendingTest && (
            <PendingRow
              error={pendingTest.error}
              icon={FlaskConical}
              label="Test"
              onCancel={onPendingCreateCancel}
              onChange={onPendingCreateChange}
              onCommit={onPendingCreateCommit}
              title={pendingTest.title}
            />
          )}
        </div>
      )}
    </div>
  );
}

function PendingRow({
  error,
  icon,
  label,
  onCancel,
  onChange,
  onCommit,
  title,
}: {
  error: string | null;
  icon: LucideIcon;
  label: string;
  onCancel: () => void;
  onChange: (title: string) => void;
  onCommit: () => void;
  title: string;
}) {
  return (
    <div>
      <ExplorerRow
        autoFocus
        canMoveDown={false}
        canMoveUp={false}
        icon={icon}
        isEditing
        isFixed
        label={label}
        onChange={onChange}
        onEditDone={onCommit}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onCancel();
          }
        }}
        onMoveDown={() => {}}
        onMoveUp={() => {}}
        title={title}
      />
      {error && <p className="px-2 pb-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

function ExplorerRow({
  autoFocus = false,
  canMoveDown,
  canMoveUp,
  change,
  changedSinceVersion,
  gaps,
  hasIncompleteChildren = false,
  icon: Icon,
  isFixed = false,
  isEditing = false,
  isExpanded,
  isSelected = false,
  copyCode,
  copyLink,
  label,
  newTabHref,
  onChange,
  onDelete,
  onEditDone,
  onInsertDocument,
  onInsertSection,
  onInsertTest,
  onKeyDown,
  onMoveDown,
  onMoveUp,
  onOpen,
  onOpenInFileSystem,
  onRename,
  onSelect,
  onToggle,
  title,
}: {
  autoFocus?: boolean;
  canMoveDown: boolean;
  canMoveUp: boolean;
  // Changed since the newest version (`changedSinceVersion`), the item itself
  // or only something inside it: its title turns yellow (SLJ-157). No marks
  // without a version.
  change?: RowChange;
  changedSinceVersion?: string | null;
  // What's missing in one of the course's languages: a red dot after the
  // title, with the list in its tooltip. `hasIncompleteChildren`: something
  // inside (a section's documents and tests) is, so a closed section shows it.
  gaps?: CourseItemGap[];
  hasIncompleteChildren?: boolean;
  icon: LucideIcon;
  isFixed?: boolean;
  isEditing?: boolean;
  isExpanded?: boolean;
  isSelected?: boolean;
  // A `znamo://` link to it (SLJ-60), for right-click → Copy link: the
  // course and its lessons.
  copyLink?: string;
  // The course's "Copy code" (the root only), after Copy link.
  copyCode?: ReactNode;
  label: string;
  // The node's address (`editorNodeHref`): right-click → Open in new tab,
  // and a middle-click or ⌘-click opens it in a new tab (SLJ-12).
  newTabHref?: string;
  onChange?: (title: string) => void;
  onDelete?: () => void;
  onEditDone?: () => void;
  onInsertDocument?: () => void;
  onInsertSection?: () => void;
  onInsertTest?: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  onMoveDown: () => void;
  onMoveUp: () => void;
  onOpen?: () => void;
  onOpenInFileSystem?: () => void;
  // Opens the node with its title field focused (all languages are edited
  // there).
  onRename?: () => void;
  onSelect?: () => void;
  onToggle?: () => void;
  title: string;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isContextMenuOpen, setIsContextMenuOpen] = useState(false);
  const tabs = useOptionalAppTabs();
  const newTabLink = useNewTabLink(newTabHref ?? "");

  useEffect(() => {
    if (!autoFocus || !isEditing) {
      return;
    }

    inputRef.current?.select();
  }, [autoFocus, isEditing]);

  return (
    <ContextMenu onOpenChange={setIsContextMenuOpen} open={isContextMenuOpen}>
      <ContextMenuTrigger>
        <div
          className={[
            "group/row flex min-h-8 cursor-pointer items-center gap-1 rounded-sm px-1 text-sm text-foreground hover:bg-muted",
            isSelected || isContextMenuOpen ? "bg-muted text-foreground" : "",
          ].join(" ")}
          onAuxClick={newTabHref ? newTabLink.onAuxClick : undefined}
          onClick={(event) => {
            if (newTabHref) newTabLink.onClick(event);
            if (!event.defaultPrevented) onSelect?.();
          }}
          onMouseDown={newTabHref ? newTabLink.onMouseDown : undefined}
        >
          <button
            className={[
              "flex h-5 w-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground",
              onToggle ? "hover:bg-accent hover:text-foreground" : "invisible",
            ].join(" ")}
            onClick={onToggle}
            type="button"
          >
            {onToggle ? (
              isExpanded ? (
                <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
              )
            ) : null}
          </button>

          <Icon
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-muted-foreground"
          />

          <div className="min-w-0 flex-1">
            {isEditing ? (
              <Input
                autoFocus={autoFocus}
                className="h-7 px-1 text-sm"
                variant="ghost"
                onBlur={onEditDone}
                onChange={(event) => onChange?.(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }

                  onKeyDown?.(event);
                }}
                placeholder={`Untitled ${label.toLowerCase()}`}
                ref={inputRef}
                value={title}
              />
            ) : (
              <div className="flex w-full min-w-0 items-center gap-1.5 rounded-sm px-1 py-1 text-left text-sm text-foreground">
                <ExplorerItemTitle
                  change={changedSinceVersion ? (change ?? "none") : "none"}
                  data-testid="explorer-item-title"
                  hint={
                    changedSinceVersion && change
                      ? t(change === "changed" ? "explorer.changedSince" : "explorer.changedInside", {
                          version: changedSinceVersion,
                        })
                      : undefined
                  }
                >
                  {title || `Untitled ${label.toLowerCase()}`}
                </ExplorerItemTitle>
                {((gaps?.length ?? 0) > 0 || hasIncompleteChildren) && (
                  <Tooltip>
                    <TooltipTrigger
                      aria-label={t("explorer.incomplete")}
                      data-testid="explorer-incomplete"
                      render={<span className="inline-flex shrink-0 items-center" />}
                    >
                      <IndicatorDot tone="destructive" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <div className="flex flex-col gap-0.5">
                        {gaps?.map((gap, index) => <span key={index}>{describeCourseGap(gap, t)}</span>)}
                        {hasIncompleteChildren && <span>{t("explorer.incompleteInside")}</span>}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            )}
          </div>

          {onInsertSection && (
            <Tooltip>
              <TooltipTrigger render={<span className="inline-flex" />}>
                <Button
                  aria-label="Add section"
                  className="shrink-0 text-muted-foreground"
                  onClick={(event) => {
                    event.stopPropagation();
                    onInsertSection();
                  }}
                  size="icon-sm"
                  variant="ghost"
                >
                  <FolderPlus aria-hidden="true" className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Add section</TooltipContent>
            </Tooltip>
          )}

          {onInsertDocument && (
            <Tooltip>
              <TooltipTrigger render={<span className="inline-flex" />}>
                <Button
                  aria-label="Add document"
                  className="shrink-0 text-muted-foreground"
                  onClick={(event) => {
                    event.stopPropagation();
                    onInsertDocument();
                  }}
                  size="icon-sm"
                  variant="ghost"
                >
                  <FilePlus2 aria-hidden="true" className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="left">Add document</TooltipContent>
            </Tooltip>
          )}

          {onInsertTest && (
            <Tooltip>
              <TooltipTrigger render={<span className="inline-flex" />}>
                <Button
                  aria-label="Add test"
                  className="shrink-0 text-muted-foreground"
                  onClick={(event) => {
                    event.stopPropagation();
                    onInsertTest();
                  }}
                  size="icon-sm"
                  variant="ghost"
                >
                  <FlaskConical aria-hidden="true" className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Add test</TooltipContent>
            </Tooltip>
          )}
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-48">
        {newTabHref && tabs && (
          <ContextMenuItem onClick={() => tabs.open(newTabHref)}>
            <SquarePlus aria-hidden="true" />
            <span>{t("titleBar.openInNewTab")}</span>
          </ContextMenuItem>
        )}
        {copyLink && (
          <ContextMenuItem data-testid="explorer-copy-link" onClick={() => void navigator.clipboard.writeText(copyLink)}>
            <Link2 aria-hidden="true" />
            <span>{t("appLinks.copyLink")}</span>
          </ContextMenuItem>
        )}
        {copyCode}
        {((newTabHref && tabs) || copyLink) && <ContextMenuSeparator />}
        {onInsertDocument && (
          <ContextMenuItem onClick={onInsertDocument}>
            <FileText aria-hidden="true" />
            <span>Add document</span>
          </ContextMenuItem>
        )}
        {onInsertTest && (
          <ContextMenuItem onClick={onInsertTest}>
            <FlaskConical aria-hidden="true" />
            <span>Add test</span>
          </ContextMenuItem>
        )}
        {onInsertSection && (
          <ContextMenuItem onClick={onInsertSection}>
            <Folder aria-hidden="true" />
            <span>Add section</span>
          </ContextMenuItem>
        )}
        {onOpen && (
          <ContextMenuItem onClick={onOpen}>
            <PanelRightOpen aria-hidden="true" />
            <span>Open</span>
          </ContextMenuItem>
        )}
        {onRename && (
          <ContextMenuItem data-testid="explorer-rename" onClick={onRename}>
            <Pencil aria-hidden="true" />
            <span>{t("explorer.rename")}</span>
          </ContextMenuItem>
        )}
        {onOpenInFileSystem && (
          <ContextMenuItem onClick={onOpenInFileSystem}>
            <FolderOpen aria-hidden="true" />
            <span>Open in file system</span>
          </ContextMenuItem>
        )}
        {!isFixed && (
          <ContextMenuItem disabled={!canMoveUp} onClick={onMoveUp}>
            <ArrowUp aria-hidden="true" />
            <span>Move up</span>
          </ContextMenuItem>
        )}
        {!isFixed && (
          <ContextMenuItem disabled={!canMoveDown} onClick={onMoveDown}>
            <ArrowDown aria-hidden="true" />
            <span>Move down</span>
          </ContextMenuItem>
        )}
        {onDelete && (
          <ContextMenuItem onClick={onDelete} variant="destructive">
            <Trash2 aria-hidden="true" />
            <span>Remove</span>
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
