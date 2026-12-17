// What a teacher's app and their seeder say to each other (SLJ-188, "My
// seeders"): what the records hold, how they're signed, and what each side
// accepts from the other.
//
// - **Pairing:** the seeder makes a one-time pairing code, its own key and a
//   random token. The app connects to that key (the transport proves it's
//   the seeder) and sends a signed "pair" request with the token; the seeder
//   checks the token and adds the teacher's Publisher ID to its paired list.
// - **Requests** go from the app to a seeder it's paired with: keep a code,
//   drop a code, send your status, forget me. Each is signed with the
//   teacher's publishing identity (its creator key, whose public key is the
//   Publisher ID), names the seeder it's for (so it can't be replayed to
//   another one) and carries a number that only goes up per teacher and
//   seeder (so it can't be replayed to the same one). It's signed when it's
//   queued, not when it's sent: a seeder that's offline at Publish time gets
//   it later without the identity being unlocked.
// - **Replies** go from the seeder to the app: the outcome of a request, and
//   the seeder's status. They're not signed: they arrive on a connection
//   whose other end is the paired seeder's key, which the transport already
//   proves.
//
// Every record is typed and versioned. A request of a type this side doesn't
// know, correctly signed and in order, is ignored rather than refused, so an
// older seeder keeps working with a newer app and the other way round. That
// leaves room for payments (SLJ-189) without changing pairing.
//
// What's signed is a fixed byte layout built from the fields, with the body as
// canonical JSON (sorted keys, no spaces), never the record's own JSON, so
// key order or whitespace can't change a signature. Every check here is pure,
// so it's the same on the app and the seeder, and seeder-messages.test.mjs
// covers it.

const sodium = require('sodium-native')
const IdEncoding = require('hypercore-id-encoding')

const REQUEST_CONTEXT = Buffer.from('matko-seeder-request/1')
const VERSION = 1

// The request types version 1 knows.
const REQUEST_TYPES = ['pair', 'keep', 'drop', 'status', 'unpair']
const KINDS = ['course', 'program', 'channel']

// A request dated later than this ahead of the receiver's clock is refused, so
// one can't be prepared now and stay valid forever with a future date.
const MAX_CLOCK_AHEAD_MS = 5 * 60_000
// A request's body, as canonical JSON, at most this many bytes.
const MAX_BODY_BYTES = 4096
// How much a status may list, so one can't grow without bound.
const MAX_STATUS_ITEMS = 5000

const HEX_KEY = /^[0-9a-f]{64}$/
const HEX_SIGNATURE = /^[0-9a-f]{128}$/

// The same JSON for the same data, whatever the key order: what a body's
// signature covers.
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

function uint64(value) {
  const out = Buffer.alloc(8)
  out.writeBigUInt64BE(BigInt(value))
  return out
}

function lengthPrefixed(text, bytes) {
  const data = Buffer.from(text)
  const prefix = Buffer.alloc(bytes)
  prefix.writeUIntBE(data.length, 0, bytes)
  return [prefix, data]
}

// What a request's signature covers: the seeder, the teacher, the number, the
// date, the type and the body.
function signablePayload({ body, date, publisher, seeder, seq, type }) {
  return Buffer.concat([
    REQUEST_CONTEXT,
    Buffer.from(seeder, 'hex'),
    Buffer.from(publisher, 'hex'),
    uint64(seq),
    uint64(date),
    ...lengthPrefixed(type, 1),
    ...lengthPrefixed(canonicalJson(body), 2),
  ])
}

// A course's, program's or channel's code (z-base-32, or hex) as hex, or null
// if it isn't one.
function codeToHex(code) {
  if (typeof code !== 'string') return null
  try {
    const key = IdEncoding.decode(code)
    return key.length === 32 ? key.toString('hex') : null
  } catch {
    return null
  }
}

// Why a known request type's body isn't valid, or null.
function bodyProblem(type, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'invalid'
  if (type === 'keep') {
    if (!HEX_KEY.test(body.code ?? '')) return 'invalid'
    if (!KINDS.includes(body.kind)) return 'invalid'
    return Object.keys(body).length === 2 ? null : 'invalid'
  }
  if (type === 'drop') return HEX_KEY.test(body.code ?? '') && Object.keys(body).length === 1 ? null : 'invalid'
  if (type === 'pair') return HEX_KEY.test(body.token ?? '') && Object.keys(body).length === 1 ? null : 'invalid'
  // status and unpair carry nothing.
  return Object.keys(body).length === 0 ? null : 'invalid'
}

// A new request from the teacher's app. `keyPair` is the publishing identity's
// creator key pair; `seederKey` the paired seeder's key (32 bytes or hex);
// `seq` this teacher's next number for that seeder. Throws on a body that
// isn't valid for its type.
function createRequest({ body = {}, date = Date.now(), keyPair, seederKey, seq, type }) {
  if (REQUEST_TYPES.includes(type) && bodyProblem(type, body)) {
    throw Object.assign(new Error(`A "${type}" request can't have that body`), { code: 'invalid' })
  }
  if (!Number.isSafeInteger(seq) || seq < 1) throw new Error('A request number must be a whole number from 1')
  const seeder = Buffer.isBuffer(seederKey) ? seederKey.toString('hex') : seederKey
  const request = { body, date, publisher: keyPair.publicKey.toString('hex'), seeder, seq, type, v: VERSION }
  const signature = Buffer.alloc(sodium.crypto_sign_BYTES)
  sodium.crypto_sign_detached(signature, signablePayload(request), keyPair.secretKey)
  return { ...request, sig: signature.toString('hex') }
}

// Shortcuts for the requests the app sends.
function keepRequest(options, code, kind) {
  const hex = codeToHex(code)
  if (!hex) throw Object.assign(new Error('Not a code'), { code: 'invalid' })
  return createRequest({ ...options, body: { code: hex, kind }, type: 'keep' })
}

function dropRequest(options, code) {
  const hex = codeToHex(code)
  if (!hex) throw Object.assign(new Error('Not a code'), { code: 'invalid' })
  return createRequest({ ...options, body: { code: hex }, type: 'drop' })
}

// What a seeder makes of a request. `seederKey` is its own key (hex);
// `isPaired(publisherHex)` whether that teacher is paired with it;
// `lastSeq(publisherHex)` the highest number it has accepted from them (0 if
// none). A "pair" request is the one a teacher sends before being paired: it
// isn't refused as not paired, and the seeder checks its token instead.
// Returns one of:
// - { status: 'ok', request }: act on it, then remember its seq.
// - { status: 'ignored', reason: 'unknown-type', request }: correctly signed
//   and in order, of a type this side doesn't know. Remember its seq, do
//   nothing else.
// - { status: 'refused', reason }: invalid, for another seeder, from a teacher
//   it isn't paired with, badly signed, replayed or dated in the future.
function checkRequest(record, { isPaired, lastSeq, now = Date.now(), seederKey }) {
  const refused = (reason) => ({ reason, status: 'refused' })
  if (!record || typeof record !== 'object') return refused('invalid')
  const { body, date, publisher, seeder, seq, sig, type, v } = record
  if (v !== VERSION) return refused('unknown-version')
  if (typeof type !== 'string' || type.length === 0 || type.length > 64) return refused('invalid')
  if (!HEX_KEY.test(publisher ?? '') || !HEX_KEY.test(seeder ?? '') || !HEX_SIGNATURE.test(sig ?? '')) {
    return refused('invalid')
  }
  if (!Number.isSafeInteger(seq) || seq < 1 || !Number.isSafeInteger(date) || date < 0) return refused('invalid')
  if (!body || typeof body !== 'object' || Array.isArray(body)) return refused('invalid')
  if (Buffer.byteLength(canonicalJson(body)) > MAX_BODY_BYTES) return refused('invalid')

  if (seeder !== seederKey) return refused('wrong-seeder')
  if (type !== 'pair' && !isPaired(publisher)) return refused('not-paired')
  const payload = signablePayload({ body, date, publisher, seeder, seq, type })
  if (!sodium.crypto_sign_verify_detached(Buffer.from(sig, 'hex'), payload, Buffer.from(publisher, 'hex'))) {
    return refused('bad-signature')
  }
  if (seq <= lastSeq(publisher)) return refused('replayed')
  if (date > now + MAX_CLOCK_AHEAD_MS) return refused('from-the-future')

  const request = { body, date, publisher, seeder, seq, type }
  if (!REQUEST_TYPES.includes(type)) return { reason: 'unknown-type', request, status: 'ignored' }
  if (bodyProblem(type, body)) return refused('invalid')
  return { request, status: 'ok' }
}

// --- Pairing codes -------------------------------------------------------------

// A pairing code: the seeder's key and a one-time token, each as z-base-32 (like a
// course's code), joined by a dash.
function encodePairingCode(seederKey, token) {
  return `${IdEncoding.normalize(seederKey)}-${IdEncoding.normalize(token)}`
}

// { seederKey, token } (hex) from a pasted or scanned pairing code, or null.
function decodePairingCode(text) {
  const parts = String(text ?? '').trim().toLowerCase().split('-')
  if (parts.length !== 2) return null
  const seederKey = codeToHex(parts[0])
  const token = codeToHex(parts[1])
  return seederKey && token ? { seederKey, token } : null
}

function pairRequest(options, token) {
  return createRequest({ ...options, body: { token }, type: 'pair' })
}

// --- From the seeder ---------------------------------------------------------

// Why the seeder didn't do what was asked: the admin removed that code and
// doesn't allow it, the disk is too full, the code couldn't be looked up, a
// pairing code was wrong, used or too old, or the request itself was refused
// (checkRequest's reasons).
const RESULT_REASONS = [
  'not-allowed',
  'bad-token',
  'no-space',
  'not-found',
  'invalid',
  'unknown-version',
  'wrong-seeder',
  'not-paired',
  'bad-signature',
  'replayed',
  'from-the-future',
  'unknown-type',
]

// The outcome of one request: `status` ok, ignored or refused, with a reason
// unless ok.
function createResult({ reason = null, seq, status }) {
  return { reason, seq, status, type: 'result', v: VERSION }
}

// What a kept item's state is: still downloading, kept in full, or failing.
const ITEM_STATES = ['fetching', 'kept', 'error']

function nonNegative(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

// The seeder's status, for one teacher: what it keeps that they asked for, what
// it refused or its admin removed, and its disk. `yours` is the space this
// teacher's items take.
function createStatus({ disk, items = [], refused = [], removed = [] }) {
  return { disk, items, refused, removed, type: 'status', v: VERSION }
}

// A status from the seeder, as the app keeps it: well-formed entries only,
// capped, with codes as hex. Null if it isn't a status at all.
function parseStatus(record) {
  if (!record || record.type !== 'status' || record.v !== VERSION) return null
  const list = (value) => (Array.isArray(value) ? value.slice(0, MAX_STATUS_ITEMS) : [])
  const items = list(record.items).flatMap((item) => {
    const code = codeToHex(item?.code)
    if (!code || !KINDS.includes(item.kind) || !ITEM_STATES.includes(item.state)) return []
    const version = typeof item.version === 'string' && item.version.length <= 32 ? item.version : null
    return [{ code, kind: item.kind, since: nonNegative(item.since), state: item.state, version }]
  })
  const refused = list(record.refused).flatMap((entry) => {
    const code = codeToHex(entry?.code)
    return code && RESULT_REASONS.includes(entry.reason) ? [{ code, reason: entry.reason }] : []
  })
  const removed = list(record.removed).flatMap((entry) => {
    const code = codeToHex(entry?.code)
    return code ? [{ at: nonNegative(entry.at), code }] : []
  })
  const disk = record.disk && typeof record.disk === 'object' ? record.disk : {}
  return {
    disk: { free: nonNegative(disk.free), used: nonNegative(disk.used), yours: nonNegative(disk.yours) },
    items,
    refused,
    removed,
  }
}

// A result from the seeder, or null if it isn't one.
function parseResult(record) {
  if (!record || record.type !== 'result' || record.v !== VERSION) return null
  if (!Number.isSafeInteger(record.seq) || record.seq < 1) return null
  if (!['ok', 'ignored', 'refused'].includes(record.status)) return null
  const reason = RESULT_REASONS.includes(record.reason) ? record.reason : null
  return { reason, seq: record.seq, status: record.status }
}

module.exports = {
  KINDS,
  MAX_CLOCK_AHEAD_MS,
  REQUEST_TYPES,
  canonicalJson,
  checkRequest,
  codeToHex,
  createRequest,
  createResult,
  createStatus,
  decodePairingCode,
  dropRequest,
  encodePairingCode,
  keepRequest,
  pairRequest,
  parseResult,
  parseStatus,
}
