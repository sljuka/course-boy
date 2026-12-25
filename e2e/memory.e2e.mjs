// Memory: going round the app's main screens again and again must not keep
// memory. Each round opens the course page and its timeline, every lesson
// (pictures and timelines), a lesson in the editor and Home; after warm-up
// rounds, more rounds may not leave the window's JavaScript heap or its
// count of page elements and listeners growing. Measured after collecting
// garbage, through the window's DevTools protocol. The whole app's memory
// (every process, as Activity Monitor counts it) is printed for reference.

import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { launchApp, profileDataDir } from './launch.mjs'
import { recordFailures } from './failures.mjs'

const USER_DATA = '/tmp/matko-e2e-memory'
const WARM_UP_ROUNDS = 2
// More with ZNAMO_MEMORY_ROUNDS, to look for a slow leak.
const ROUNDS = Number(process.env.ZNAMO_MEMORY_ROUNDS ?? 6)
// What more rounds may add, after warm-up: caches settle within it, a leak
// (a screen's elements or listeners kept after leaving it) doesn't.
// A run without leaks grows about 1.7 MB (V8 optimising code as it gets used).
const MAX_HEAP_GROWTH_MB = 4
const MAX_NODE_GROWTH = 500
const MAX_LISTENER_GROWTH = 100

let harness
let cdp
let ids

recordFailures(import.meta.filename, () => ({ app: harness }))

// A plain PNG of one colour, for the lessons' pictures.
function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (bytes) => {
    let c = 0xffffffff
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([length, body, sum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())])
  const pixels = zlib.deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', pixels),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const block = (type, data) => `[znamo-block]: <> (${type})\n${typeof data === 'string' ? data : JSON.stringify(data)}`
const paragraph = 'A paragraph about this part of the story. '.repeat(12)

function lessonBody(n) {
  const year = 300 + n * 200
  return [
    block('timeline-bar', { periods: [{ color: 'amber', endYear: year + 150, label: `Period ${n}`, year }] }),
    block('heading', `## Lesson ${n}`),
    ...[0, 1, 2, 3].flatMap((i) => [
      block('timeline', { icon: 'emperor', label: `Event ${n}.${i}`, type: 'Emperor', year: year + i * 40 }),
      block('image', `![Picture ${n}.${i}](picture-${n}-${i}.png "Picture ${n}.${i}")\n${JSON.stringify({ side: i % 2 ? 'left' : 'right' })}`),
      block('markdown', paragraph),
    ]),
  ].join('\n\n')
}

// With ZNAMO_MEMORY_SNAPSHOTS=<folder>, heap snapshots from before and after
// the rounds are saved there, to open in DevTools (Memory → Load) and compare.
async function saveSnapshot(name) {
  const folder = process.env.ZNAMO_MEMORY_SNAPSHOTS
  if (!folder) return
  fs.mkdirSync(folder, { recursive: true })
  const file = fs.openSync(path.join(folder, `${name}.heapsnapshot`), 'w')
  const write = ({ chunk }) => fs.writeSync(file, chunk)
  cdp.on('HeapProfiler.addHeapSnapshotChunk', write)
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
  cdp.off('HeapProfiler.addHeapSnapshotChunk', write)
  fs.closeSync(file)
}

async function measure() {
  for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage')
  const { usedSize } = await cdp.send('Runtime.getHeapUsage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const metric = (name) => metrics.find((entry) => entry.name === name)?.value ?? 0
  return { heapMb: usedSize / 1024 / 1024, listeners: metric('JSEventListeners'), nodes: metric('Nodes') }
}

// The whole app, every process, in MB (as Activity Monitor's Memory column
// roughly counts it), for the log.
async function appMemoryMb() {
  const metrics = await harness.app.evaluate(({ app }) => app.getAppMetrics())
  return Math.round(metrics.reduce((sum, process) => sum + (process.memory?.workingSetSize ?? 0), 0) / 1024)
}

async function go(hash, selector) {
  await harness.page.evaluate((next) => {
    location.hash = next
  }, hash)
  await harness.page.locator(selector).first().waitFor({ timeout: 15_000 })
}

async function round() {
  const { page } = harness
  await go(`#/courses/${ids.courseId}`, '[data-testid="course-tab-timeline"]')
  await page.locator('[data-testid="course-tab-timeline"]').click()
  await page.locator('[data-testid="course-timeline"]').waitFor()
  for (let i = 0; i < 4; i++) await page.locator('[data-testid="course-timeline-next"]').click()
  for (const lesson of ids.lessons) {
    await go(`#/courses/${ids.courseId}/lessons/${lesson.lessonId}`, '[data-testid="lesson-timeline"]')
    await page.mouse.move(700, 500)
    for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 700)
    await page.waitForTimeout(300)
  }
  const { lessonId } = ids.lessons[0]
  await go(`#/drafts/${ids.courseId}?node=${encodeURIComponent(`document:${lessonId}`)}`, '[data-testid="timeline-bar-block"]')
  await page.waitForTimeout(500)
  await go('#/', '[data-testid^="home-group-"]')
  await page.waitForTimeout(300)
}

beforeAll(async () => {
  harness = await launchApp({ userData: USER_DATA, fresh: true })
  const { page } = harness
  await page.evaluate(() =>
    window.preferences.set({ category: 'other', nickname: 'E2E', persona: 'course-boy', role: 'teacher' }),
  )
  await page.reload()
  ids = await page.evaluate(async (bodies) => {
    const { courseId } = await window.courses.createDraft({
      defaultLocale: 'en',
      locales: { en: { description: '', title: 'E2E Memory' } },
      supportedLocales: ['en'],
    })
    const lessons = []
    for (const [n, body] of bodies.entries()) {
      const { sectionId } = await window.courses.createSection({ courseId, title: `Section ${n}` })
      const { lessonId } = await window.courses.createLesson({ courseId, sectionId, title: `Lesson ${n}` })
      await window.courses.updateLessonContent({ courseId, lessonId, locales: { en: { body } }, sectionId })
      lessons.push({ lessonId, sectionId })
    }
    return { courseId, lessons }
  }, [0, 1, 2].map(lessonBody))
  const assets = path.join(profileDataDir(USER_DATA), 'courses', ids.courseId, 'draft', 'assets')
  fs.mkdirSync(assets, { recursive: true })
  for (const n of [0, 1, 2]) {
    for (const i of [0, 1, 2, 3]) fs.writeFileSync(path.join(assets, `picture-${n}-${i}.png`), png(800, 500, [40 * n + 60, 30 * i + 80, 120]))
  }
  cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
})

afterAll(async () => {
  await harness?.close()
})

describe('memory', () => {
  it('keeps nothing from going round the course, its lessons, the editor and Home', async () => {
    for (let i = 0; i < WARM_UP_ROUNDS; i++) await round()
    const before = await measure()
    await saveSnapshot('before')
    const appBefore = await appMemoryMb()
    const samples = [before]
    for (let i = 0; i < ROUNDS; i++) {
      await round()
      samples.push(await measure())
    }
    const after = samples.at(-1)
    await saveSnapshot('after')
    // Straight to the terminal: the test runner keeps console output of passing tests to itself.
    fs.writeSync(
      2,
      `[memory] app ${appBefore} → ${await appMemoryMb()} MB; window heap ${samples.map((s) => s.heapMb.toFixed(1)).join(' → ')} MB; ` +
        `elements ${before.nodes} → ${after.nodes}; listeners ${before.listeners} → ${after.listeners}\n`,
    )
    expect(after.heapMb - before.heapMb).toBeLessThan(MAX_HEAP_GROWTH_MB)
    expect(after.nodes - before.nodes).toBeLessThan(MAX_NODE_GROWTH)
    expect(after.listeners - before.listeners).toBeLessThan(MAX_LISTENER_GROWTH)
  })
})
