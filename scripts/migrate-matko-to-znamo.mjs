#!/usr/bin/env node
// One-time move of data made by the app while it was called Matko (SLJ-265).
// The app only knows the new names, so this script, run once with the app
// closed, brings existing data over:
//
// 1. The data folder: `matko` (development) and `Matko` (installed app), and
//    `matko-<anything>` beside them, become `znamo`, `Znamo`, `znamo-<…>`.
//    A folder whose new name already exists is left alone, with a warning.
// 2. In every profile, the identity file `publisher-identity.matko-identity`
//    becomes `publisher-identity.znamo-identity`, its `format` field too. The
//    password and the secret inside don't change.
// 3. In every profile's courses and programs, lesson block markers
//    `[matko-block]` become `[znamo-block]`, in drafts and in saved versions,
//    and each version's `fileHashes` is brought up to date, so no course looks
//    changed since its last version.
// 4. The seeder's data folder `~/.matko-seed` becomes `~/.znamo-seed`.
//
// What it leaves: the peer-to-peer stores (`p2p/`), whose published versions
// keep the old markers until the course is published again, and the sharing
// network's own names, which never change.
//
//   node scripts/migrate-matko-to-znamo.mjs            shows what it would do
//   node scripts/migrate-matko-to-znamo.mjs --apply    does it
//   … --data-root <folder>                             another place for the
//                                                      data folders (tests)
//   … --seed-root <folder>                             another place for
//                                                      .matko-seed (tests)
//
// Safe to run again: whatever was already moved is skipped.

import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OLD_IDENTITY = 'publisher-identity.matko-identity'
const NEW_IDENTITY = 'publisher-identity.znamo-identity'
const OLD_MARKER = '[matko-block]'
const NEW_MARKER = '[znamo-block]'

// Where Electron keeps each app's data folder (`app.getPath('appData')`).
export function defaultDataRoot(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support')
  if (platform === 'win32') return env.APPDATA || path.join(home, 'AppData', 'Roaming')
  return env.XDG_CONFIG_HOME || path.join(home, '.config')
}

// `matko` → `znamo`, `Matko` → `Znamo`, `matko-instance-2` → `znamo-instance-2`.
export function newFolderName(name) {
  const match = /^(matko)(-.*)?$/i.exec(name)
  if (!match) return null
  const brand = match[1] === 'Matko' ? 'Znamo' : match[1] === 'MATKO' ? 'ZNAMO' : 'znamo'
  return brand + (match[2] ?? '')
}

function listDirectories(folder) {
  try {
    return fs.readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  } catch {
    return []
  }
}

function filesUnder(folder) {
  const found = []
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name)
    if (entry.isDirectory()) found.push(...filesUnder(full))
    else if (entry.isFile()) found.push(full)
  }
  return found
}

// Writes next to the file, then replaces it: never half a file (CLAUDE.md).
// Replacing also gives the file its own copy where versions shared it as a
// hard link, and every such copy is visited on its own.
function replaceFile(file, text) {
  const temporary = `${file}.migrate-${process.pid}`
  fs.writeFileSync(temporary, text)
  fs.renameSync(temporary, file)
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

// Plans (and with `apply`, carries out) the move. Returns what it did, as
// lines for the person running it.
export function migrate({ apply = false, dataRoot = defaultDataRoot(), seedRoot = os.homedir() } = {}) {
  const log = []
  const say = (line) => log.push(line)
  const dataFolders = []

  for (const entry of listDirectories(dataRoot)) {
    const target = newFolderName(entry.name)
    if (!target) continue
    const from = path.join(dataRoot, entry.name)
    const to = path.join(dataRoot, target)
    if (fs.existsSync(to)) {
      say(`! ${from}: ${target} already exists there, so this folder is left as it is`)
      continue
    }
    say(`move ${from} → ${to}`)
    if (apply) fs.renameSync(from, to)
    dataFolders.push(apply ? to : from)
  }
  // Folders moved by an earlier run, in case it stopped halfway.
  for (const entry of listDirectories(dataRoot)) {
    if (/^znamo(-.*)?$/i.test(entry.name)) {
      const folder = path.join(dataRoot, entry.name)
      if (!dataFolders.includes(folder)) dataFolders.push(folder)
    }
  }

  for (const dataFolder of dataFolders) {
    for (const profile of listDirectories(path.join(dataFolder, 'profiles'))) {
      migrateProfile(path.join(dataFolder, 'profiles', profile.name), { apply, say })
    }
  }

  const oldSeed = path.join(seedRoot, '.matko-seed')
  const newSeed = path.join(seedRoot, '.znamo-seed')
  if (fs.existsSync(oldSeed)) {
    if (fs.existsSync(newSeed)) say(`! ${oldSeed}: .znamo-seed already exists, so it is left as it is`)
    else {
      say(`move ${oldSeed} → ${newSeed}`)
      if (apply) fs.renameSync(oldSeed, newSeed)
    }
  }

  if (log.length === 0) say('Nothing to move: no data from Matko was found.')
  return log
}

function migrateProfile(profile, { apply, say }) {
  const oldIdentity = path.join(profile, OLD_IDENTITY)
  const newIdentity = path.join(profile, NEW_IDENTITY)
  if (fs.existsSync(oldIdentity)) {
    if (fs.existsSync(newIdentity)) {
      say(`! ${oldIdentity}: ${NEW_IDENTITY} already exists, so it is left as it is`)
    } else {
      say(`identity ${oldIdentity} → ${NEW_IDENTITY}`)
      if (apply) {
        const file = JSON.parse(fs.readFileSync(oldIdentity, 'utf8'))
        if (file.format === 'matko-identity') file.format = 'znamo-identity'
        // Written under the new name first, the old one removed after: there
        // is always one whole identity file.
        replaceFile(newIdentity, `${JSON.stringify(file, null, 2)}`)
        fs.rmSync(oldIdentity)
      }
    }
  }

  for (const area of ['courses', 'programs']) {
    const root = path.join(profile, area)
    if (!fs.existsSync(root)) continue
    const changed = new Set()
    const files = filesUnder(root)
    for (const file of files) {
      if (!/\.(md|json)$/.test(file)) continue
      const text = fs.readFileSync(file, 'utf8')
      if (!text.includes(OLD_MARKER)) continue
      changed.add(file)
      if (apply) replaceFile(file, text.split(OLD_MARKER).join(NEW_MARKER))
    }
    if (changed.size > 0) say(`markers in ${changed.size} file(s) under ${root}`)

    // Each saved version lists its files' hashes; the ones just rewritten
    // get their new hash.
    for (const meta of files.filter((file) => path.basename(file) === 'version-meta.json')) {
      const versionFolder = path.dirname(meta)
      const parsed = JSON.parse(fs.readFileSync(meta, 'utf8'))
      if (!parsed.fileHashes || typeof parsed.fileHashes !== 'object') continue
      const stale = Object.keys(parsed.fileHashes).filter((relative) => changed.has(path.join(versionFolder, relative)))
      if (stale.length === 0) continue
      say(`hashes of ${stale.length} file(s) in ${meta}`)
      if (apply) {
        for (const relative of stale) parsed.fileHashes[relative] = sha256(path.join(versionFolder, relative))
        replaceFile(meta, `${JSON.stringify(parsed, null, 2)}\n`)
      }
    }
  }
}

function parseArgs(argv) {
  const options = { apply: argv.includes('--apply') }
  const valueOf = (flag) => {
    const index = argv.indexOf(flag)
    return index >= 0 ? argv[index + 1] : undefined
  }
  if (valueOf('--data-root')) options.dataRoot = path.resolve(valueOf('--data-root'))
  if (valueOf('--seed-root')) options.seedRoot = path.resolve(valueOf('--seed-root'))
  return options
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = parseArgs(process.argv.slice(2))
  if (!options.apply) console.log('Dry run: nothing changes. Close the app, then run again with --apply.\n')
  for (const line of migrate(options)) console.log(line)
}
