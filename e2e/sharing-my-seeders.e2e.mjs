// SLJ-188, "My seeders": a teacher pairs their app with their own seeder once,
// and from then on every Publish keeps the course online on it. A real seeder
// process (seeder/cli.mjs run: Node and the app's own worker, no Electron) next
// to real app instances, on this file's own local testnet.
//
//   the seeder runs; the teacher publishes, then pairs with the seeder's code
//   → the seeder keeps what was already published, asked for by the teacher
//   teacher quits → a new student imports, from the seeder alone
//   teacher publishes again → the seeder keeps the new version; teacher quits
//   → the student is offered it and applies it
//   the seeder's admin removes the course → the teacher's app says so, and
//   publishing again doesn't bring it back until the admin allows it
//   the teacher removes the seeder → it drops what only they asked for and
//   forgets them
//
// Publishing a course also publishes the teacher's channel (SLJ-31), so the
// seeder keeps that too: the checks look for the course's code among what's
// kept, not for a list of one.

import { afterAll, describe, expect, it, onTestFailed } from 'vitest'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import IdEncoding from 'hypercore-id-encoding'
import { cutAndPublish, finishOnboarding, importCourse, setUpIdentity, sharingSuite, unlockIdentity, waitForSharing, waitForUpdate, writeLesson } from './sharing-suite.mjs'

const { ROOT, bootstrap, close, launch } = sharingSuite('my-seeders', { student: 'student', teacher: 'teacher' })

const CLI = path.join(import.meta.dirname, '..', 'seeder', 'cli.mjs')
const SEEDER_DATA = path.join(ROOT, 'seeder')
// The app asks its seeders for their status every second, not every minute.
const APP_ENV = { ZNAMO_SEEDER_STATUS_MS: '1000' }

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(SEEDER_DATA, file), 'utf8'))
const keptCodes = () => keptList().map((entry) => entry.code)
const keptList = () => {
  try {
    return readJson('kept.json').codes
  } catch {
    return []
  }
}

describe('my seeders (SLJ-188)', () => {
  let seeder = null
  const seederLog = []
  let ids
  let code
  const versions = []

  const cli = (...args) =>
    execFileSync('node', [CLI, ...args, '--data', SEEDER_DATA], {
      encoding: 'utf8',
      env: { ...process.env, ZNAMO_DHT_BOOTSTRAP: bootstrap() },
    }).trim()

  // What the running seeder reports for the course, once `predicate` holds.
  async function waitForSeeder(predicate, timeout = 60_000) {
    await expect
      .poll(
        () => {
          try {
            const entry = readJson('status.json').kept.find((kept) => kept.driveKey === code)
            return Boolean(entry && predicate(entry))
          } catch {
            return false
          }
        },
        { interval: 250, timeout },
      )
      .toBe(true)
  }

  // How the teacher's app says its seeder has the course, once `predicate` holds.
  async function waitForKeptOnlineBy(teacher, predicate, timeout = 60_000) {
    let keptBy = []
    await expect
      .poll(
        async () => {
          keptBy = await teacher.evaluate((courseId) => window.seeders.keptOnlineBy({ courseId }), ids.courseId)
          return keptBy.length === 1 && predicate(keptBy[0])
        },
        { interval: 250, timeout },
      )
      .toBe(true)
    return keptBy[0]
  }

  const dumpSeederLog = () => onTestFailed(() => console.log(`seeder log:\n${seederLog.join('')}`))

  afterAll(async () => {
    if (seeder && seeder.exitCode === null) {
      seeder.kill('SIGKILL')
      await new Promise((resolve) => seeder.once('exit', resolve))
    }
  })

  async function publishVersion(teacher, text) {
    await writeLesson(teacher, ids, text)
    const version = await cutAndPublish(teacher, ids.courseId)
    await waitForSharing(teacher, ids.courseId, (info) => info.status === 'shared')
    versions.push(version)
    return version
  }

  it("pairs the teacher's app with a running seeder, which then keeps what was already published", async () => {
    dumpSeederLog()
    seeder = spawn('node', [CLI, 'run', '--data', SEEDER_DATA], { env: { ...process.env, ZNAMO_DHT_BOOTSTRAP: bootstrap() } })
    seeder.stdout.on('data', (chunk) => seederLog.push(chunk.toString()))
    seeder.stderr.on('data', (chunk) => seederLog.push(chunk.toString()))
    // It serves its key once running: what the pairing code names.
    await expect.poll(() => readJson('status.json').seederKey, { timeout: 30_000 }).toMatch(/^[0-9a-f]{64}$/)

    const teacher = await launch('teacher', { extraEnv: APP_ENV })
    await setUpIdentity(teacher)
    ids = await teacher.evaluate(async () => {
      const { courseId } = await window.courses.createDraft({
        defaultLocale: 'en',
        locales: { en: { description: '', title: 'E2E Paired Course' } },
        supportedLocales: ['en'],
      })
      const { sectionId } = await window.courses.createSection({ courseId, title: 'Section' })
      const { lessonId } = await window.courses.createLesson({ courseId, sectionId, title: 'Lesson' })
      return { courseId, lessonId, sectionId }
    })
    await publishVersion(teacher, 'First version, kept by the paired seeder.')
    code = IdEncoding.normalize((await waitForSharing(teacher, ids.courseId, (info) => info.status === 'shared')).code)

    const pairingCode = /([a-z0-9]{52}-[a-z0-9]{52})/.exec(cli('pair'))?.[1]
    expect(pairingCode).toBeTruthy()
    await expect(teacher.evaluate((pairing) => window.seeders.add(pairing, 'Home server'), pairingCode)).resolves.toMatchObject({
      key: readJson('status.json').seederKey,
    })
    // The same code again is refused: it's good once.
    await expect(teacher.evaluate((pairing) => window.seeders.add(pairing, 'Again'), pairingCode)).rejects.toThrow(/ALREADY_ADDED/)

    await expect
      .poll(() => teacher.evaluate(() => window.seeders.list().then((list) => list.map(({ name, online, pairing }) => ({ name, online, pairing })))), {
        interval: 250,
        timeout: 30_000,
      })
      .toEqual([{ name: 'Home server', online: true, pairing: 'paired' }])

    // Asked for by the teacher (their Publisher ID, hex), not added by hand.
    await expect.poll(keptCodes, { timeout: 30_000 }).toContain(code)
    expect(keptList().find((entry) => entry.code === code).askedBy).toEqual([expect.stringMatching(/^[0-9a-f]{64}$/)])
    await waitForSeeder((entry) => entry.state === 'kept' && entry.version === versions[0])

    const keptBy = await waitForKeptOnlineBy(teacher, (entry) => entry.state === 'kept')
    expect(keptBy).toMatchObject({ name: 'Home server', online: true, version: versions[0] })

    // Settings → My seeders shows it (to a teacher, once onboarded).
    await finishOnboarding(teacher, 'teacher')
    await teacher.evaluate(() => {
      location.hash = '#/settings'
    })
    const row = teacher.locator('[data-testid="seeder-row"]')
    await row.waitFor({ timeout: 15_000 })
    expect(await row.innerText()).toContain('Home server')
    expect(await teacher.locator('[data-testid="seeder-state"]').innerText()).toMatch(/Online/)
  })

  it('with the teacher closed, a new student imports the course from the seeder alone', async () => {
    dumpSeederLog()
    await close('teacher')
    const student = await launch('student')
    expect(await importCourse(student, code)).toEqual({ courseId: ids.courseId })
    await close('student')
  })

  it("the teacher's next Publish reaches the seeder, and the student gets it with the teacher closed", async () => {
    dumpSeederLog()
    const teacher = await launch('teacher', { extraEnv: APP_ENV, fresh: false })
    await unlockIdentity(teacher)
    const second = await publishVersion(teacher, 'Second version, from the paired seeder.')
    await waitForSeeder((entry) => entry.state === 'kept' && entry.version === second, 90_000)
    await waitForKeptOnlineBy(teacher, (entry) => entry.state === 'kept' && entry.version === second)
    await close('teacher')

    const student = await launch('student', { fresh: false })
    await waitForUpdate(student, ids.courseId, (update) => update.version === second, 60_000)
    await expect(student.evaluate((id) => window.sharing.applyCourseUpdate(id), ids.courseId)).resolves.toEqual({ version: second })
    await close('student')
  })

  it("the seeder's admin removes the course: the teacher is told, and Publish doesn't bring it back", async () => {
    dumpSeederLog()
    expect(cli('remove', code)).toMatch(/Teachers had asked for it/)
    await expect.poll(keptCodes, { timeout: 15_000 }).not.toContain(code)

    const teacher = await launch('teacher', { extraEnv: APP_ENV, fresh: false })
    await unlockIdentity(teacher)
    await waitForKeptOnlineBy(teacher, (entry) => entry.state === 'removed')

    await publishVersion(teacher, 'Third version, refused by the seeder.')
    await expect
      .poll(() => teacher.evaluate(() => window.seeders.list().then((list) => list[0]?.refused.map((entry) => entry.reason) ?? [])), {
        interval: 250,
        timeout: 30_000,
      })
      .toContain('not-allowed')
    expect(keptCodes()).not.toContain(code)
    // My seeders names it, and why.
    await teacher.evaluate(() => {
      location.hash = '#/settings'
    })
    await expect
      .poll(() => teacher.locator('[data-testid="seeder-issue"]').allInnerTexts(), { timeout: 15_000 })
      .toEqual(['E2E Paired Course: removed by its admin'])
    await close('teacher')
  })

  it('the teacher removes the seeder: it drops what only they asked for, and forgets them', async () => {
    dumpSeederLog()
    // Allowed again, and kept again with the next Publish.
    expect(cli('allow', code)).toMatch(/can be added again/)
    const teacher = await launch('teacher', { extraEnv: APP_ENV, fresh: false })
    await unlockIdentity(teacher)
    await publishVersion(teacher, 'Fourth version, kept again.')
    await expect.poll(keptCodes, { timeout: 30_000 }).toContain(code)
    // The operator keeps another code by hand: unpairing mustn't touch it.
    const other = IdEncoding.normalize(Buffer.alloc(32, 7))
    cli('add', other)

    const [{ key }] = await teacher.evaluate(() => window.seeders.list())
    await teacher.evaluate((seederKey) => window.seeders.remove(seederKey), key)
    expect(await teacher.evaluate(() => window.seeders.list())).toEqual([])

    // The course and the channel go; the operator's own code stays.
    await expect.poll(keptCodes, { timeout: 30_000 }).toEqual([other])
    await expect.poll(() => readJson('pairing.json').teachers.length, { timeout: 30_000 }).toBe(0)
    expect(cli('teachers')).toMatch(/No teachers paired yet/)

    seeder.kill('SIGTERM')
    await expect.poll(() => seeder.exitCode, { timeout: 15_000 }).toBe(0)
  })
})
