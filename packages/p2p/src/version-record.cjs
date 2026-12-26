// Who published a course's version, provably (SLJ-18).
//
// `source.json` in a course's drive names its publisher, but anyone can write
// any Publisher ID there. When a version is published, the worker also signs a
// record with the publishing identity, kept in the same file:
//
//   versionMetaHash: "sha256:<hex>"  the hash of the version's version-meta.json,
//                                    which holds the hash of every other file
//   signature: "<hex>"               over the drive's key, the Publisher ID and
//                                    that hash
//
// The drive's key is part of what's signed, so a record copied into another
// drive, together with the files it covers, proves nothing there.
//
// What's signed is a fixed byte layout, never the JSON, so key order or
// whitespace can't change a signature. The publisher's name isn't covered: it
// stays a claim, always shown with the Publisher ID.
//
// Signatures are optional: courses published before SLJ-18 and courses with
// several maintainers have none. Their publisher is unconfirmed, not refused.
//
// No Bare specifics: `fsp` and `path` are passed in (bare-fs / bare-path in the
// worker, node's in version-record.test.mjs).
const IdEncoding = require('hypercore-id-encoding')
const sodium = require('sodium-native')

// A permanent network name (contract 14 in docs/contracts.md).
const RECORD_CONTEXT = Buffer.from('matko-version-record/1')
const HASH_PATTERN = /^sha256:([0-9a-f]{64})$/
const HEX_SIGNATURE = /^[0-9a-f]{128}$/
const READ_CHUNK_BYTES = 256 * 1024

// The files a version's version-meta.json can't list: itself, and source.json,
// which belongs to the drive.
const UNLISTED_FILES = new Set(['source.json', 'version-meta.json'])
// Left by the operating system when a folder is opened; never course content.
const SYSTEM_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini'])

function sha256(buffer) {
  const out = Buffer.alloc(sodium.crypto_hash_sha256_BYTES)
  sodium.crypto_hash_sha256(out, buffer)
  return out.toString('hex')
}

function payload(driveKey, publisherKey, hashHex) {
  return Buffer.concat([RECORD_CONTEXT, driveKey, publisherKey, Buffer.from(hashHex, 'hex')])
}

// The fields to add to source.json. `versionMeta`: version-meta.json's bytes.
function signVersion({ driveKey, keyPair, versionMeta }) {
  const hash = sha256(versionMeta)
  const signature = Buffer.alloc(sodium.crypto_sign_BYTES)
  sodium.crypto_sign_detached(signature, payload(driveKey, keyPair.publicKey, hash), keyPair.secretKey)
  return { signature: signature.toString('hex'), versionMetaHash: `sha256:${hash}` }
}

// What a drive's source.json proves about its publisher:
// - "missing": not signed; the Publisher ID is only a claim.
// - "invalid": signed, but not by that publisher for this drive.
// - "incomplete": theirs, but for another version than `versionMeta` (read
//   while a new version is being published, or altered since).
// - "valid": theirs, and for this version.
function checkVersionRecord({ driveKey, source, versionMeta }) {
  const { signature, versionMetaHash } = source ?? {}
  if (signature === undefined && versionMetaHash === undefined) return 'missing'
  if (typeof signature !== 'string' || !HEX_SIGNATURE.test(signature)) return 'invalid'
  const hash = typeof versionMetaHash === 'string' ? HASH_PATTERN.exec(versionMetaHash)?.[1] : null
  if (!hash) return 'invalid'

  let publisherKey
  try {
    publisherKey = IdEncoding.decode(source.publisher.id)
  } catch {
    return 'invalid'
  }
  const signed = payload(IdEncoding.decode(driveKey), publisherKey, hash)
  if (!sodium.crypto_sign_verify_detached(Buffer.from(signature, 'hex'), signed, publisherKey)) return 'invalid'
  return versionMeta && sha256(versionMeta) === hash ? 'valid' : 'incomplete'
}

// Whether that proves who publishes at this address, whichever version it's for.
function provesPublisher(check) {
  return check === 'valid' || check === 'incomplete'
}

async function hashFile(fsp, filePath) {
  const state = Buffer.alloc(sodium.crypto_hash_sha256_STATEBYTES)
  sodium.crypto_hash_sha256_init(state)
  const chunk = Buffer.alloc(READ_CHUNK_BYTES)
  const file = await fsp.open(filePath, 'r')
  try {
    while (true) {
      const { bytesRead } = await file.read(chunk, 0, chunk.byteLength, null)
      if (bytesRead === 0) break
      sodium.crypto_hash_sha256_update(state, chunk.subarray(0, bytesRead))
    }
  } finally {
    await file.close()
  }
  const out = Buffer.alloc(sodium.crypto_hash_sha256_BYTES)
  sodium.crypto_hash_sha256_final(state, out)
  return out.toString('hex')
}

// Every file under `dir`, relative, with `/` between folders.
async function listFiles(fsp, path, dir) {
  const files = []
  const pending = ['']
  while (pending.length > 0) {
    const relative = pending.pop()
    for (const name of await fsp.readdir(path.join(dir, relative))) {
      const child = relative ? `${relative}/${name}` : name
      const stat = await fsp.lstat(path.join(dir, child))
      if (stat.isDirectory()) pending.push(child)
      else if (!SYSTEM_FILES.has(name)) files.push(child)
    }
  }
  return files
}

// The first file under `dir` that isn't as `versionMeta` records it (changed,
// missing, or not listed), or null when every one is. Only files found on disk
// are read: a path from version-meta.json is never opened.
async function findAlteredFile(fsp, path, dir, versionMeta) {
  let fileHashes
  try {
    fileHashes = JSON.parse(versionMeta.toString()).fileHashes
  } catch {
    return 'version-meta.json'
  }
  if (!fileHashes || typeof fileHashes !== 'object') return 'version-meta.json'

  const expected = new Map(Object.entries(fileHashes).map(([file, hash]) => [file.replace(/\\/g, '/'), hash]))
  for (const file of await listFiles(fsp, path, dir)) {
    if (UNLISTED_FILES.has(file)) continue
    if (!expected.has(file) || (await hashFile(fsp, path.join(dir, file))) !== expected.get(file)) return file
    expected.delete(file)
  }
  const [missing] = expected.keys()
  return missing ?? null
}

// A course whose files aren't what its publisher signed. The message starts
// with the code: Electron's IPC passes on only the message (transfer-errors.ts).
function alteredError(detail) {
  return Object.assign(new Error(`COURSE_ALTERED: This course is not as its publisher signed it (${detail})`), {
    code: 'COURSE_ALTERED',
  })
}

// Checks a downloaded version in `dir` before it's used. Returns whether its
// publisher is confirmed (false: not signed); throws COURSE_ALTERED when it's
// signed and anything doesn't match.
async function verifyDownloadedVersion({ driveKey, fsp, path, dir }) {
  const read = (name) => fsp.readFile(path.join(dir, name)).catch(() => null)
  const [sourceFile, versionMeta] = [await read('source.json'), await read('version-meta.json')]
  let source = null
  try {
    source = JSON.parse(sourceFile.toString())
  } catch {
    // Refused by verifySource (course-source.cjs).
  }

  const check = checkVersionRecord({ driveKey, source, versionMeta })
  if (check === 'missing') return false
  if (check !== 'valid') throw alteredError(check === 'invalid' ? 'source.json' : 'version-meta.json')
  const altered = await findAlteredFile(fsp, path, dir, versionMeta)
  if (altered !== null) throw alteredError(altered)
  return true
}

module.exports = { checkVersionRecord, findAlteredFile, provesPublisher, signVersion, verifyDownloadedVersion }
