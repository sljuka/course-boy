// The seeder's list of codes to keep (SLJ-144): `<data>/kept.json`, edited by
// `add` and `remove` and read by `run`, which keeps every code on it and
// notices when it changes. Written atomically: a temp file, then a rename.
//
// Each code records who asked for it (SLJ-188), `askedBy`: "here" (added on
// this seeder, by its page or command line) and the Publisher IDs (hex) of
// paired teachers whose Publish added it. A code stays while anyone still
// asks for it. Lists from before have no `askedBy`: their codes count as
// added here.
import fs from 'node:fs'
import path from 'node:path'
import IdEncoding from 'hypercore-id-encoding'

export const KEPT_FILE = 'kept.json'

// The code in what was given: a share code (z-base-32 or hex, as the app's
// Share shows it) or an import link (`znamo://import/<code>`), normalized to
// z-base-32. Null for anything else.
//
// The app's link schemes, the current name's first: APP_LINK_SCHEMES in
// packages/course/src/app-links.ts (the seeder runs plain JavaScript, so the
// list is repeated). A rename adds its scheme and keeps the earlier ones.
const APP_LINK_SCHEMES = ['znamo']
const IMPORT_LINK = new RegExp(`^(?:${APP_LINK_SCHEMES.join('|')}):\\/\\/import\\/([^/?#]+)\\/?(?:[?#].*)?$`, 'i')

export function codeFromInput(input) {
  const text = String(input ?? '').trim()
  const link = IMPORT_LINK.exec(text)
  const candidate = (link ? decodeURIComponent(link[1]) : text).toLowerCase()
  if (!/^(?:[ybndrfg8ejkmcpqxot1uwisza345h769]{52}|[0-9a-f]{64})$/.test(candidate)) return null
  try {
    return IdEncoding.normalize(candidate)
  } catch {
    return null
  }
}

// [{ code, addedAt }], oldest first; empty if there's no list yet. A list
// that can't be read is an error, never treated as empty (that would drop
// every course).
export function readKeptList(dataDir) {
  const file = path.join(dataDir, KEPT_FILE)
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const parsed = JSON.parse(text)
  if (!Array.isArray(parsed?.codes)) throw new Error(`${file} has no "codes" list`)
  return parsed.codes
    .filter((entry) => typeof entry?.code === 'string' && codeFromInput(entry.code))
    .map((entry) => ({
      ...entry,
      askedBy: Array.isArray(entry.askedBy) && entry.askedBy.length > 0 ? entry.askedBy : [HERE],
    }))
}

// Who added a code on the seeder itself, in `askedBy`.
export const HERE = 'here'

function writeKeptList(dataDir, codes) {
  fs.mkdirSync(dataDir, { recursive: true })
  const file = path.join(dataDir, KEPT_FILE)
  const temp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temp, JSON.stringify({ codes }, null, 2) + '\n')
  fs.renameSync(temp, file)
}

// Adds a code, asked for by `by` (HERE, or a teacher's Publisher ID); false if
// `by` had already asked for it.
export function addCode(dataDir, code, now = new Date(), by = HERE) {
  const codes = readKeptList(dataDir)
  const found = codes.find((entry) => entry.code === code)
  if (found?.askedBy.includes(by)) return false
  if (found) found.askedBy = [...found.askedBy, by]
  writeKeptList(dataDir, found ? codes : [...codes, { addedAt: now.toISOString(), askedBy: [by], code }])
  return true
}

// `by` no longer asks for a code: it goes when nobody else asks for it.
// { removed } is true when the code left the list.
export function dropAsk(dataDir, code, by) {
  const codes = readKeptList(dataDir)
  const found = codes.find((entry) => entry.code === code)
  if (!found || !found.askedBy.includes(by)) return { removed: false }
  found.askedBy = found.askedBy.filter((asker) => asker !== by)
  writeKeptList(dataDir, found.askedBy.length === 0 ? codes.filter((entry) => entry !== found) : codes)
  return { removed: found.askedBy.length === 0 }
}

// `by` no longer asks for anything (a teacher unpaired): the codes only they
// asked for go. Returns those codes.
export function dropAllAsks(dataDir, by) {
  const codes = readKeptList(dataDir)
  const gone = []
  const left = codes.flatMap((entry) => {
    if (!entry.askedBy.includes(by)) return [entry]
    const askedBy = entry.askedBy.filter((asker) => asker !== by)
    if (askedBy.length > 0) return [{ ...entry, askedBy }]
    gone.push(entry.code)
    return []
  })
  if (gone.length > 0 || left.some((entry, index) => entry !== codes[index])) writeKeptList(dataDir, left)
  return gone
}

// Removes a code whoever asked for it (the admin); false if it wasn't on the list.
export function removeCode(dataDir, code) {
  const codes = readKeptList(dataDir)
  const left = codes.filter((entry) => entry.code !== code)
  if (left.length === codes.length) return false
  writeKeptList(dataDir, left)
  return true
}
