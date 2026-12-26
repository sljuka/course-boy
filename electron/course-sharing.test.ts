import { describe, expect, it, vi } from 'vitest'

import {
  createCourseSharing,
  describeUpdate,
  evaluateRemoteVersion,
  type CourseSharingState,
  type CourseSharingWorker,
} from './course-sharing'

function setup({
  consent = true,
  published = [] as string[],
  initial = { followed: {}, published: {} } as CourseSharingState,
  worker: workerOverrides = {} as Partial<CourseSharingWorker>,
  installedVersion = '0.1',
} = {}) {
  let state = initial
  let hasConsent = consent
  const timers: { callback: () => void; delayMs: number; cancelled: boolean }[] = []
  const worker: CourseSharingWorker = {
    checkUpdate: vi.fn(async () => ({ changelog: [], courseId: null, source: null, version: null })),
    downloadUpdate: vi.fn(async () => ({ changedFiles: [] })),
    followCourse: vi.fn(async () => {}),
    getPeers: vi.fn(async () => 2),
    importCourse: vi.fn(async () => ({ courseId: 'course-b', driveKey: 'drive-b', publisherId: 'teacher' })),
    publishCourse: vi.fn(async (courseId: string) => `code-${courseId}`),
    stopSharing: vi.fn(async () => {}),
    ...workerOverrides,
  }
  const sharing = createCourseSharing({
    applyUpdateFiles: async (_expected, download) => download('/staging'),
    hasConsent: () => hasConsent,
    listInstalledVersions: async () => ({ current: installedVersion, versions: [installedVersion] }),
    readInstalledVersion: async () => installedVersion,
    switchInstalledVersion: async () => {},
    listPublishedCourseIds: async () => published,
    now: () => new Date('2026-10-03T10:00:00Z'),
    setTimer: (callback, delayMs) => {
      const timer = { callback, cancelled: false, delayMs }
      timers.push(timer)
      return { cancel: () => (timer.cancelled = true) }
    },
    store: { read: () => state, write: (next) => (state = next) },
    worker,
  })

  return {
    giveConsent: () => (hasConsent = true),
    sharing,
    state: () => state,
    timers,
    worker,
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('course sharing: teacher', () => {
  it('shares a published course in the background and keeps its code', async () => {
    const { sharing, state, worker } = setup()

    sharing.onPublished('course-a')
    expect(sharing.getInfo('course-a').status).toBe('sharing')
    await flush()

    expect(worker.publishCourse).toHaveBeenCalledWith('course-a')
    expect(sharing.getInfo('course-a')).toMatchObject({ code: 'code-course-a', status: 'shared' })
    expect(state().published['course-a']).toEqual({ code: 'code-course-a' })
  })

  it("shares nothing until the teacher has given the sharing consent, then shares what's published", async () => {
    const { giveConsent, sharing, worker } = setup({ consent: false, published: ['course-a'] })

    await sharing.start()
    sharing.onPublished('course-a')
    await flush()
    expect(worker.publishCourse).not.toHaveBeenCalled()
    expect(sharing.getInfo('course-a')).toMatchObject({ code: null, status: 'not-shared' })

    giveConsent()
    sharing.onConsentGiven()
    await flush()
    expect(worker.publishCourse).toHaveBeenCalledWith('course-a')
  })

  it('reshares every published course at startup', async () => {
    const { sharing, worker } = setup({ published: ['course-a', 'course-c'] })

    await sharing.start()

    expect(worker.publishCourse).toHaveBeenCalledWith('course-a')
    expect(worker.publishCourse).toHaveBeenCalledWith('course-c')
  })

  it('keeps a known code while waiting, and retries a failed share with a growing delay', async () => {
    const publishCourse = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue('code-course-a')
    const { sharing, timers } = setup({
      initial: { followed: {}, published: { 'course-a': { code: 'code-course-a' } } },
      worker: { publishCourse },
    })

    sharing.onPublished('course-a')
    await flush()
    expect(sharing.getInfo('course-a')).toMatchObject({ code: 'code-course-a', status: 'waiting' })
    expect(timers.at(-1)?.delayMs).toBe(30_000)

    timers.at(-1)!.callback()
    await flush()
    expect(timers.at(-1)?.delayMs).toBe(60_000)

    timers.at(-1)!.callback()
    await flush()
    expect(sharing.getInfo('course-a').status).toBe('shared')
  })

  it('shares again when a version is published while a share is still running', async () => {
    let finishFirst!: () => void
    const publishCourse = vi
      .fn()
      .mockImplementationOnce(() => new Promise<string>((resolve) => (finishFirst = () => resolve('code'))))
      .mockResolvedValue('code')
    const { sharing } = setup({ worker: { publishCourse } })

    sharing.onPublished('course-a')
    sharing.onPublished('course-a')
    expect(publishCourse).toHaveBeenCalledTimes(1)

    finishFirst()
    await flush()
    await flush()
    expect(publishCourse).toHaveBeenCalledTimes(2)
  })
})

describe('course sharing: student', () => {
  it('records where an imported course came from: the code used, not its files', async () => {
    const { sharing, state } = setup()

    await expect(sharing.importCourse('drive-b')).resolves.toEqual({ courseId: 'course-b' })

    expect(state().followed['course-b']).toEqual({
      driveKey: 'drive-b',
      followedSince: '2026-10-03T10:00:00.000Z',
      publisherId: 'teacher',
    })
  })

  // Importing a course that's already here (a code entered twice) returns it
  // at once and keeps its record, import date included.
  it('keeps an already imported course as it is', async () => {
    const followed = { driveKey: 'drive-b', followedSince: '2026-09-01T00:00:00.000Z', publisherId: 'teacher' }
    const { sharing, state } = setup({
      initial: { followed: { 'course-b': followed }, published: {} },
      worker: {
        importCourse: vi.fn(async () => ({ alreadyImported: true, courseId: 'course-b', driveKey: 'drive-b', publisherId: '' })),
      },
    })

    await expect(sharing.importCourse('drive-b')).resolves.toEqual({ courseId: 'course-b' })
    expect(state().followed['course-b']).toEqual(followed)
  })

  // SLJ-115: the built-in course, installed from the app's snapshot, is
  // followed from where it's published; once it has a record (it may have
  // moved since), that record stays.
  it('follows the built-in course from its published code, once', async () => {
    const { sharing, state, worker } = setup()

    sharing.followBuiltIn({ courseId: 'built-in', driveKey: 'drive-built-in', publisherId: 'project' })
    await sharing.start()

    expect(state().followed['built-in']).toMatchObject({
      driveKey: 'drive-built-in',
      followedSince: '2026-10-03T10:00:00.000Z',
      publisherId: 'project',
    })
    expect(worker.followCourse).toHaveBeenCalledWith('drive-built-in')
    expect(worker.checkUpdate).toHaveBeenCalledWith('drive-built-in')

    const moved = { ...state().followed['built-in'], driveKey: 'drive-moved', previousDriveKeys: ['drive-built-in'] }
    const later = setup({ initial: { followed: { 'built-in': moved }, published: {} } })
    later.sharing.followBuiltIn({ courseId: 'built-in', driveKey: 'drive-built-in', publisherId: 'project' })
    expect(later.state().followed['built-in']).toEqual(moved)
  })

  it('follows every imported course again at startup', async () => {
    const { sharing, worker } = setup({
      initial: {
        followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: '' } },
        published: {},
      },
    })

    await sharing.start()

    expect(worker.followCourse).toHaveBeenCalledWith('drive-b')
    expect(sharing.getInfo('course-b').status).toBe('shared')
  })

  it("gives a student the code an imported course came with, to pass on, and its import date", async () => {
    const { sharing } = setup()
    await sharing.importCourse('drive-b')

    expect(sharing.getInfo('course-b')).toMatchObject({
      code: 'drive-b',
      importedAt: '2026-10-03T10:00:00.000Z',
    })
  })

  it('counts connected peers only while the course is shared from this device', async () => {
    const { sharing, worker } = setup({
      initial: {
        followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: '' } },
        published: {},
      },
    })

    expect(await sharing.getPeers('course-b')).toBeNull()
    await sharing.start()
    expect(await sharing.getPeers('course-b')).toBe(2)
    expect(worker.getPeers).toHaveBeenCalledWith({ driveKey: 'drive-b' })
    expect(await sharing.getPeers('unknown')).toBeNull()
  })

  // A course maintained with others is shared from its own drive (SLJ-11):
  // the worker gets its code too, to find it there.
  it('asks for a published course by its id and its code', async () => {
    const { sharing, worker } = setup({
      initial: { followed: {}, published: { 'course-a': { code: 'code-a' } } },
    })
    sharing.onPublished('course-a')
    await flush()
    expect(sharing.getInfo('course-a').status).toBe('shared')
    await sharing.getPeers('course-a')
    expect(worker.getPeers).toHaveBeenCalledWith({ courseId: 'course-a', driveKey: 'code-course-a' })
  })

  it('gives no code for a course the teacher shared only with chosen students', () => {
    const { sharing } = setup({
      initial: {
        followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', gated: true, publisherId: '' } },
        published: {},
      },
    })

    expect(sharing.getInfo('course-b').code).toBeNull()
  })

  it('needs no sharing consent to import or follow', async () => {
    const { sharing, worker } = setup({
      consent: false,
      initial: {
        followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: '' } },
        published: {},
      },
    })

    await sharing.start()
    await sharing.importCourse('drive-x')

    expect(worker.followCourse).toHaveBeenCalled()
    expect(worker.importCourse).toHaveBeenCalled()
  })
})

describe('course sharing: switching profiles (SLJ-57)', () => {
  it('stop() cancels pending retries and ignores later drive events', async () => {
    const { sharing, timers, worker } = setup({
      published: ['course-a'],
      worker: { publishCourse: vi.fn().mockRejectedValue(new Error('offline')) },
      initial: {
        followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: '' } },
        published: {},
      },
    })
    await sharing.start()
    expect(timers.some((timer) => !timer.cancelled)).toBe(true)

    sharing.stop()
    expect(timers.every((timer) => timer.cancelled)).toBe(true)

    vi.mocked(worker.checkUpdate).mockClear()
    sharing.onDriveChanged('drive-b')
    await flush()
    expect(worker.checkUpdate).not.toHaveBeenCalled()
  })
})

describe('course sharing: removing a course', () => {
  it('stops sharing it and forgets it', async () => {
    const { sharing, state, worker } = setup({
      initial: {
        followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: '' } },
        published: { 'course-a': { code: 'code-a' } },
      },
    })

    await sharing.forgetCourse('course-a')
    await sharing.forgetCourse('course-b')

    expect(worker.stopSharing).toHaveBeenCalledWith({ courseId: 'course-a' })
    expect(worker.stopSharing).toHaveBeenCalledWith({ driveKey: 'drive-b' })
    expect(state()).toEqual({ followed: {}, published: {} })
    expect(sharing.getInfo('course-a')).toMatchObject({ code: null, status: 'not-shared' })
  })
})

const followed = { driveKey: 'drive-b', followedSince: '', publisherId: 'teacher' }
const remote = (version: string, overrides = {}) => ({
  changelog: [
    { changes: [], cutAt: '', recommended: true, version: '0.2' },
    { changes: [], cutAt: '', version: '0.3' },
    { changes: [], cutAt: '', version: '1.0' },
  ].filter((entry) => entry.version <= version).reverse(),
  courseId: 'course-b',
  source: { driveKey: 'drive-b', publisher: { id: 'teacher' } },
  version,
  ...overrides,
})

describe('evaluateRemoteVersion', () => {
  it('offers a newer version with the release notes of every version the student would skip', () => {
    const verdict = evaluateRemoteVersion('course-b', followed, remote('0.3'), '0.1')

    expect(verdict).toMatchObject({ kind: 'update', update: { isMajor: false, version: '0.3' } })
    expect(verdict.kind === 'update' && verdict.update.changelog.map((entry) => entry.version)).toEqual(['0.3', '0.2'])
  })

  it('is recommended if any skipped version fixes mistakes, not only the newest', () => {
    expect(evaluateRemoteVersion('course-b', followed, remote('0.3'), '0.1')).toMatchObject({
      update: { recommended: true },
    })
    expect(evaluateRemoteVersion('course-b', followed, remote('0.3'), '0.2')).toMatchObject({
      update: { recommended: false },
    })
  })

  it('marks a major version bump as a big update', () => {
    expect(evaluateRemoteVersion('course-b', followed, remote('1.0'), '0.3')).toMatchObject({
      update: { isMajor: true },
    })
  })

  it('ignores the same or an older version, another course, or a version it cannot read', () => {
    expect(evaluateRemoteVersion('course-b', followed, remote('0.2'), '0.2')).toEqual({ kind: 'none' })
    expect(evaluateRemoteVersion('course-b', followed, remote('0.2'), '0.3')).toEqual({ kind: 'none' })
    expect(evaluateRemoteVersion('course-b', followed, remote('0.3', { courseId: 'other' }), '0.1')).toEqual({
      kind: 'none',
    })
    expect(evaluateRemoteVersion('course-b', followed, remote('latest'), '0.1')).toEqual({ kind: 'none' })
  })

  it('refuses a newer version that names another source than the one recorded at import', () => {
    const otherDrive = remote('0.3', { source: { driveKey: 'drive-x', publisher: { id: 'teacher' } } })
    const otherPublisher = remote('0.3', { source: { driveKey: 'drive-b', publisher: { id: 'someone' } } })

    expect(evaluateRemoteVersion('course-b', followed, otherDrive, '0.1')).toEqual({ kind: 'refused', version: '0.3' })
    expect(evaluateRemoteVersion('course-b', followed, otherPublisher, '0.1')).toEqual({ kind: 'refused', version: '0.3' })
  })
})

describe('describeUpdate: "Finish on this version"', () => {
  const pending = (version: string, recommended: boolean) => ({
    ...followed,
    pendingUpdate: { changelog: [], isMajor: false, recommended, version },
  })

  it('shows an update prominently until the student finishes on their version', () => {
    expect(describeUpdate(pending('0.3', false))?.visibility).toBe('prominent')
    expect(
      describeUpdate({ ...pending('0.3', false), dismissedUpdateVersion: '0.3', finishOnVersion: true })?.visibility,
    ).toBe('quiet')
  })

  it('still shows a recommended update once more, and a newer recommended one again', () => {
    const finished = { dismissedUpdateVersion: '0.2', finishOnVersion: true }

    expect(describeUpdate({ ...pending('0.3', true), ...finished })?.visibility).toBe('prominent')
    expect(describeUpdate({ ...pending('0.3', true), ...finished, dismissedUpdateVersion: '0.3' })?.visibility).toBe(
      'quiet',
    )
  })
})

describe('course sharing: updates', () => {
  const imported = {
    followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: 'teacher' } },
    published: {},
  }

  it('records an update when the drive changes, and applies it on request', async () => {
    const downloadUpdate = vi.fn(async () => ({ changedFiles: [{ key: '/section/lesson.md', op: 'change' }] }))
    const { sharing, state } = setup({
      initial: imported,
      worker: { checkUpdate: vi.fn(async () => remote('0.3')), downloadUpdate },
    })

    sharing.onDriveChanged('drive-b')
    await flush()
    expect(sharing.getInfo('course-b').update).toMatchObject({ kind: 'recommended', version: '0.3' })

    sharing.finishOnVersion('course-b')
    await expect(sharing.applyUpdate('course-b', 'transfer-1')).resolves.toEqual({
      changedFiles: ['/section/lesson.md'],
      version: '0.3',
    })
    expect(downloadUpdate).toHaveBeenCalledWith('drive-b', '/staging', 'transfer-1')
    expect(state().followed['course-b']).toMatchObject({ finishOnVersion: false, pendingUpdate: null })
  })

  // SLJ-11: the course became a shared one, with a new code.
  it('follows a course that moved to its new code, keeps the old one shared, and takes updates from the new', async () => {
    const checkUpdate = vi.fn(async (driveKey: string) =>
      driveKey === 'drive-b'
        ? remote('0.1', { movedTo: 'drive-shared' })
        : remote('0.3', { source: { driveKey: 'drive-shared', publisher: { id: 'teacher' } } }),
    )
    const { sharing, state, worker } = setup({ initial: imported, worker: { checkUpdate } })

    sharing.onDriveChanged('drive-b')
    await flush()
    await flush()

    expect(worker.followCourse).toHaveBeenCalledWith('drive-shared')
    expect(state().followed['course-b']).toMatchObject({ driveKey: 'drive-shared', previousDriveKeys: ['drive-b'] })
    expect(checkUpdate).toHaveBeenLastCalledWith('drive-shared')
    expect(sharing.getInfo('course-b')).toMatchObject({ code: 'drive-shared', update: { version: '0.3' } })

    // The old drive's events are no longer read; at startup it's shared again.
    sharing.onDriveChanged('drive-b')
    await flush()
    expect(checkUpdate).toHaveBeenLastCalledWith('drive-shared')
    await sharing.start()
    expect(worker.followCourse).toHaveBeenCalledWith('drive-b')
  })

  it("doesn't follow a move back to a code the course already left", async () => {
    const checkUpdate = vi.fn(async () => remote('0.1', { movedTo: 'drive-b' }))
    const { sharing, state } = setup({
      initial: {
        followed: {
          'course-b': { driveKey: 'drive-shared', followedSince: '', previousDriveKeys: ['drive-b'], publisherId: 'teacher' },
        },
        published: {},
      },
      worker: { checkUpdate },
    })

    sharing.onDriveChanged('drive-shared')
    await flush()
    expect(state().followed['course-b'].driveKey).toBe('drive-shared')
  })

  it('reports a cancelled update or import as cancelled, not as an error, and changes nothing', async () => {
    const cancelled = Object.assign(new Error('Cancelled'), { code: 'CANCELLED' })
    const { sharing, state } = setup({
      initial: imported,
      worker: {
        checkUpdate: vi.fn(async () => remote('0.3')),
        downloadUpdate: vi.fn(async () => {
          throw cancelled
        }),
        importCourse: vi.fn(async () => {
          throw cancelled
        }),
      },
    })

    await expect(sharing.applyUpdate('course-b', 'transfer-1')).resolves.toEqual({ cancelled: true })
    expect(state().followed['course-b'].pendingUpdate).toMatchObject({ version: '0.3' })

    await expect(sharing.importCourse('drive-x', 'transfer-2')).resolves.toEqual({ cancelled: true })
    expect(Object.keys(state().followed)).toEqual(['course-b'])
  })

  it('records a refused update and never applies it', async () => {
    const { sharing } = setup({
      initial: imported,
      worker: {
        checkUpdate: vi.fn(async () => remote('0.3', { source: { driveKey: 'drive-x', publisher: { id: 'x' } } })),
      },
    })

    await sharing.checkForUpdate('course-b')

    expect(sharing.getInfo('course-b')).toMatchObject({ refusedUpdate: { version: '0.3' }, update: null })
    await expect(sharing.applyUpdate('course-b')).rejects.toThrow(/no update/)
  })

  it('checks again when the drive changes during a check, so a startup check can\'t swallow the news', async () => {
    let finishFirst!: (value: ReturnType<typeof remote>) => void
    const checkUpdate = vi
      .fn()
      // The startup check: started before the teacher was connected, answers "nothing new".
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue(remote('0.3'))
    const { sharing } = setup({ initial: imported, worker: { checkUpdate } })

    const startupCheck = sharing.checkForUpdate('course-b')
    sharing.onDriveChanged('drive-b') // arrives while that check is running
    await flush() // let the first check reach the worker
    finishFirst(remote('0.1'))
    await startupCheck

    expect(checkUpdate).toHaveBeenCalledTimes(2)
    expect(sharing.getInfo('course-b').update?.version).toBe('0.3')
  })

  it('looks for updates to imported courses at startup', async () => {
    const checkUpdate = vi.fn(async () => remote('0.2'))
    const { sharing } = setup({ initial: imported, worker: { checkUpdate } })

    await sharing.start()

    expect(checkUpdate).toHaveBeenCalledWith('drive-b')
    expect(sharing.listUpdates()).toMatchObject({ 'course-b': { version: '0.2' } })
  })
})

describe('course sharing: "Check for updates" (SLJ-184)', () => {
  const imported = {
    followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: 'teacher' } },
    published: {},
  }

  it('waits for someone sharing the course and offers a newer version, also after "Finish on this version"', async () => {
    // A regular update (no version that fixes mistakes, which would still show prominently).
    const checkUpdate = vi.fn(async () => remote('0.3', { changelog: [] }))
    const { sharing } = setup({
      initial: { ...imported, followed: { 'course-b': { ...imported.followed['course-b'], finishOnVersion: true } } },
      worker: { checkUpdate },
    })

    await expect(sharing.checkNow('course-b')).resolves.toEqual({ installedVersion: '0.1', status: 'update', version: '0.3' })
    expect(checkUpdate).toHaveBeenCalledWith('drive-b', { waitForPeers: true })
    // Offered on the course page, as a quiet line there after "Finish on this version".
    expect(sharing.getInfo('course-b').update).toMatchObject({ version: '0.3', visibility: 'quiet' })
  })

  it('says the installed version is the newest, and clears an offer that no longer holds', async () => {
    const { sharing, state } = setup({
      initial: {
        ...imported,
        followed: {
          'course-b': {
            ...imported.followed['course-b'],
            pendingUpdate: { changelog: [], isMajor: false, recommended: false, version: '0.2' },
          },
        },
      },
      installedVersion: '0.2',
      worker: { checkUpdate: vi.fn(async () => remote('0.2')) },
    })

    await expect(sharing.checkNow('course-b')).resolves.toEqual({ installedVersion: '0.2', status: 'up-to-date' })
    expect(state().followed['course-b'].pendingUpdate).toBeNull()
  })

  it('says when nobody sharing the course is online, and changes nothing', async () => {
    const { sharing, state } = setup({
      initial: imported,
      worker: { checkUpdate: vi.fn(async () => ({ ...remote('0.1'), nobodyOnline: true })) },
    })
    const before = state()

    await expect(sharing.checkNow('course-b')).resolves.toEqual({ installedVersion: '0.1', status: 'nobody-online' })
    expect(state()).toBe(before)
  })

  it('reports a refused version', async () => {
    const { sharing } = setup({
      initial: imported,
      worker: {
        checkUpdate: vi.fn(async () => remote('0.3', { source: { driveKey: 'drive-x', publisher: { id: 'x' } } })),
      },
    })

    await expect(sharing.checkNow('course-b')).resolves.toEqual({ status: 'refused', version: '0.3' })
  })

  it('says why it could not check: not followed here, no installed version, or the worker failed', async () => {
    expect(await setup().sharing.checkNow('course-b')).toEqual({ reason: 'not-followed', status: 'error' })
    expect(await setup({ initial: imported, installedVersion: null as unknown as string }).sharing.checkNow('course-b')).toEqual({
      reason: 'no-version',
      status: 'error',
    })
    const failing = setup({
      initial: imported,
      worker: { checkUpdate: vi.fn(async () => Promise.reject(new Error('Timed out waiting for the course\'s peers'))) },
    })
    expect(await failing.sharing.checkNow('course-b')).toEqual({ reason: 'failed', status: 'error' })
  })

  it('follows a course that moved, then asks again at its new code', async () => {
    const checkUpdate = vi.fn(async (driveKey: string) =>
      driveKey === 'drive-b' ? remote('0.1', { movedTo: 'drive-c' }) : remote('0.4', { source: { driveKey: 'drive-c', publisher: { id: 'teacher' } } }),
    )
    const { sharing, worker } = setup({ initial: imported, worker: { checkUpdate } })

    await expect(sharing.checkNow('course-b')).resolves.toMatchObject({ status: 'update', version: '0.4' })
    expect(worker.followCourse).toHaveBeenCalledWith('drive-c')
  })
})

// SLJ-18: what a signed version proves about its publisher.
describe('course sharing: signed versions', () => {
  const imported = {
    followed: { 'course-b': { driveKey: 'drive-b', followedSince: '', publisherId: 'teacher' } },
    published: {},
  }
  const checked = (overrides: object, initial: CourseSharingState = imported, installedVersion = '0.1') =>
    setup({ initial, installedVersion, worker: { checkUpdate: vi.fn(async () => remote('0.3', overrides)) } })

  it('refuses a wrong signature, waits for one still arriving, and offers an unsigned version', () => {
    const verdict = (record: 'incomplete' | 'invalid' | 'missing' | 'valid') =>
      evaluateRemoteVersion('course-b', followed, remote('0.3', { record }), '0.1').kind
    expect(verdict('invalid')).toBe('refused')
    expect(verdict('incomplete')).toBe('none')
    expect(verdict('missing')).toBe('update')
    expect(verdict('valid')).toBe('update')
  })

  it('records whether the publisher was confirmed at import', async () => {
    const { sharing } = setup({
      worker: {
        importCourse: vi.fn(async () => ({
          courseId: 'course-b',
          driveKey: 'drive-b',
          publisherConfirmed: true,
          publisherId: 'teacher',
        })),
      },
    })
    await sharing.importCourse('drive-b')
    expect(sharing.getInfo('course-b').publisherConfirmed).toBe(true)
    expect(sharing.getInfo('own-course').publisherConfirmed).toBeNull()
  })

  it('confirms a course imported before its versions were signed, also with nothing newer', async () => {
    const { sharing } = checked({ record: 'valid' }, imported, '0.3')
    expect(sharing.getInfo('course-b').publisherConfirmed).toBe(false)
    await sharing.checkForUpdate('course-b')
    expect(sharing.getInfo('course-b').publisherConfirmed).toBe(true)
  })

  it("doesn't confirm on another publisher's signature, or none", async () => {
    for (const overrides of [
      { record: 'valid', source: { driveKey: 'drive-b', publisher: { id: 'someone-else' } } },
      { record: 'missing' },
      { record: 'invalid' },
    ]) {
      const { sharing } = checked(overrides)
      await sharing.checkForUpdate('course-b')
      expect(sharing.getInfo('course-b').publisherConfirmed).toBe(false)
    }
  })

  it('a course that moved has to be confirmed again at its new address', async () => {
    const confirmed = {
      ...imported,
      followed: { 'course-b': { ...imported.followed['course-b'], publisherConfirmed: true } },
    }
    const { sharing } = setup({
      initial: confirmed,
      worker: {
        checkUpdate: vi.fn(async (key: string) =>
          key === 'drive-b'
            ? remote('0.3', { movedTo: 'drive-shared', record: 'valid' })
            : remote('0.3', { record: 'missing', source: { driveKey: 'drive-shared', publisher: { id: 'teacher' } } }),
        ),
      },
    })
    await sharing.checkForUpdate('course-b')
    expect(sharing.getInfo('course-b')).toMatchObject({ publisherConfirmed: false, update: { version: '0.3' } })
  })
})
