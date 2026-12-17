// Which teachers are paired with this seeder (SLJ-188, "My seeders"), the
// one-time pairing tokens it handed out, and the codes its admin removed.
//
// <data>/pairing.json
//   { teachers: [{ publisher, pairedAt, lastSeq }],
//     tokens:   [{ hash, expiresAt }],
//     removed:  [{ code, at, askedBy }] }
//
// - A teacher is their Publisher ID (hex). `lastSeq` is the highest request
//   number accepted from them, so an old request can't be played again.
// - A token is kept only as its hash, so reading the file doesn't give a
//   working pairing code. It's good once, for an hour.
// - A removed code isn't allowed back until the admin allows it, so a
//   teacher's next Publish doesn't quietly add it again. `askedBy` is who
//   had asked for it, so their app can say it was removed.
//
// Written atomically: a temp file, then a rename.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export const PAIRING_FILE = 'pairing.json'
export const TOKEN_TTL_MS = 60 * 60_000
// At most this many unused tokens are kept; older ones are dropped.
const MAX_TOKENS = 20

const HEX_KEY = /^[0-9a-f]{64}$/

function file(dataDir) {
  return path.join(dataDir, PAIRING_FILE)
}

const empty = () => ({ removed: [], teachers: [], tokens: [] })

// The file's contents; empty if there's none yet. One that can't be read is
// an error, never treated as empty (that would forget every teacher).
export function readPairing(dataDir) {
  let text
  try {
    text = fs.readFileSync(file(dataDir), 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return empty()
    throw error
  }
  const parsed = JSON.parse(text)
  return {
    removed: Array.isArray(parsed.removed) ? parsed.removed.filter((entry) => typeof entry?.code === 'string') : [],
    teachers: Array.isArray(parsed.teachers) ? parsed.teachers.filter((entry) => HEX_KEY.test(entry?.publisher ?? '')) : [],
    tokens: Array.isArray(parsed.tokens) ? parsed.tokens.filter((entry) => typeof entry?.hash === 'string') : [],
  }
}

function writePairing(dataDir, pairing) {
  fs.mkdirSync(dataDir, { recursive: true })
  const temp = `${file(dataDir)}.${process.pid}.tmp`
  fs.writeFileSync(temp, JSON.stringify(pairing, null, 2) + '\n')
  fs.renameSync(temp, file(dataDir))
}

function update(dataDir, change) {
  const pairing = readPairing(dataDir)
  const result = change(pairing)
  writePairing(dataDir, pairing)
  return result
}

const tokenHash = (token) => crypto.createHash('sha256').update(Buffer.from(token, 'hex')).digest('hex')

// A new one-time token (hex, 32 bytes), good for TOKEN_TTL_MS.
export function newPairingToken(dataDir, now = Date.now()) {
  const token = crypto.randomBytes(32).toString('hex')
  update(dataDir, (pairing) => {
    pairing.tokens = [...pairing.tokens.filter((entry) => entry.expiresAt > now), { expiresAt: now + TOKEN_TTL_MS, hash: tokenHash(token) }].slice(-MAX_TOKENS)
  })
  return token
}

// Pairs the teacher if `token` is a valid unused one, and uses it up. False
// otherwise. Pairing again with a new token is fine: it changes nothing.
export function pairWithToken(dataDir, token, publisher, now = Date.now()) {
  if (!HEX_KEY.test(token ?? '') || !HEX_KEY.test(publisher ?? '')) return false
  return update(dataDir, (pairing) => {
    const hash = tokenHash(token)
    const found = pairing.tokens.find((entry) => entry.hash === hash && entry.expiresAt > now)
    pairing.tokens = pairing.tokens.filter((entry) => entry.hash !== hash && entry.expiresAt > now)
    if (!found) return false
    if (!pairing.teachers.some((teacher) => teacher.publisher === publisher)) {
      pairing.teachers.push({ lastSeq: 0, pairedAt: new Date(now).toISOString(), publisher })
    }
    return true
  })
}

export function isPaired(pairing, publisher) {
  return pairing.teachers.some((teacher) => teacher.publisher === publisher)
}

export function lastSeq(pairing, publisher) {
  return pairing.teachers.find((teacher) => teacher.publisher === publisher)?.lastSeq ?? 0
}

// Remembers the highest request number taken from a paired teacher.
export function noteSeq(dataDir, publisher, seq) {
  update(dataDir, (pairing) => {
    const teacher = pairing.teachers.find((entry) => entry.publisher === publisher)
    if (teacher && seq > teacher.lastSeq) teacher.lastSeq = seq
  })
}

// Forgets a teacher; false if they weren't paired.
export function unpairTeacher(dataDir, publisher) {
  return update(dataDir, (pairing) => {
    const before = pairing.teachers.length
    pairing.teachers = pairing.teachers.filter((teacher) => teacher.publisher !== publisher)
    return pairing.teachers.length < before
  })
}

export function isRemoved(pairing, code) {
  return pairing.removed.some((entry) => entry.code === code)
}

// The admin removed a code: not allowed back until `allowCode`.
export function markRemoved(dataDir, code, askedBy = [], now = Date.now()) {
  update(dataDir, (pairing) => {
    pairing.removed = [...pairing.removed.filter((entry) => entry.code !== code), { askedBy, at: new Date(now).toISOString(), code }]
  })
}

// The admin allows a removed code again; false if it wasn't removed.
export function allowCode(dataDir, code) {
  return update(dataDir, (pairing) => {
    const before = pairing.removed.length
    pairing.removed = pairing.removed.filter((entry) => entry.code !== code)
    return pairing.removed.length < before
  })
}
