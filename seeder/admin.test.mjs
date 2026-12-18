import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'hypercore-crypto'
import IdEncoding from 'hypercore-id-encoding'
import messages from '../packages/p2p/src/seeder-messages.cjs'
import { createAccount, listAccounts, makeAdmin } from './accounts.mjs'
import { adminAdd, adminRemove, adminUnpair, newPairingCode } from './admin.mjs'
import { addCode, readKeptList } from './kept-list.mjs'
import { isRemoved, readPairing } from './pairing.mjs'

// SLJ-188: what the seeder's admin does, from its page or command line.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'matko-seeder-admin-'))
afterAll(() => fs.rmSync(root, { force: true, recursive: true }))
let folders = 0
function setup() {
  const dataDir = path.join(root, `seeder-${folders++}`)
  fs.mkdirSync(dataDir)
  return dataDir
}
const code = () => IdEncoding.normalize(crypto.randomBytes(32))
const ana = 'a'.repeat(64)

describe('the seeder admin', () => {
  it('removes a code a teacher asked for and marks it removed for them', () => {
    const dataDir = setup()
    const course = code()
    addCode(dataDir, course, new Date(), ana)
    expect(adminRemove(dataDir, course)).toEqual({ forTeachers: [ana], removed: true })
    expect(readKeptList(dataDir)).toEqual([])
    expect(readPairing(dataDir).removed[0]).toMatchObject({ askedBy: [ana], code: course })
  })

  it('just removes a code only added here, without marking it', () => {
    const dataDir = setup()
    const course = code()
    addCode(dataDir, course)
    expect(adminRemove(dataDir, course)).toEqual({ forTeachers: [], removed: true })
    expect(isRemoved(readPairing(dataDir), course)).toBe(false)
  })

  it('allows a removed code again by adding it by hand', () => {
    const dataDir = setup()
    const course = code()
    addCode(dataDir, course, new Date(), ana)
    adminRemove(dataDir, course)
    expect(adminAdd(dataDir, course)).toEqual({ added: true, allowed: true })
    expect(isRemoved(readPairing(dataDir), course)).toBe(false)
  })

  it('unpairs a teacher, dropping what only they asked for', () => {
    const dataDir = setup()
    const hers = code()
    const shared = code()
    addCode(dataDir, hers, new Date(), ana)
    addCode(dataDir, shared, new Date(), ana)
    addCode(dataDir, shared)
    expect(adminUnpair(dataDir, ana)).toEqual({ dropped: [hers], unpaired: false })
    expect(readKeptList(dataDir).map((entry) => entry.askedBy)).toEqual([['here']])
  })

  it('makes a pairing code only once the seeder has recorded its key', () => {
    const dataDir = setup()
    expect(newPairingCode(dataDir)).toBeNull()
    const seederKey = crypto.randomBytes(32).toString('hex')
    fs.writeFileSync(path.join(dataDir, 'status.json'), JSON.stringify({ seederKey }))
    const pairing = messages.decodePairingCode(newPairingCode(dataDir))
    expect(pairing.seederKey).toBe(seederKey)
    expect(readPairing(dataDir).tokens).toHaveLength(1)
  })

  it('moves the admin role to another account, so there is always exactly one', () => {
    const dataDir = setup()
    createAccount(dataDir, { name: 'ana', password: 'a long password' })
    createAccount(dataDir, { name: 'marko', password: 'another password' })
    expect(makeAdmin(dataDir, 'marko')).toEqual({ name: 'marko', previous: ['ana'] })
    expect(listAccounts(dataDir).map(({ admin, name }) => ({ admin, name }))).toEqual([
      { admin: false, name: 'ana' },
      { admin: true, name: 'marko' },
    ])
    expect(() => makeAdmin(dataDir, 'marko')).toThrow(/admin already/)
    expect(() => makeAdmin(dataDir, 'nobody')).toThrow(/no account/)
  })
})
