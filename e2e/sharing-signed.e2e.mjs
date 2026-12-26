// SLJ-18: a published version is signed with the publishing identity, and
// students' apps check it. A teacher publishes and a student imports; then a
// forger (not an app: a drive made here) shares the teacher's real course from
// an address of their own, under the teacher's Publisher ID.

import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import Corestore from 'corestore'
import Hyperdrive from 'hyperdrive'
import Hyperswarm from 'hyperswarm'
import IdEncoding from 'hypercore-id-encoding'
import Localdrive from 'localdrive'
import { cutAndPublish, finishOnboarding, importCourse, setUpIdentity, sharingSuite, waitForSharing, waitForUpdate, writeLesson } from './sharing-suite.mjs'

const { ROOT, bootstrap, close, data, launch } = sharingSuite('signed', {
  otherStudent: 'other-student',
  student: 'student',
  teacher: 'teacher',
})

const cleanups = []
afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup()
})

// Shares `files` (a folder) with `source` as its source.json; returns its code.
async function shareForgery(name, files, makeSource) {
  const store = new Corestore(path.join(ROOT, `forger-${name}`))
  const drive = new Hyperdrive(store)
  await drive.ready()
  const code = IdEncoding.normalize(drive.key)
  await new Localdrive(files).mirror(drive).done()
  await drive.put('/source.json', Buffer.from(JSON.stringify(makeSource(code))))
  const swarm = new Hyperswarm({
    bootstrap: bootstrap()
      .split(',')
      .map((address) => ({ host: address.split(':')[0], port: Number(address.split(':')[1]) })),
  })
  swarm.on('connection', (connection) => {
    connection.on('error', () => {})
    store.replicate(connection)
  })
  cleanups.push(async () => {
    await swarm.destroy()
    await drive.close()
    await store.close()
  })
  await swarm.join(drive.discoveryKey, { client: false, server: true }).flushed()
  return code
}

describe('signed versions', () => {
  let teacher
  let student
  let ids
  let code
  let versionDir
  let source

  it('Publish signs the version and reports each step', async () => {
    teacher = await launch('teacher')
    await finishOnboarding(teacher, 'teacher')
    await setUpIdentity(teacher)
    ids = await teacher.evaluate(async () => {
      const { courseId } = await window.courses.createDraft({
        defaultLocale: 'en',
        locales: { en: { description: '', title: 'E2E Signed Course' } },
        supportedLocales: ['en'],
      })
      const { sectionId } = await window.courses.createSection({ courseId, title: 'Section' })
      const { lessonId } = await window.courses.createLesson({ courseId, sectionId, title: 'Lesson' })
      return { courseId, lessonId, sectionId }
    })
    await writeLesson(teacher, ids, 'The real lesson.')
    const version = await cutAndPublish(teacher, ids.courseId)
    versionDir = path.join(data.teacher, 'courses', ids.courseId, 'versions', version)
    const info = await waitForSharing(teacher, ids.courseId, (sharing) => sharing.status === 'shared')
    code = info.code
    expect(info.publishSteps).toEqual([
      { id: 'files', state: 'done' },
      { id: 'signed', state: 'done' },
      { id: 'online', state: 'done' },
    ])
  }, 120_000)

  it('a student sees the publisher confirmed before and after importing', async () => {
    student = await launch('student')
    await finishOnboarding(student, 'student')
    expect(await student.evaluate((code) => window.sharing.findCode(code), code)).toMatchObject({
      publisherConfirmed: true,
      status: 'found',
    })

    await student.evaluate((code) => window.sharing.importCourse({ code, transferId: 'signed-import' }), code)
    const transfer = await student.evaluate(() => window.sharing.getTransfer('signed-import'))
    expect(transfer.steps.map(({ id, state }) => `${id}: ${state}`)).toEqual([
      'found: done',
      'downloaded: done',
      'unchanged: done',
      'publisher: done',
    ])

    await student.evaluate((id) => {
      location.hash = `#/courses/${id}`
    }, ids.courseId)
    await student.locator('[data-testid="publisher-confirmation"][data-state="confirmed"]').waitFor({ timeout: 30_000 })

    const imported = path.join(data.student, 'courses', ids.courseId)
    const [folder] = fs.readdirSync(imported, { recursive: true }).map(String).filter((file) => file.endsWith('source.json'))
    source = JSON.parse(fs.readFileSync(path.join(imported, folder), 'utf8'))
    expect(source.signature).toMatch(/^[0-9a-f]{128}$/)
  }, 120_000)

  it('a signed update is checked and applied', async () => {
    await writeLesson(teacher, ids, 'The lesson, corrected.')
    const version = await cutAndPublish(teacher, ids.courseId)
    await waitForUpdate(student, ids.courseId, (update) => update.version === version, 60_000)
    expect(await student.evaluate((courseId) => window.sharing.applyCourseUpdate(courseId), ids.courseId)).toEqual({ version })
    expect(await student.evaluate((id) => window.sharing.getCourseSharing(id), ids.courseId)).toMatchObject({
      publisherConfirmed: true,
      refusedUpdate: null,
    })
  }, 120_000)

  it("refuses a copy shared from another address with the teacher's own signature on it", async () => {
    const other = await launch('otherStudent')
    await finishOnboarding(other, 'student')
    const forged = await shareForgery('copied', versionDir, (driveKey) => ({ ...source, driveKey }))
    expect(await other.evaluate((code) => window.sharing.findCode(code), forged)).toMatchObject({ publisherConfirmed: false })
    await expect(importCourse(other, forged)).rejects.toThrow(/COURSE_ALTERED/)
    expect(fs.existsSync(path.join(data.otherStudent, 'courses', ids.courseId))).toBe(false)
  }, 120_000)

  it("shows the teacher's Publisher ID as not confirmed on an unsigned copy", async () => {
    await close('otherStudent')
    const other = await launch('otherStudent')
    await finishOnboarding(other, 'student')
    const forged = await shareForgery('unsigned', versionDir, (driveKey) => ({ driveKey, publisher: source.publisher }))
    expect(await importCourse(other, forged)).toEqual({ courseId: ids.courseId })
    await other.evaluate((id) => {
      location.hash = `#/courses/${id}`
    }, ids.courseId)
    await other.locator('[data-testid="publisher-confirmation"][data-state="unconfirmed"]').waitFor({ timeout: 30_000 })
  }, 120_000)
})
