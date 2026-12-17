// What the seeder's admin does to the list (SLJ-188), the same from the page
// (web.mjs) and the command line (cli.mjs):
//
// - Adding a code by hand also allows it again, if it had been removed.
// - Removing a code takes it off the list whoever asked for it. If a paired
//   teacher had asked for it, it's also marked removed, so their next Publish
//   doesn't quietly add it back; their app is told. A code only added here is
//   just removed.
// - Unpairing a teacher drops what only they asked for and forgets them.
import fs from 'node:fs'
import path from 'node:path'
import { HERE, addCode, dropAllAsks, readKeptList, removeCode } from './kept-list.mjs'
import { allowCode, markRemoved, newPairingToken, unpairTeacher } from './pairing.mjs'
import messages from '../packages/p2p/src/seeder-messages.cjs'

const { encodePairingCode } = messages
// run.mjs's STATUS_FILE (not imported: run.mjs imports the page, which imports this).
const STATUS_FILE = 'status.json'

export function adminAdd(dataDir, code, now = new Date()) {
  const allowed = allowCode(dataDir, code)
  return { added: addCode(dataDir, code, now), allowed }
}

// { removed, forTeachers }: whether it was on the list, and the teachers it
// was removed from (who'll be told).
export function adminRemove(dataDir, code, now = Date.now()) {
  const entry = readKeptList(dataDir).find((item) => item.code === code)
  const teachers = (entry?.askedBy ?? []).filter((asker) => asker !== HERE)
  const removed = removeCode(dataDir, code)
  if (teachers.length > 0) markRemoved(dataDir, code, teachers, now)
  return { forTeachers: teachers, removed }
}

export function adminUnpair(dataDir, publisher) {
  const dropped = dropAllAsks(dataDir, publisher)
  return { dropped, unpaired: unpairTeacher(dataDir, publisher) }
}

// A pairing code for a teacher's app, good once for an hour. Needs the
// seeder's key, which the running seeder records in status.json (`seederKey`
// given, or read from there); null if it hasn't run yet.
export function newPairingCode(dataDir, { now = Date.now(), seederKey = null } = {}) {
  const key = seederKey ?? readSeederKey(dataDir)
  if (!key) return null
  const token = newPairingToken(dataDir, now)
  return encodePairingCode(Buffer.from(key, 'hex'), Buffer.from(token, 'hex'))
}

function readSeederKey(dataDir) {
  try {
    const status = JSON.parse(fs.readFileSync(path.join(dataDir, STATUS_FILE), 'utf8'))
    return /^[0-9a-f]{64}$/.test(status.seederKey ?? '') ? status.seederKey : null
  } catch {
    return null
  }
}
