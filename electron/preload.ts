import { ipcRenderer, contextBridge } from 'electron'
import type { ChannelForCourse } from '@matko/course/channels'
import type { BoardCursor, BoardMessage, BoardModerationChanges, BoardSettings, CourseBoard } from '@matko/course/course-board'
import type { ActivitySettings, ActivitySummary, CourseActivity } from '@matko/course/course-activity'
import type { CourseProgressState, CourseSpree, RecordTestResultInput } from '@matko/course/course-progress'
import type { ApprovalsList, MaintainersInfo, ProposalReview } from '@matko/course/maintainers'
import type { McpStatus } from '../src/lib/mcp'
import type { KeptOnlineBy, SeederInfo } from '../src/lib/seeders'
import type { PublisherEntry } from '@matko/course/publishers'
import type { PeekCourseResult, ProgramManifest, ProgramSharingInfo, ProgramSummary } from '@matko/course/program-package'
import type { ProfileRemovalSummary, ProfilesState, RemoveProfileResult } from '../src/lib/profiles'
import type {
  ChooseIdentityFileResult,
  IdentityRestoreStatus,
  IdentityStatus,
  RestoreIdentityResult,
  SetUpIdentityResult,
  UnlockIdentityResult,
} from '@matko/course/publisher-identity'
import type {
  ApplyCourseSvgPresetInput,
  ApplyCourseSvgPresetResult,
  CreateCourseDraftInput,
  CreateCourseDraftResult,
  CreateCourseLessonInput,
  CreateCourseLessonResult,
  CreateCourseSectionInput,
  CreateCourseSectionResult,
  CreateCourseSectionTestInput,
  CreateCourseSectionTestResult,
  CourseDetails,
  CourseDiskUsage,
  CourseSummary,
  CourseVersionHistory,
  DraftChangedItems,
  DraftChangesPreview,
  CutCourseVersionInput,
  CutCourseVersionResult,
  UnusedDraftAsset,
  DeleteCourseLessonInput,
  DeleteCourseSectionInput,
  DeleteCourseSectionTestInput,
  GetLessonTestDraftInput,
  GetSectionTestDraftInput,
  PublishCourseVersionInput,
  RevertCourseDraftInput,
  SaveLessonTestInput,
  SaveSectionTestInput,
  SharedTestDefinition,
  UpdateCourseDraftMetadataInput,
  UpdateCourseLessonMetadataInput,
  UpdateCourseSectionInput,
  UpdateCourseSectionTestMetadataInput,
  UpdateLessonContentInput,
  UpdateSectionIntroInput,
  RemoveSectionIntroInput,
  UploadCourseAssetBytesInput,
  UploadCourseAssetBytesResult,
  UploadCourseAssetInput,
  UploadCourseAssetResult,
} from '@matko/course/course-package'
import type { Locale } from '../src/lib/i18n'
import type { UserPreferences } from '../src/lib/preferences'
import type {
  ApplyCourseUpdateResult,
  CourseSharingInfo,
  CourseUpdateCheck,
  CourseUpdateInfo,
  FoundCode,
  ImportCourseInput,
  ImportCourseResult,
  RunningImport,
  TransferInfo,
} from '@matko/course/sharing'

contextBridge.exposeInMainWorld('preferences', {
  get() {
    return ipcRenderer.invoke('preferences:get') as Promise<UserPreferences>
  },
  set(preferences: Partial<UserPreferences>) {
    return ipcRenderer.invoke('preferences:set', preferences) as Promise<UserPreferences>
  },
  resetOnboarding() {
    return ipcRenderer.invoke('preferences:reset-onboarding') as Promise<UserPreferences>
  },
})

contextBridge.exposeInMainWorld('courses', {
  createDraft(input: CreateCourseDraftInput) {
    return ipcRenderer.invoke('courses:create-draft', input) as Promise<CreateCourseDraftResult>
  },
  createSection(input: CreateCourseSectionInput) {
    return ipcRenderer.invoke('courses:create-section', input) as Promise<CreateCourseSectionResult>
  },
  updateSection(input: UpdateCourseSectionInput) {
    return ipcRenderer.invoke('courses:update-section', input) as Promise<void>
  },
  updateLessonMetadata(input: UpdateCourseLessonMetadataInput) {
    return ipcRenderer.invoke('courses:update-lesson-metadata', input) as Promise<void>
  },
  createLesson(input: CreateCourseLessonInput) {
    return ipcRenderer.invoke('courses:create-lesson', input) as Promise<CreateCourseLessonResult>
  },
  updateDraftMetadata(input: UpdateCourseDraftMetadataInput) {
    return ipcRenderer.invoke('courses:update-draft-metadata', input) as Promise<void>
  },
  updateLessonContent(input: UpdateLessonContentInput) {
    return ipcRenderer.invoke('courses:update-lesson-content', input) as Promise<void>
  },
  updateSectionIntro(input: UpdateSectionIntroInput) {
    return ipcRenderer.invoke('courses:update-section-intro', input) as Promise<void>
  },
  removeSectionIntro(input: RemoveSectionIntroInput) {
    return ipcRenderer.invoke('courses:remove-section-intro', input) as Promise<void>
  },
  saveLessonTest(input: SaveLessonTestInput) {
    return ipcRenderer.invoke('courses:save-lesson-test', input) as Promise<void>
  },
  getLessonTestDraft(input: GetLessonTestDraftInput) {
    return ipcRenderer.invoke('courses:get-lesson-test-draft', input) as Promise<SharedTestDefinition | null>
  },
  createSectionTest(input: CreateCourseSectionTestInput) {
    return ipcRenderer.invoke('courses:create-section-test', input) as Promise<CreateCourseSectionTestResult>
  },
  saveSectionTest(input: SaveSectionTestInput) {
    return ipcRenderer.invoke('courses:save-section-test', input) as Promise<void>
  },
  getSectionTestDraft(input: GetSectionTestDraftInput) {
    return ipcRenderer.invoke('courses:get-section-test-draft', input) as Promise<SharedTestDefinition | null>
  },
  updateSectionTestMetadata(input: UpdateCourseSectionTestMetadataInput) {
    return ipcRenderer.invoke('courses:update-section-test-metadata', input) as Promise<void>
  },
  deleteSection(input: DeleteCourseSectionInput) {
    return ipcRenderer.invoke('courses:delete-section', input) as Promise<void>
  },
  deleteLesson(input: DeleteCourseLessonInput) {
    return ipcRenderer.invoke('courses:delete-lesson', input) as Promise<void>
  },
  deleteSectionTest(input: DeleteCourseSectionTestInput) {
    return ipcRenderer.invoke('courses:delete-section-test', input) as Promise<void>
  },
  get(courseId: string, locale?: Locale) {
    return ipcRenderer.invoke('courses:get', courseId, locale) as Promise<CourseDetails | null>
  },
  getDiskUsage(courseId: string) {
    return ipcRenderer.invoke('courses:get-disk-usage', courseId) as Promise<CourseDiskUsage | null>
  },
  list(locale?: Locale) {
    return ipcRenderer.invoke('courses:list', locale) as Promise<CourseSummary[]>
  },
  remove(courseId: string) {
    return ipcRenderer.invoke('courses:remove', courseId) as Promise<void>
  },
  openInFileSystem(courseId: string) {
    return ipcRenderer.invoke('courses:open-in-file-system', courseId) as Promise<void>
  },
  uploadAsset(input: UploadCourseAssetInput) {
    return ipcRenderer.invoke('courses:upload-asset', input) as Promise<UploadCourseAssetResult>
  },
  uploadAssetBytes(input: UploadCourseAssetBytesInput) {
    return ipcRenderer.invoke('courses:upload-asset-bytes', input) as Promise<UploadCourseAssetBytesResult>
  },
  applySvgPreset(input: ApplyCourseSvgPresetInput) {
    return ipcRenderer.invoke('courses:apply-svg-preset', input) as Promise<ApplyCourseSvgPresetResult>
  },
  getVersionHistory(courseId: string) {
    return ipcRenderer.invoke('courses:get-version-history', courseId) as Promise<CourseVersionHistory | null>
  },
  // What committing the draft now would record (release notes), read-only.
  previewDraftChanges(courseId: string) {
    return ipcRenderer.invoke('courses:preview-draft-changes', courseId) as Promise<DraftChangesPreview>
  },
  // Which items the draft changed since its newest version, by id (SLJ-157).
  getDraftChangedItems(courseId: string) {
    return ipcRenderer.invoke('courses:draft-changed-items', courseId) as Promise<DraftChangedItems>
  },
  cutVersion(input: CutCourseVersionInput) {
    return ipcRenderer.invoke('courses:cut-version', input) as Promise<CutCourseVersionResult>
  },
  getUnusedDraftAssets(courseId: string) {
    return ipcRenderer.invoke('courses:get-unused-draft-assets', courseId) as Promise<UnusedDraftAsset[]>
  },
  revertToVersion(input: RevertCourseDraftInput) {
    return ipcRenderer.invoke('courses:revert-to-version', input) as Promise<void>
  },
  publishVersion(input: PublishCourseVersionInput) {
    return ipcRenderer.invoke('courses:publish-version', input) as Promise<void>
  },
})

// Profiles (SLJ-57): create, open and switch restart the app into the chosen
// profile, so their promises never settle in this window.
// Programs (SLJ-32): ordered sets of courses with their own page.
contextBridge.exposeInMainWorld('programs', {
  list(locale: string) {
    return ipcRenderer.invoke('programs:list', locale) as Promise<ProgramSummary[]>
  },
  get(programId: string) {
    return ipcRenderer.invoke('programs:get', programId) as Promise<ProgramManifest>
  },
  create(input: { locale: string; title: string }) {
    return ipcRenderer.invoke('programs:create', input) as Promise<{ programId: string }>
  },
  update(manifest: ProgramManifest) {
    return ipcRenderer.invoke('programs:update', manifest) as Promise<void>
  },
  uploadImage(programId: string) {
    return ipcRenderer.invoke('programs:upload-image', programId) as Promise<{ filename: string } | null>
  },
  remove(programId: string) {
    return ipcRenderer.invoke('programs:remove', programId) as Promise<void>
  },
  publish(programId: string) {
    return ipcRenderer.invoke('programs:publish', programId) as Promise<{ code: string }>
  },
  getSharing(programId: string) {
    return ipcRenderer.invoke('programs:get-sharing', programId) as Promise<ProgramSharingInfo>
  },
  markSeen(programId: string) {
    return ipcRenderer.invoke('programs:mark-seen', programId) as Promise<void>
  },
  peekCourse(code: string) {
    return ipcRenderer.invoke('programs:peek-course', code) as Promise<PeekCourseResult>
  },
})

// Channels (SLJ-31): the profile's own, and a course's.
contextBridge.exposeInMainWorld('channels', {
  own() {
    return ipcRenderer.invoke('channels:own') as Promise<{ programId: string }>
  },
  setCourseListed(input: { courseId: string; listed: boolean }) {
    return ipcRenderer.invoke('channels:set-course-listed', input) as Promise<void>
  },
  getForCourse(courseId: string) {
    return ipcRenderer.invoke('channels:get-for-course', courseId) as Promise<ChannelForCourse | null>
  },
})

// Keep sharing in the background (SLJ-129): whether this system can (a menu
// bar icon), and main asking "Keep sharing while Znamo is closed?" when the
// window is closed. The answer goes through preferences.set. Returns a
// function that stops listening.
contextBridge.exposeInMainWorld('background', {
  isSupported: process.platform === 'darwin' || process.platform === 'win32',
  onAskKeepSharing(callback: () => void) {
    const listener = () => callback()
    ipcRenderer.on('background:ask-keep-sharing', listener)
    return () => {
      ipcRenderer.removeListener('background:ask-keep-sharing', listener)
    }
  },
})

// The window's tabs (SLJ-12): main forwarding ⌘W / Ctrl+W, which closes the
// active tab, and closing the window when only one tab is left. Returns a
// function that stops listening.
contextBridge.exposeInMainWorld('appWindow', {
  close() {
    return ipcRenderer.invoke('window:close') as Promise<void>
  },
  onCloseTabRequest(callback: () => void) {
    const listener = () => callback()
    ipcRenderer.on('window:close-tab', listener)
    return () => {
      ipcRenderer.removeListener('window:close-tab', listener)
    }
  },
  // `znamo://` links for the app to open (SLJ-8, SLJ-60): clicked in the
  // window, in another app, or the one that launched it. Main keeps them
  // until taken, and says when one is waiting.
  takeAppLinks() {
    return ipcRenderer.invoke('window:take-app-links') as Promise<{ newTab: boolean; url: string }[]>
  },
  onAppLinksWaiting(callback: () => void) {
    const listener = () => callback()
    ipcRenderer.on('window:app-links-waiting', listener)
    return () => {
      ipcRenderer.removeListener('window:app-links-waiting', listener)
    }
  },
})

// Agents (SLJ-68): the MCP server's switch and token (Settings → Agents), and
// main saying an agent changed courses or programs, so what's on screen is
// read again. `onChanged` returns a function that stops listening.
contextBridge.exposeInMainWorld('mcp', {
  getStatus() {
    return ipcRenderer.invoke('mcp:get-status') as Promise<McpStatus>
  },
  onChanged(callback: () => void) {
    const listener = () => callback()
    ipcRenderer.on('mcp:changed', listener)
    return () => {
      ipcRenderer.removeListener('mcp:changed', listener)
    }
  },
  regenerateToken() {
    return ipcRenderer.invoke('mcp:regenerate-token') as Promise<McpStatus>
  },
  setEnabled(enabled: boolean) {
    return ipcRenderer.invoke('mcp:set-enabled', enabled) as Promise<McpStatus>
  },
})

// "My seeders" (SLJ-188): the teacher's own seeders, which keep what they
// publish online while this computer is off.
contextBridge.exposeInMainWorld('seeders', {
  add(pairingCode: string, name: string) {
    return ipcRenderer.invoke('seeders:add', pairingCode, name) as Promise<{ key: string }>
  },
  keptOnlineBy(target: { courseId: string } | { programId: string }) {
    return ipcRenderer.invoke('seeders:kept-online-by', target) as Promise<KeptOnlineBy[]>
  },
  list() {
    return ipcRenderer.invoke('seeders:list') as Promise<SeederInfo[]>
  },
  onChanged(callback: () => void) {
    const listener = () => callback()
    ipcRenderer.on('seeders:changed', listener)
    return () => {
      ipcRenderer.removeListener('seeders:changed', listener)
    }
  },
  remove(key: string) {
    return ipcRenderer.invoke('seeders:remove', key) as Promise<void>
  },
  rename(key: string, name: string) {
    return ipcRenderer.invoke('seeders:rename', key, name) as Promise<void>
  },
})

// Course boards (SLJ-149): a course's messages, the teacher's moderation,
// and this profile's board settings.
contextBridge.exposeInMainWorld('boards', {
  get(courseId: string) {
    return ipcRenderer.invoke('boards:get', courseId) as Promise<CourseBoard>
  },
  getSettings() {
    return ipcRenderer.invoke('boards:get-settings') as Promise<BoardSettings>
  },
  listUnread() {
    return ipcRenderer.invoke('boards:list-unread') as Promise<Record<string, number>>
  },
  markRead(courseId: string) {
    return ipcRenderer.invoke('boards:mark-read', courseId) as Promise<void>
  },
  moderate(courseId: string, changes: BoardModerationChanges) {
    return ipcRenderer.invoke('boards:moderate', courseId, changes) as Promise<void>
  },
  onChanged(callback: (courseId: string) => void) {
    const listener = (_event: unknown, courseId: string) => callback(courseId)
    ipcRenderer.on('boards:changed', listener)
    return () => {
      ipcRenderer.removeListener('boards:changed', listener)
    }
  },
  post(courseId: string, text: string) {
    return ipcRenderer.invoke('boards:post', courseId, text) as Promise<BoardMessage>
  },
  readOlder(courseId: string, before: BoardCursor) {
    return ipcRenderer.invoke('boards:read-older', courseId, before) as Promise<BoardMessage[]>
  },
  setSettings(changes: Partial<Pick<BoardSettings, 'enabled' | 'name' | 'ownLimitBytes'>>) {
    return ipcRenderer.invoke('boards:set-settings', changes) as Promise<BoardSettings>
  },
  setShown(courseId: string, shown: boolean) {
    return ipcRenderer.invoke('boards:set-shown', courseId, shown) as Promise<void>
  },
})

// Course activity (SLJ-168): the teacher's counts for their courses, and
// whether this profile shares its own.
contextBridge.exposeInMainWorld('activity', {
  get(courseId: string) {
    return ipcRenderer.invoke('activity:get', courseId) as Promise<CourseActivity>
  },
  getSettings() {
    return ipcRenderer.invoke('activity:get-settings') as Promise<ActivitySettings>
  },
  list() {
    return ipcRenderer.invoke('activity:list') as Promise<Record<string, ActivitySummary>>
  },
  onChanged(callback: (courseId: string) => void) {
    const listener = (_event: unknown, courseId: string) => callback(courseId)
    ipcRenderer.on('activity:changed', listener)
    return () => {
      ipcRenderer.removeListener('activity:changed', listener)
    }
  },
  setSettings(changes: ActivitySettings) {
    return ipcRenderer.invoke('activity:set-settings', changes) as Promise<ActivitySettings>
  },
})

// The student's own progress through their courses (SLJ-50).
contextBridge.exposeInMainWorld('progress', {
  get() {
    return ipcRenderer.invoke('progress:get') as Promise<CourseProgressState>
  },
  recordOpened(courseId: string) {
    return ipcRenderer.invoke('progress:record-opened', courseId) as Promise<void>
  },
  recordStepDone(input: { courseId: string; stepId: string }) {
    return ipcRenderer.invoke('progress:record-step-done', input) as Promise<void>
  },
  recordReachedEnd(courseId: string) {
    return ipcRenderer.invoke('progress:record-reached-end', courseId) as Promise<void>
  },
  recordTestResult(input: RecordTestResultInput) {
    return ipcRenderer.invoke('progress:record-test-result', input) as Promise<void>
  },
  recordFirstTry(input: { courseId: string; isCorrect: boolean }) {
    return ipcRenderer.invoke('progress:record-first-try', input) as Promise<CourseSpree | null>
  },
  setFavorite(input: { courseId: string; favorite: boolean }) {
    return ipcRenderer.invoke('progress:set-favorite', input) as Promise<void>
  },
  setProgramFavorite(input: { favorite: boolean; programId: string }) {
    return ipcRenderer.invoke('progress:set-program-favorite', input) as Promise<void>
  },
  clearCourse(courseId: string) {
    return ipcRenderer.invoke('progress:clear-course', courseId) as Promise<void>
  },
})

// Courses maintained by several publishers (SLJ-11).
// Publishers (SLJ-108): the profile's address book of Publisher IDs.
contextBridge.exposeInMainWorld('publishers', {
  list(locale: string) {
    return ipcRenderer.invoke('publishers:list', locale) as Promise<PublisherEntry[]>
  },
  save(input: { label: string | null; publisherId: string }) {
    return ipcRenderer.invoke('publishers:save', input) as Promise<void>
  },
  remove(publisherId: string) {
    return ipcRenderer.invoke('publishers:remove', publisherId) as Promise<void>
  },
})

contextBridge.exposeInMainWorld('maintainers', {
  // `publisherId`: the one person the invite is for (SLJ-67).
  invite(input: { courseId: string; publisherId: string }) {
    return ipcRenderer.invoke('maintainers:invite', input) as Promise<{ code: string }>
  },
  accept(code: string) {
    return ipcRenderer.invoke('maintainers:accept', code) as Promise<{ publicId: string }>
  },
  startSharing(input: { courseId: string; quorum: number }) {
    return ipcRenderer.invoke('maintainers:start-sharing', input) as Promise<void>
  },
  proposeChange(input: { courseId: string; publisherIds: string[]; quorum: number }) {
    return ipcRenderer.invoke('maintainers:propose-change', input) as Promise<void>
  },
  get(courseId: string) {
    return ipcRenderer.invoke('maintainers:get', courseId) as Promise<MaintainersInfo | null>
  },
  listApprovals() {
    return ipcRenderer.invoke('maintainers:list-approvals') as Promise<ApprovalsList>
  },
  review(input: { hash: string; publicId: string }) {
    return ipcRenderer.invoke('maintainers:review', input) as Promise<ProposalReview>
  },
  approve(input: { hash: string; publicId: string }) {
    return ipcRenderer.invoke('maintainers:approve', input) as Promise<void>
  },
  preview(input: { hash: string; publicId: string }) {
    return ipcRenderer.invoke('maintainers:preview', input) as Promise<{ courseId: string }>
  },
  requestChanges(input: { hash: string; note: string; publicId: string }) {
    return ipcRenderer.invoke('maintainers:request-changes', input) as Promise<void>
  },
  withdraw(input: { hash: string; publicId: string }) {
    return ipcRenderer.invoke('maintainers:withdraw', input) as Promise<void>
  },
})

contextBridge.exposeInMainWorld('profiles', {
  getState() {
    return ipcRenderer.invoke('profiles:get-state') as Promise<ProfilesState>
  },
  create(input: { locale?: string; name: string }) {
    return ipcRenderer.invoke('profiles:create', input) as Promise<void>
  },
  open(profileId: string) {
    return ipcRenderer.invoke('profiles:open', profileId) as Promise<void>
  },
  switchProfile() {
    return ipcRenderer.invoke('profiles:switch') as Promise<void>
  },
  getRemovalSummary() {
    return ipcRenderer.invoke('profiles:get-removal-summary') as Promise<ProfileRemovalSummary>
  },
  openCoursesFolder() {
    return ipcRenderer.invoke('profiles:open-courses-folder') as Promise<void>
  },
  removeCurrent(password?: string) {
    return ipcRenderer.invoke('profiles:remove-current', password) as Promise<RemoveProfileResult>
  },
})

contextBridge.exposeInMainWorld('sharing', {
  getCreatorKey() {
    return ipcRenderer.invoke('sharing:get-creator-key') as Promise<string>
  },
  getIdentityStatus() {
    return ipcRenderer.invoke('sharing:get-identity-status') as Promise<IdentityStatus>
  },
  setUpIdentity(password: string) {
    return ipcRenderer.invoke('sharing:set-up-identity', password) as Promise<SetUpIdentityResult>
  },
  unlockIdentity(password: string) {
    return ipcRenderer.invoke('sharing:unlock-identity', password) as Promise<UnlockIdentityResult>
  },
  openWithoutPublishing() {
    return ipcRenderer.invoke('sharing:open-without-publishing') as Promise<void>
  },
  revealIdentityFile() {
    return ipcRenderer.invoke('sharing:reveal-identity-file') as Promise<void>
  },
  chooseIdentityFile() {
    return ipcRenderer.invoke('sharing:choose-identity-file') as Promise<ChooseIdentityFileResult>
  },
  restoreIdentity(password: string) {
    return ipcRenderer.invoke('sharing:restore-identity', password) as Promise<RestoreIdentityResult>
  },
  getIdentityRestoreStatus() {
    return ipcRenderer.invoke('sharing:get-identity-restore-status') as Promise<IdentityRestoreStatus>
  },
  searchRestoredCourses() {
    return ipcRenderer.invoke('sharing:search-restored-courses') as Promise<void>
  },
  getCourseSharing(courseId: string) {
    return ipcRenderer.invoke('sharing:get-course-sharing', courseId) as Promise<CourseSharingInfo>
  },
  listCourseUpdates() {
    return ipcRenderer.invoke('sharing:list-course-updates') as Promise<Record<string, CourseUpdateInfo>>
  },
  // "Check for updates" (SLJ-184): asks now and says what it found.
  checkCourseUpdate(courseId: string) {
    return ipcRenderer.invoke('sharing:check-course-update', courseId) as Promise<CourseUpdateCheck>
  },
  applyCourseUpdate(courseId: string, transferId?: string) {
    return ipcRenderer.invoke('sharing:apply-course-update', courseId, transferId) as Promise<ApplyCourseUpdateResult>
  },
  getTransfer(transferId: string) {
    return ipcRenderer.invoke('sharing:get-transfer', transferId) as Promise<TransferInfo | null>
  },
  cancelTransfer(transferId: string) {
    return ipcRenderer.invoke('sharing:cancel-transfer', transferId) as Promise<void>
  },
  switchCourseVersion(courseId: string, version: string) {
    return ipcRenderer.invoke('sharing:switch-course-version', courseId, version) as Promise<void>
  },
  finishOnVersion(courseId: string) {
    return ipcRenderer.invoke('sharing:finish-on-version', courseId) as Promise<void>
  },
  // What a code is, before importing it (SLJ-153): found, nobody online, or
  // not Znamo's.
  findCode(code: string) {
    return ipcRenderer.invoke('sharing:find-code', code) as Promise<FoundCode>
  },
  importCourse(input: ImportCourseInput) {
    return ipcRenderer.invoke('sharing:import-course', input) as Promise<ImportCourseResult>
  },
  // Imports running or waiting, also those a restart picked up again (SLJ-128).
  listImports() {
    return ipcRenderer.invoke('sharing:list-imports') as Promise<RunningImport[]>
  },
})
