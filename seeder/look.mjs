// What a code is, before the seeder keeps it (SLJ-194): the page shows it so
// whoever adds a code sees what they're about to keep, as the app's Import
// does (SLJ-153). It asks the worker (CMD.PEEK_COURSE), which finds the code
// among the people sharing it and reads its manifest and listing. Nothing is
// kept or downloaded beyond those small files.
//
// Only what the page needs, checked and capped: a drive's manifest is
// whatever its publisher wrote.
import protocol from '../packages/p2p/src/protocol.json' with { type: 'json' }

const CMD = protocol.commands
const MAX_TITLE = 200
const MAX_NAME = 80

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : null)

// The title in the manifest's own language, else the first one it has.
function titleOf(manifest) {
  const locales = manifest.locales && typeof manifest.locales === 'object' ? manifest.locales : {}
  const preferred = typeof manifest.defaultLocale === 'string' ? locales[manifest.defaultLocale] : null
  const candidates = [preferred, ...Object.values(locales)]
  for (const entry of candidates) {
    const title = text(entry?.title, MAX_TITLE)
    if (title) return title
  }
  return null
}

// The worker's peek result, as the page shows it.
export function describePeek(peeked) {
  const manifest = peeked?.manifest && typeof peeked.manifest === 'object' ? peeked.manifest : {}
  const isProgram = peeked?.kind === 'program'
  const contents = peeked?.contents && typeof peeked.contents === 'object' ? peeked.contents : null
  return {
    // Bytes and files a course's current version holds; null when it couldn't
    // be worked out in time, or it's over the download limits (`limit`).
    bytes: contents ? count(contents.bytes) : null,
    // How many courses a program or channel lists.
    courseCount: isProgram ? (Array.isArray(manifest.courses) ? manifest.courses.length : 0) : null,
    files: contents ? count(contents.files) : null,
    kind: isProgram ? (manifest.kind === 'channel' ? 'channel' : 'program') : 'course',
    limit: contents && typeof contents.limit === 'string' ? contents.limit.slice(0, 32) : null,
    peers: count(peeked?.peers) ?? 0,
    publisherId: text(peeked?.publisherId, 128) || null,
    publisherName: text(peeked?.publisherName, MAX_NAME) || null,
    status: 'found',
    title: titleOf(manifest),
    version: !isProgram ? text(manifest.version, 32) || null : null,
  }
}

// Asks the running worker what `code` is: { status: 'found', … } (above),
// { status: 'nobody-online' } when nobody sharing it answered in time, or
// { status: 'not-znamo' } for a drive that isn't a course, program or
// channel. Other failures (the worker stopped) throw.
export async function lookUp(worker, code) {
  try {
    return describePeek(await worker.request(CMD.PEEK_COURSE, { driveKey: code, withContents: true }))
  } catch (error) {
    if (error.code === 'NOT_FOUND') return { status: 'nobody-online' }
    if (error.code === 'NOT_ZNAMO' || error.fromWorker) return { status: 'not-znamo' }
    throw error
  }
}
