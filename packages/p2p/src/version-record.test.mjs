import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import hypercoreCrypto from 'hypercore-crypto'
import IdEncoding from 'hypercore-id-encoding'
import { checkVersionRecord, findAlteredFile, provesPublisher, signVersion, verifyDownloadedVersion } from './version-record.cjs'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'znamo-version-record-'))
const teacher = hypercoreCrypto.keyPair()
const other = hypercoreCrypto.keyPair()
const driveKey = crypto.randomBytes(32)
const otherDriveKey = crypto.randomBytes(32)
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex')

let dir
let count = 0
const file = (name) => path.join(dir, name)
const readSource = () => JSON.parse(fs.readFileSync(file('source.json'), 'utf8'))
const writeSource = (source) => fs.writeFileSync(file('source.json'), JSON.stringify(source))
const verify = (key = driveKey) => verifyDownloadedVersion({ dir, driveKey: key, fsp, path })

function sign(keyPair = teacher, key = driveKey) {
  const versionMeta = fs.readFileSync(file('version-meta.json'))
  writeSource({
    driveKey: IdEncoding.normalize(key),
    publisher: { id: IdEncoding.normalize(keyPair.publicKey), name: 'Ana' },
    ...signVersion({ driveKey: key, keyPair, versionMeta }),
  })
}

function writeMeta() {
  const files = ['course.json', 'section-a/lesson-b.json', 'assets/picture.svg']
  const fileHashes = Object.fromEntries(files.map((name) => [name, sha256(fs.readFileSync(file(name)))]))
  fs.writeFileSync(file('version-meta.json'), JSON.stringify({ cutAt: '', fileHashes, releaseType: 'minor' }))
}

beforeEach(() => {
  dir = path.join(root, String((count += 1)))
  fs.mkdirSync(file('section-a'), { recursive: true })
  fs.mkdirSync(file('assets'))
  fs.writeFileSync(file('course.json'), '{"id":"abcdefghijklmnop","version":"0.1"}')
  fs.writeFileSync(file('section-a/lesson-b.json'), '{"title":"Lesson"}')
  // Larger than one read, so hashing in parts is covered.
  fs.writeFileSync(file('assets/picture.svg'), crypto.randomBytes(600 * 1024))
  writeMeta()
  sign()
})

afterAll(() => fs.rmSync(root, { force: true, recursive: true }))

const altered = { code: 'COURSE_ALTERED' }

describe('verifyDownloadedVersion', () => {
  it('confirms the publisher of an untouched version', async () => {
    expect(await verify()).toBe(true)
  })

  it.each(['course.json', 'section-a/lesson-b.json', 'assets/picture.svg', 'version-meta.json'])(
    'refuses a changed %s',
    async (name) => {
      fs.appendFileSync(file(name), ' ')
      await expect(verify()).rejects.toMatchObject(altered)
    },
  )

  it('refuses a missing file and an added one', async () => {
    fs.writeFileSync(file('section-a/lesson-extra.json'), '{}')
    await expect(verify()).rejects.toMatchObject(altered)
    fs.rmSync(file('section-a/lesson-extra.json'))
    fs.rmSync(file('section-a/lesson-b.json'))
    await expect(verify()).rejects.toMatchObject(altered)
  })

  it('refuses changed files even when version-meta.json was changed to match', async () => {
    fs.writeFileSync(file('section-a/lesson-b.json'), '{"title":"Wrong"}')
    writeMeta()
    await expect(verify()).rejects.toMatchObject(altered)
  })

  it("refuses another publisher's id on someone's own signature", async () => {
    sign(other)
    writeSource({ ...readSource(), publisher: { id: IdEncoding.normalize(teacher.publicKey) } })
    await expect(verify()).rejects.toMatchObject(altered)
  })

  it('refuses a genuine record copied into another drive', async () => {
    writeSource({ ...readSource(), driveKey: IdEncoding.normalize(otherDriveKey) })
    await expect(verify(otherDriveKey)).rejects.toMatchObject(altered)
  })

  it('refuses half a record, and a malformed one', async () => {
    const { signature, ...withoutSignature } = readSource()
    writeSource(withoutSignature)
    await expect(verify()).rejects.toMatchObject(altered)
    writeSource({ ...withoutSignature, signature: signature.slice(2) })
    await expect(verify()).rejects.toMatchObject(altered)
    writeSource({ ...withoutSignature, publisher: null, signature })
    await expect(verify()).rejects.toMatchObject(altered)
  })

  it("a copy signed again by someone else is confirmed as theirs", async () => {
    sign(other)
    expect(await verify()).toBe(true)
    expect(readSource().publisher.id).toBe(IdEncoding.normalize(other.publicKey))
  })

  it("accepts an unsigned version, without confirming its publisher", async () => {
    writeSource({ driveKey: IdEncoding.normalize(driveKey), publisher: { id: IdEncoding.normalize(teacher.publicKey) } })
    expect(await verify()).toBe(false)
  })

  it('ignores files the operating system leaves', async () => {
    fs.writeFileSync(file('assets/.DS_Store'), 'x')
    expect(await verify()).toBe(true)
  })
})

describe('checkVersionRecord', () => {
  it('tells a record for another version from an invalid one', () => {
    const check = checkVersionRecord({ driveKey, source: readSource(), versionMeta: Buffer.from('{}') })
    expect(check).toBe('incomplete')
    expect(provesPublisher(check)).toBe(true)
    expect(checkVersionRecord({ driveKey: otherDriveKey, source: readSource(), versionMeta: null })).toBe('invalid')
    expect(checkVersionRecord({ driveKey, source: null, versionMeta: null })).toBe('missing')
  })

  it('signs the same version the same way every time', () => {
    const before = readSource()
    sign()
    expect(readSource()).toEqual(before)
  })
})

describe('findAlteredFile', () => {
  it('reads paths written on Windows', async () => {
    const meta = JSON.parse(fs.readFileSync(file('version-meta.json'), 'utf8'))
    const fileHashes = Object.fromEntries(Object.entries(meta.fileHashes).map(([name, hash]) => [name.replace('/', '\\'), hash]))
    expect(await findAlteredFile(fsp, path, dir, Buffer.from(JSON.stringify({ fileHashes })))).toBeNull()
  })
})
