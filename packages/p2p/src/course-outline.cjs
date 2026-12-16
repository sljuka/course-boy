// A shared course's outline, read from its drive before it's imported: its
// sections, in their order, each with its lessons, and their titles in every
// language the course has. For a code's look-up (`peekCourse` with
// `withContents`), so a student can see what a course holds before importing
// it. Only small files are read: course.json (the caller has it already),
// each section.json and, up to `MAX_LESSON_TITLES`, the lessons' files.
//
// The order is the reader's (packages/course/src/course-order.ts, contract 5
// in docs/contracts.md): `orderIds` below is a copy, kept the same by
// course-outline.test.mjs, since the worker can't import TypeScript.
//
// Kept apart from packages/p2p/src/main.cjs so vitest can test it with a
// drive of its own; CommonJS for the Bare worker. Everything here comes from
// whoever shares the code: main's side (packages/course/src/found-code.ts)
// keeps only well-formed fields and caps them.

const sectionDirectoryPattern = /^section-[a-z0-9-]+$/
const lessonFilePattern = /^lesson-[a-z0-9-]+\.json$/

// Past this many lessons, the rest are listed without their titles (one
// read each, over the network).
const MAX_LESSON_TITLES = 60
const MAX_SECTIONS = 200
const MAX_LESSONS_PER_SECTION = 500

function orderIds(listed, onDisk) {
  const present = new Set(onDisk)
  const ordered = Array.isArray(listed)
    ? [...new Set(listed.filter((id) => typeof id === 'string' && present.has(id)))]
    : []
  const included = new Set(ordered)
  const rest = onDisk
    .filter((id) => !included.has(id))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))

  return [...ordered, ...rest]
}

function parseJson(buffer) {
  try {
    return JSON.parse(buffer.toString())
  } catch {
    return null
  }
}

// { [locale]: title } from a file's `locales`, empty titles left out.
function titlesOf(definition) {
  const locales = definition && typeof definition.locales === 'object' ? definition.locales : null
  if (!locales) return {}
  return Object.fromEntries(
    Object.entries(locales)
      .filter(([, entry]) => entry && typeof entry.title === 'string' && entry.title.trim())
      .map(([locale, entry]) => [locale, entry.title]),
  )
}

async function namesIn(drive, folder) {
  const names = []
  for await (const name of drive.readdir(folder)) names.push(name)
  return names
}

// `drive`: a Hyperdrive (or anything with `readdir` and `get`); `manifest`:
// its course.json, parsed. Returns [{ id, titles, lessons: [{ id, titles }] }],
// where a lesson's `titles` is null past MAX_LESSON_TITLES.
async function readCourseOutline(drive, manifest) {
  const sectionIds = orderIds(
    manifest.sectionIds,
    (await namesIn(drive, '/')).filter((name) => sectionDirectoryPattern.test(name)),
  ).slice(0, MAX_SECTIONS)

  const sections = await Promise.all(
    sectionIds.map(async (sectionId) => {
      const [sectionBuffer, names] = await Promise.all([
        drive.get(`/${sectionId}/section.json`),
        namesIn(drive, `/${sectionId}`),
      ])
      const section = sectionBuffer ? parseJson(sectionBuffer) : null
      const lessonIds = orderIds(
        section?.lessonIds,
        names.filter((name) => lessonFilePattern.test(name)).map((name) => name.replace(/\.json$/, '')),
      ).slice(0, MAX_LESSONS_PER_SECTION)
      return { id: sectionId, lessonIds, titles: titlesOf(section) }
    }),
  )

  // The first lessons' titles, in course order, read together.
  const withTitles = sections
    .flatMap((section) => section.lessonIds.map((lessonId) => `${section.id}/${lessonId}`))
    .slice(0, MAX_LESSON_TITLES)
  const lessonTitles = new Map(
    await Promise.all(
      withTitles.map(async (key) => {
        const buffer = await drive.get(`/${key}.json`)
        return [key, titlesOf(buffer ? parseJson(buffer) : null)]
      }),
    ),
  )

  return sections.map((section) => ({
    id: section.id,
    lessons: section.lessonIds.map((lessonId) => ({
      id: lessonId,
      titles: lessonTitles.get(`${section.id}/${lessonId}`) ?? null,
    })),
    titles: section.titles,
  }))
}

module.exports = { MAX_LESSON_TITLES, orderIds, readCourseOutline }
