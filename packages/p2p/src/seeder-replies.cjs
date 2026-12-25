// The parts of the app-and-seeder messages (SLJ-188, seeder-messages.cjs) that
// sign nothing: codes as hex, pairing codes, and what the seeder sends back.
// No native code, so the app's main process can use them too (it never signs:
// the worker does).

const IdEncoding = require('hypercore-id-encoding')

const VERSION = 1
const KINDS = ['course', 'program', 'channel']
// How much a status may list, so one can't grow without bound.
const MAX_STATUS_ITEMS = 5000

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
  RESULT_REASONS,
  VERSION,
  codeToHex,
  createResult,
  createStatus,
  decodePairingCode,
  encodePairingCode,
  parseResult,
  parseStatus,
}
