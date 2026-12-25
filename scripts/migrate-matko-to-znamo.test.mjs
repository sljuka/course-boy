import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { migrate, newFolderName } from './migrate-matko-to-znamo.mjs'

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex')
const LESSON = '[matko-block]: <> (markdown)\n# Addition\n\nTwo plus two.'

// A data folder as the app left it while it was called Matko: one profile
// with an identity file and a course with a draft and one saved version.
function oldDataFolder() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'znamo-migrate-'))
  const profile = path.join(root, 'data', 'matko', 'profiles', 'ana-0123456789abcdef')
  const course = path.join(profile, 'courses', 'abcdefghijklmnop')
  const version = path.join(course, 'versions', '0.1')
  fs.mkdirSync(path.join(course, 'locales', 'en'), { recursive: true })
  fs.mkdirSync(path.join(version, 'locales', 'en'), { recursive: true })
  fs.writeFileSync(path.join(course, 'locales', 'en', 'lesson-01.md'), LESSON)
  fs.writeFileSync(path.join(version, 'locales', 'en', 'lesson-01.md'), LESSON)
  fs.writeFileSync(path.join(version, 'course.json'), '{"title":"Sums"}')
  fs.writeFileSync(
    path.join(version, 'version-meta.json'),
    JSON.stringify({ fileHashes: { 'course.json': sha256('{"title":"Sums"}'), 'locales/en/lesson-01.md': sha256(LESSON) } }),
  )
  fs.writeFileSync(
    path.join(profile, 'publisher-identity.matko-identity'),
    JSON.stringify({ format: 'matko-identity', formatVersion: 1, publisherId: 'abc' }, null, 2),
  )
  fs.mkdirSync(path.join(root, 'home', '.matko-seed'), { recursive: true })
  return { dataRoot: path.join(root, 'data'), seedRoot: path.join(root, 'home'), root }
}

describe('migrate-matko-to-znamo', () => {
  it('names the new folders after the old ones', () => {
    expect(newFolderName('matko')).toBe('znamo')
    expect(newFolderName('Matko')).toBe('Znamo')
    expect(newFolderName('matko-instance-2')).toBe('znamo-instance-2')
    expect(newFolderName('matkovic')).toBeNull()
  })

  it('only tells what it would do without --apply', () => {
    const { dataRoot, seedRoot } = oldDataFolder()
    const log = migrate({ dataRoot, seedRoot })
    expect(log.some((line) => line.startsWith('move '))).toBe(true)
    expect(fs.existsSync(path.join(dataRoot, 'matko'))).toBe(true)
    expect(fs.existsSync(path.join(dataRoot, 'znamo'))).toBe(false)
  })

  it('moves the data folder, the identity file, the markers and the seeder folder', () => {
    const { dataRoot, seedRoot } = oldDataFolder()
    migrate({ apply: true, dataRoot, seedRoot })

    const profile = path.join(dataRoot, 'znamo', 'profiles', 'ana-0123456789abcdef')
    expect(fs.existsSync(path.join(dataRoot, 'matko'))).toBe(false)
    expect(fs.existsSync(path.join(profile, 'publisher-identity.matko-identity'))).toBe(false)
    const identity = JSON.parse(fs.readFileSync(path.join(profile, 'publisher-identity.znamo-identity'), 'utf8'))
    expect(identity).toEqual({ format: 'znamo-identity', formatVersion: 1, publisherId: 'abc' })

    const course = path.join(profile, 'courses', 'abcdefghijklmnop')
    const draft = fs.readFileSync(path.join(course, 'locales', 'en', 'lesson-01.md'), 'utf8')
    expect(draft.startsWith('[znamo-block]: <> (markdown)')).toBe(true)
    const version = path.join(course, 'versions', '0.1')
    const meta = JSON.parse(fs.readFileSync(path.join(version, 'version-meta.json'), 'utf8'))
    expect(meta.fileHashes['locales/en/lesson-01.md']).toBe(sha256(draft))
    expect(meta.fileHashes['course.json']).toBe(sha256('{"title":"Sums"}'))

    expect(fs.existsSync(path.join(seedRoot, '.znamo-seed'))).toBe(true)
    expect(fs.existsSync(path.join(seedRoot, '.matko-seed'))).toBe(false)
  })

  it('does nothing more when run again, and never overwrites a folder already there', () => {
    const { dataRoot, seedRoot } = oldDataFolder()
    migrate({ apply: true, dataRoot, seedRoot })
    expect(migrate({ apply: true, dataRoot, seedRoot })).toEqual(['Nothing to move: no data from Matko was found.'])

    fs.mkdirSync(path.join(dataRoot, 'matko'))
    const log = migrate({ apply: true, dataRoot, seedRoot })
    expect(log.some((line) => line.includes('already exists'))).toBe(true)
    expect(fs.existsSync(path.join(dataRoot, 'matko'))).toBe(true)
  })
})
