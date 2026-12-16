import { describe, expect, it } from 'vitest'

import { orderIds as readerOrderIds } from '@matko/course/course-order'

import outline from './course-outline.cjs'

const { MAX_LESSON_TITLES, orderIds, readCourseOutline } = outline

// A drive's `readdir` and `get` over files held in memory ('/a/b.json' → JSON).
function driveOf(files) {
  const paths = Object.keys(files)
  return {
    async get(key) {
      return key in files ? Buffer.from(JSON.stringify(files[key])) : null
    },
    async *readdir(folder) {
      const prefix = folder === '/' ? '/' : `${folder}/`
      const names = new Set(paths.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length).split('/')[0]))
      yield* names
    },
  }
}

const titled = (en, sr) => ({ locales: { en: { description: '', title: en }, ...(sr ? { sr: { description: '', title: sr } } : {}) } })

describe('orderIds (the copy in course-outline.cjs)', () => {
  it('orders like the course reader', () => {
    const cases = [
      [['b', 'gone', 'a'], ['section-02-x', 'a', 'b', 'section-10-y']],
      [undefined, ['lesson-10-c', 'lesson-02-b', 'lesson-01-a']],
      [['a', 'a', 3], ['a', 'b']],
      [[], []],
    ]
    for (const [listed, onDisk] of cases) {
      expect(orderIds(listed, onDisk)).toEqual(readerOrderIds(listed, onDisk))
    }
  })
})

describe('readCourseOutline', () => {
  it('lists the sections and lessons in the reader’s order, with their titles in every language', async () => {
    const drive = driveOf({
      '/course.json': {},
      '/section-02-old/lesson-01-a.json': titled('Old lesson'),
      '/section-02-old/section.json': titled('Old section'),
      '/section-b-xxxx/lesson-02-b.json': titled('Second', 'Druga'),
      '/section-b-xxxx/lesson-z-yyyy.json': titled('First', 'Prva'),
      '/section-b-xxxx/locales/en/lesson-z-yyyy.md': {},
      '/section-b-xxxx/section.json': { ...titled('Start', 'Početak'), lessonIds: ['lesson-z-yyyy'] },
      '/section-b-xxxx/test-02-b.json': {},
    })

    expect(await readCourseOutline(drive, { sectionIds: ['section-b-xxxx'] })).toEqual([
      {
        id: 'section-b-xxxx',
        lessons: [
          { id: 'lesson-z-yyyy', titles: { en: 'First', sr: 'Prva' } },
          { id: 'lesson-02-b', titles: { en: 'Second', sr: 'Druga' } },
        ],
        titles: { en: 'Start', sr: 'Početak' },
      },
      { id: 'section-02-old', lessons: [{ id: 'lesson-01-a', titles: { en: 'Old lesson' } }], titles: { en: 'Old section' } },
    ])
  })

  it('reads only the first lessons’ titles, and lists the rest without', async () => {
    const files = { '/section-01-a/section.json': titled('A') }
    for (let index = 1; index <= MAX_LESSON_TITLES + 5; index += 1) {
      files[`/section-01-a/lesson-${String(index).padStart(3, '0')}-x.json`] = titled(`Lesson ${index}`)
    }
    const [section] = await readCourseOutline(driveOf(files), {})

    expect(section.lessons).toHaveLength(MAX_LESSON_TITLES + 5)
    expect(section.lessons[MAX_LESSON_TITLES - 1].titles).toEqual({ en: `Lesson ${MAX_LESSON_TITLES}` })
    expect(section.lessons[MAX_LESSON_TITLES].titles).toBeNull()
  })

  it('keeps a section whose section.json is missing or broken, without titles', async () => {
    const drive = driveOf({ '/section-01-a/lesson-01-a.json': { locales: 'nonsense' } })

    expect(await readCourseOutline(drive, {})).toEqual([
      { id: 'section-01-a', lessons: [{ id: 'lesson-01-a', titles: {} }], titles: {} },
    ])
  })
})
