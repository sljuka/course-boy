import { describe, expect, it } from 'vitest'
import { describePeek, lookUp } from './look.mjs'

// SLJ-194: what a code is, before the seeder keeps it.
describe('looking a code up (seeder/look.mjs)', () => {
  it('describes a course from its manifest, listing and source', () => {
    expect(
      describePeek({
        contents: { bytes: 2048, files: 12, lessons: 3, limit: null, sections: 1, tests: 0 },
        kind: 'course',
        manifest: { defaultLocale: 'sr', locales: { en: { title: 'Fractions' }, sr: { title: 'Razlomci' } }, version: '0.4' },
        peers: 2,
        publisherId: 'abc',
        publisherName: ' Ana ',
      }),
    ).toEqual({
      bytes: 2048,
      courseCount: null,
      files: 12,
      kind: 'course',
      limit: null,
      peers: 2,
      publisherId: 'abc',
      publisherName: 'Ana',
      status: 'found',
      title: 'Razlomci',
      version: '0.4',
    })
  })

  it('tells a channel from a program, and counts what it lists', () => {
    const program = { courses: [{}, {}], defaultLocale: 'en', locales: { en: { title: 'A program' } } }
    expect(describePeek({ kind: 'program', manifest: program })).toMatchObject({ courseCount: 2, kind: 'program', title: 'A program', version: null })
    expect(describePeek({ kind: 'program', manifest: { ...program, kind: 'channel' } })).toMatchObject({ kind: 'channel' })
  })

  it('takes nothing on trust from the manifest', () => {
    const described = describePeek({
      contents: { bytes: -1, files: 'many', limit: 'COURSE_TOO_BIG' },
      kind: 'course',
      manifest: { defaultLocale: 'xx', locales: { en: { title: 'x'.repeat(500) } }, version: 7 },
      peers: 'lots',
      publisherName: 42,
    })
    expect(described).toMatchObject({ bytes: null, files: null, limit: 'COURSE_TOO_BIG', peers: 0, publisherName: null, version: null })
    expect(described.title).toHaveLength(200)
    expect(describePeek({ kind: 'course', manifest: null })).toMatchObject({ title: null })
  })

  it("says when nobody sharing it is online, or it isn't Znamo's", async () => {
    const failing = (error) => ({ request: async () => Promise.reject(Object.assign(new Error('x'), error)) })
    expect(await lookUp(failing({ code: 'NOT_FOUND', fromWorker: true }), 'code')).toEqual({ status: 'nobody-online' })
    expect(await lookUp(failing({ code: 'NOT_MATKO', fromWorker: true }), 'code')).toEqual({ status: 'not-matko' })
    expect(await lookUp(failing({ code: 'ERROR', fromWorker: true }), 'code')).toEqual({ status: 'not-matko' })
    await expect(lookUp(failing({}), 'code')).rejects.toThrow('x')
  })

  it('asks the worker for the contents too', async () => {
    let asked = null
    const worker = {
      request: async (command, payload) => {
        asked = { command, payload }
        return { kind: 'course', manifest: { locales: { en: { title: 'T' } } } }
      },
    }
    expect(await lookUp(worker, 'the-code')).toMatchObject({ status: 'found', title: 'T' })
    expect(asked.payload).toEqual({ driveKey: 'the-code', withContents: true })
  })
})
