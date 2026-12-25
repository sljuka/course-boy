/// <reference types="vite-plugin-electron/electron-env" />

declare namespace NodeJS {
  interface ProcessEnv {
    /**
     * The built directory structure
     *
     * ```tree
     * ├─┬─┬ dist
     * │ │ └── index.html
     * │ │
     * │ ├─┬ dist-electron
     * │ │ ├── main.js
     * │ │ └── preload.js
     * │
     * ```
     */
    APP_ROOT: string
    /** /dist/ or /public/ */
    VITE_PUBLIC: string
  }
}

// Used in Renderer process, expose in `preload.ts`
interface Window {
  courses: {
    createDraft: (
      input: import('@znamo/course/course-package').CreateCourseDraftInput,
    ) => Promise<import('@znamo/course/course-package').CreateCourseDraftResult>
    createSection: (
      input: import('@znamo/course/course-package').CreateCourseSectionInput,
    ) => Promise<import('@znamo/course/course-package').CreateCourseSectionResult>
    updateSection: (
      input: import('@znamo/course/course-package').UpdateCourseSectionInput,
    ) => Promise<void>
    updateLessonMetadata: (
      input: import('@znamo/course/course-package').UpdateCourseLessonMetadataInput,
    ) => Promise<void>
    createLesson: (
      input: import('@znamo/course/course-package').CreateCourseLessonInput,
    ) => Promise<import('@znamo/course/course-package').CreateCourseLessonResult>
    updateDraftMetadata: (
      input: import('@znamo/course/course-package').UpdateCourseDraftMetadataInput,
    ) => Promise<void>
    updateLessonContent: (
      input: import('@znamo/course/course-package').UpdateLessonContentInput,
    ) => Promise<void>
    updateSectionIntro: (
      input: import('@znamo/course/course-package').UpdateSectionIntroInput,
    ) => Promise<void>
    removeSectionIntro: (
      input: import('@znamo/course/course-package').RemoveSectionIntroInput,
    ) => Promise<void>
    saveLessonTest: (
      input: import('@znamo/course/course-package').SaveLessonTestInput,
    ) => Promise<void>
    getLessonTestDraft: (
      input: import('@znamo/course/course-package').GetLessonTestDraftInput,
    ) => Promise<import('@znamo/course/course-package').SharedTestDefinition | null>
    createSectionTest: (
      input: import('@znamo/course/course-package').CreateCourseSectionTestInput,
    ) => Promise<import('@znamo/course/course-package').CreateCourseSectionTestResult>
    saveSectionTest: (
      input: import('@znamo/course/course-package').SaveSectionTestInput,
    ) => Promise<void>
    getSectionTestDraft: (
      input: import('@znamo/course/course-package').GetSectionTestDraftInput,
    ) => Promise<import('@znamo/course/course-package').SharedTestDefinition | null>
    updateSectionTestMetadata: (
      input: import('@znamo/course/course-package').UpdateCourseSectionTestMetadataInput,
    ) => Promise<void>
    deleteSection: (
      input: import('@znamo/course/course-package').DeleteCourseSectionInput,
    ) => Promise<void>
    deleteLesson: (
      input: import('@znamo/course/course-package').DeleteCourseLessonInput,
    ) => Promise<void>
    deleteSectionTest: (
      input: import('@znamo/course/course-package').DeleteCourseSectionTestInput,
    ) => Promise<void>
    get: (
      courseId: string,
      locale?: import('../src/lib/i18n').Locale,
    ) => Promise<import('@znamo/course/course-package').CourseDetails | null>
    getDiskUsage: (courseId: string) => Promise<import('@znamo/course/course-package').CourseDiskUsage | null>
    list: (
      locale?: import('../src/lib/i18n').Locale,
    ) => Promise<import('@znamo/course/course-package').CourseSummary[]>
    remove: (courseId: string) => Promise<void>
    openInFileSystem: (courseId: string) => Promise<void>
    uploadAsset: (
      input: import('@znamo/course/course-package').UploadCourseAssetInput,
    ) => Promise<import('@znamo/course/course-package').UploadCourseAssetResult>
    uploadAssetBytes: (
      input: import('@znamo/course/course-package').UploadCourseAssetBytesInput,
    ) => Promise<import('@znamo/course/course-package').UploadCourseAssetBytesResult>
    applySvgPreset: (
      input: import('@znamo/course/course-package').ApplyCourseSvgPresetInput,
    ) => Promise<import('@znamo/course/course-package').ApplyCourseSvgPresetResult>
    getVersionHistory: (
      courseId: string,
    ) => Promise<import('@znamo/course/course-package').CourseVersionHistory | null>
    previewDraftChanges: (
      courseId: string,
    ) => Promise<import('@znamo/course/course-package').DraftChangesPreview>
    getDraftChangedItems: (
      courseId: string,
    ) => Promise<import('@znamo/course/course-package').DraftChangedItems>
    cutVersion: (
      input: import('@znamo/course/course-package').CutCourseVersionInput,
    ) => Promise<import('@znamo/course/course-package').CutCourseVersionResult>
    getUnusedDraftAssets: (
      courseId: string,
    ) => Promise<import('@znamo/course/course-package').UnusedDraftAsset[]>
    revertToVersion: (
      input: import('@znamo/course/course-package').RevertCourseDraftInput,
    ) => Promise<void>
    publishVersion: (
      input: import('@znamo/course/course-package').PublishCourseVersionInput,
    ) => Promise<void>
  }
  maintainers: {
    invite: (input: { courseId: string; publisherId: string }) => Promise<{ code: string }>
    accept: (code: string) => Promise<{ publicId: string }>
    startSharing: (input: { courseId: string; quorum: number }) => Promise<void>
    proposeChange: (input: { courseId: string; publisherIds: string[]; quorum: number }) => Promise<void>
    get: (courseId: string) => Promise<import('@znamo/course/maintainers').MaintainersInfo | null>
    listApprovals: () => Promise<import('@znamo/course/maintainers').ApprovalsList>
    review: (input: { hash: string; publicId: string }) => Promise<import('@znamo/course/maintainers').ProposalReview>
    approve: (input: { hash: string; publicId: string }) => Promise<void>
    preview: (input: { hash: string; publicId: string }) => Promise<{ courseId: string }>
    requestChanges: (input: { hash: string; note: string; publicId: string }) => Promise<void>
    withdraw: (input: { hash: string; publicId: string }) => Promise<void>
  }
  // Publishers (SLJ-108): the profile's address book of Publisher IDs.
  publishers: {
    list: (locale: string) => Promise<import('@znamo/course/publishers').PublisherEntry[]>
    save: (input: { label: string | null; publisherId: string }) => Promise<void>
    remove: (publisherId: string) => Promise<void>
  }
  preferences: {
    get: () => Promise<import('../src/lib/preferences').UserPreferences>
    resetOnboarding: () => Promise<import('../src/lib/preferences').UserPreferences>
    set: (
      preferences: Partial<import('../src/lib/preferences').UserPreferences>,
    ) => Promise<import('../src/lib/preferences').UserPreferences>
  }
  programs: {
    list: (locale: string) => Promise<import('@znamo/course/program-package').ProgramSummary[]>
    get: (programId: string) => Promise<import('@znamo/course/program-package').ProgramManifest>
    create: (input: { locale: string; title: string }) => Promise<{ programId: string }>
    update: (manifest: import('@znamo/course/program-package').ProgramManifest) => Promise<void>
    uploadImage: (programId: string) => Promise<{ filename: string } | null>
    remove: (programId: string) => Promise<void>
    publish: (programId: string) => Promise<{ code: string }>
    getSharing: (programId: string) => Promise<import('@znamo/course/program-package').ProgramSharingInfo>
    markSeen: (programId: string) => Promise<void>
    peekCourse: (code: string) => Promise<import('@znamo/course/program-package').PeekCourseResult>
  }
  // Keep sharing in the background (SLJ-129).
  background: {
    isSupported: boolean
    onAskKeepSharing: (callback: () => void) => () => void
  }
  // The window's tabs (SLJ-12): ⌘W closes the active tab.
  appWindow: {
    close: () => Promise<void>
    onCloseTabRequest: (callback: () => void) => () => void
    // `znamo://` links for the app to open (SLJ-8, SLJ-60), kept by main
    // until taken; `onAppLinksWaiting` says one arrived.
    takeAppLinks: () => Promise<{ newTab: boolean; url: string }[]>
    onAppLinksWaiting: (callback: () => void) => () => void
  }
  // Agents (SLJ-68): the MCP server in Settings → Agents.
  boards: {
    get: (courseId: string) => Promise<import('@znamo/course/course-board').CourseBoard>
    getSettings: () => Promise<import('@znamo/course/course-board').BoardSettings>
    listUnread: () => Promise<Record<string, number>>
    markRead: (courseId: string) => Promise<void>
    moderate: (courseId: string, changes: import('@znamo/course/course-board').BoardModerationChanges) => Promise<void>
    onChanged: (callback: (courseId: string) => void) => () => void
    post: (courseId: string, text: string) => Promise<import('@znamo/course/course-board').BoardMessage>
    readOlder: (
      courseId: string,
      before: import('@znamo/course/course-board').BoardCursor,
    ) => Promise<import('@znamo/course/course-board').BoardMessage[]>
    setSettings: (
      changes: Partial<Pick<import('@znamo/course/course-board').BoardSettings, 'enabled' | 'name' | 'ownLimitBytes'>>,
    ) => Promise<import('@znamo/course/course-board').BoardSettings>
    setShown: (courseId: string, shown: boolean) => Promise<void>
  }
  // "My seeders" (SLJ-188): electron/seeders.ts, through preload.ts.
  seeders: {
    add: (pairingCode: string, name: string) => Promise<{ key: string }>
    keptOnlineBy: (
      target: { courseId: string } | { programId: string },
    ) => Promise<import('../src/lib/seeders').KeptOnlineBy[]>
    list: () => Promise<import('../src/lib/seeders').SeederInfo[]>
    onChanged: (callback: () => void) => () => void
    remove: (key: string) => Promise<void>
    rename: (key: string, name: string) => Promise<void>
  }
  // Course activity (SLJ-168).
  activity: {
    get: (courseId: string) => Promise<import('@znamo/course/course-activity').CourseActivity>
    getSettings: () => Promise<import('@znamo/course/course-activity').ActivitySettings>
    list: () => Promise<Record<string, import('@znamo/course/course-activity').ActivitySummary>>
    onChanged: (callback: (courseId: string) => void) => () => void
    setSettings: (
      changes: import('@znamo/course/course-activity').ActivitySettings,
    ) => Promise<import('@znamo/course/course-activity').ActivitySettings>
  }
  mcp: {
    getStatus: () => Promise<import('../src/lib/mcp').McpStatus>
    onChanged: (callback: () => void) => () => void
    regenerateToken: () => Promise<import('../src/lib/mcp').McpStatus>
    setEnabled: (enabled: boolean) => Promise<import('../src/lib/mcp').McpStatus>
  }
  // Channels (SLJ-31): the profile's own, and a course's.
  channels: {
    own: () => Promise<{ programId: string }>
    setCourseListed: (input: { courseId: string; listed: boolean }) => Promise<void>
    getForCourse: (courseId: string) => Promise<import('@znamo/course/channels').ChannelForCourse | null>
  }
  progress: {
    get: () => Promise<import('@znamo/course/course-progress').CourseProgressState>
    recordOpened: (courseId: string) => Promise<void>
    recordStepDone: (input: { courseId: string; stepId: string }) => Promise<void>
    // The student moved past the course's last step (SLJ-168).
    recordReachedEnd: (courseId: string) => Promise<void>
    recordTestResult: (input: import('@znamo/course/course-progress').RecordTestResultInput) => Promise<void>
    // The course's spree after it, or null in a teacher's preview (not kept).
    recordFirstTry: (input: {
      courseId: string
      isCorrect: boolean
    }) => Promise<import('@znamo/course/course-progress').CourseSpree | null>
    setFavorite: (input: { courseId: string; favorite: boolean }) => Promise<void>
    setProgramFavorite: (input: { favorite: boolean; programId: string }) => Promise<void>
    clearCourse: (courseId: string) => Promise<void>
  }
  profiles: {
    getState: () => Promise<import('../src/lib/profiles').ProfilesState>
    create: (input: { locale?: string; name: string }) => Promise<void>
    open: (profileId: string) => Promise<void>
    switchProfile: () => Promise<void>
    getRemovalSummary: () => Promise<import('../src/lib/profiles').ProfileRemovalSummary>
    openCoursesFolder: () => Promise<void>
    removeCurrent: (password?: string) => Promise<import('../src/lib/profiles').RemoveProfileResult>
  }
  sharing: {
    getCreatorKey: () => Promise<string>
    getIdentityStatus: () => Promise<import('@znamo/course/publisher-identity').IdentityStatus>
    setUpIdentity: (password: string) => Promise<import('@znamo/course/publisher-identity').SetUpIdentityResult>
    unlockIdentity: (password: string) => Promise<import('@znamo/course/publisher-identity').UnlockIdentityResult>
    openWithoutPublishing: () => Promise<void>
    revealIdentityFile: () => Promise<void>
    chooseIdentityFile: () => Promise<import('@znamo/course/publisher-identity').ChooseIdentityFileResult>
    restoreIdentity: (password: string) => Promise<import('@znamo/course/publisher-identity').RestoreIdentityResult>
    getIdentityRestoreStatus: () => Promise<import('@znamo/course/publisher-identity').IdentityRestoreStatus>
    searchRestoredCourses: () => Promise<void>
    getCourseSharing: (courseId: string) => Promise<import('@znamo/course/sharing').CourseSharingInfo>
    listCourseUpdates: () => Promise<Record<string, import('@znamo/course/sharing').CourseUpdateInfo>>
    checkCourseUpdate: (courseId: string) => Promise<import('@znamo/course/sharing').CourseUpdateCheck>
    applyCourseUpdate: (
      courseId: string,
      transferId?: string,
    ) => Promise<import('@znamo/course/sharing').ApplyCourseUpdateResult>
    getTransfer: (transferId: string) => Promise<import('@znamo/course/sharing').TransferInfo | null>
    cancelTransfer: (transferId: string) => Promise<void>
    finishOnVersion: (courseId: string) => Promise<void>
    switchCourseVersion: (courseId: string, version: string) => Promise<void>
    findCode: (code: string) => Promise<import('@znamo/course/sharing').FoundCode>
    importCourse: (
      input: import('@znamo/course/sharing').ImportCourseInput,
    ) => Promise<import('@znamo/course/sharing').ImportCourseResult>
    listImports: () => Promise<import('@znamo/course/sharing').RunningImport[]>
  }
}
