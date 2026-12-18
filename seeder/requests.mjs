// What the seeder does with a frame from a teacher's app (SLJ-188): checks it
// (packages/p2p/src/seeder-messages.cjs), acts on it, and returns the frames
// to send back. Pure apart from the data folder, so it's tested without a
// network (requests.test.mjs).
//
// - pair: a valid unused token pairs the teacher.
// - keep: adds the code, asked for by that teacher, unless the admin removed
//   it (then refused: "not-allowed").
// - drop: that teacher no longer asks for it; it goes when nobody else does.
// - status: what that teacher asked for and how it's doing, what the admin
//   removed of theirs, and the disk.
// - unpair: everything only they asked for goes, and they're forgotten.
// - A correctly signed request of a type this seeder doesn't know is ignored.
import IdEncoding from 'hypercore-id-encoding'
import messages from '../packages/p2p/src/seeder-messages.cjs'
import { addCode, dropAllAsks, dropAsk, readKeptList } from './kept-list.mjs'
import { isPaired, isRemoved, lastSeq, noteSeq, pairWithToken, readPairing, unpairTeacher } from './pairing.mjs'

const { checkRequest, createResult, createStatus } = messages

const toCode = (hex) => IdEncoding.normalize(Buffer.from(hex, 'hex'))

// The status for one teacher. `kept`: the worker's report (LIST_KEPT_DRIVES,
// codes in z-base-32); `space`: space.mjs's state.
export function statusFor(dataDir, publisher, { kept = [], space = null } = {}) {
  const byCode = new Map(kept.map((entry) => [entry.driveKey, entry]))
  const items = readKeptList(dataDir)
    .filter((entry) => entry.askedBy.includes(publisher))
    .map((entry) => {
      const reported = byCode.get(entry.code)
      return {
        code: entry.code,
        kind: reported?.kind ?? 'course',
        since: reported?.kept?.keptAt ? Date.parse(reported.kept.keptAt) : null,
        state: reported?.state === 'kept' || reported?.state === 'error' ? reported.state : 'fetching',
        version: reported?.version ?? null,
      }
    })
  const removed = readPairing(dataDir)
    .removed.filter((entry) => entry.askedBy?.includes(publisher))
    .map((entry) => ({ at: Date.parse(entry.at), code: entry.code }))
  const disk = { free: space?.disk?.free ?? null, used: space?.storeBytes ?? null, yours: null }
  return createStatus({ disk, items, removed })
}

// The frames to send back for `frame`, from the app whose connection key is
// `peer`. `seederKey`: this seeder's key (hex). `state()`: { kept, space }
// for a status.
export function handleFrame(dataDir, { frame, now = Date.now(), seederKey, state = () => ({}) }) {
  const pairing = readPairing(dataDir)
  const outcome = checkRequest(frame, {
    isPaired: (publisher) => isPaired(pairing, publisher),
    lastSeq: (publisher) => lastSeq(pairing, publisher),
    now,
    seederKey,
  })
  const seq = Number.isSafeInteger(frame?.seq) ? frame.seq : 0
  if (outcome.status === 'refused') return [createResult({ reason: outcome.reason, seq, status: 'refused' })]

  const { body, publisher, type } = outcome.request
  if (outcome.status === 'ignored') {
    noteSeq(dataDir, publisher, seq)
    return [createResult({ reason: 'unknown-type', seq, status: 'ignored' })]
  }

  if (type === 'pair') {
    // The token is the proof; the number starts counting once paired.
    if (!pairWithToken(dataDir, body.token, publisher, now)) {
      return [createResult({ reason: 'bad-token', seq, status: 'refused' })]
    }
    noteSeq(dataDir, publisher, seq)
    return [createResult({ seq, status: 'ok' })]
  }

  noteSeq(dataDir, publisher, seq)
  const ok = [createResult({ seq, status: 'ok' })]
  if (type === 'keep') {
    const code = toCode(body.code)
    if (isRemoved(pairing, code)) return [createResult({ reason: 'not-allowed', seq, status: 'refused' })]
    addCode(dataDir, code, new Date(now), publisher)
    return ok
  }
  if (type === 'drop') {
    dropAsk(dataDir, toCode(body.code), publisher)
    return ok
  }
  if (type === 'unpair') {
    dropAllAsks(dataDir, publisher)
    unpairTeacher(dataDir, publisher)
    return ok
  }
  // status
  return [...ok, statusFor(dataDir, publisher, state())]
}
