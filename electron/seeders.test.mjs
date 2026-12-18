import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'hypercore-crypto'
import IdEncoding from 'hypercore-id-encoding'
import messages from '@matko/p2p/seeder-messages.cjs'
import { addCode, readKeptList } from '../seeder/kept-list.mjs'
import { newPairingToken } from '../seeder/pairing.mjs'
import { adminRemove } from '../seeder/admin.mjs'
import { handleFrame } from '../seeder/requests.mjs'
import { createSeeders } from './seeders.ts'

// SLJ-188 (.mjs, not .ts: it drives the seeder's own JavaScript): the app's side of "My seeders", talking to the seeder's real
// request handling (seeder/requests.mjs) through a fake worker: frames go
// straight across, signed with a real key, as the worker would.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'matko-seeders-'))
afterAll(() => fs.rmSync(root, { force: true, recursive: true }))
let folders = 0

const code = () => IdEncoding.normalize(crypto.randomBytes(32))
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function setup({ dataDir: sharedDir, published = [], signDelay = false, targetOf } = {}) {
  // Another computer of the same teacher: the same seeder and identity.
  const dataDir = sharedDir?.dataDir ?? path.join(root, `seeder-${folders++}`)
  if (!sharedDir) fs.mkdirSync(dataDir)
  const seederKey = sharedDir?.seederKey ?? crypto.randomBytes(32).toString('hex')
  const teacher = sharedDir?.teacher ?? crypto.keyPair()
  let state = { leaving: [], seeders: [] }
  let locked = false
  let seederOnline = true
  // 'answer': the seeder answers; 'drop': it takes nothing and says nothing
  // (still starting); 'lose': it acts, but the answer never arrives.
  let replies = 'answer'
  let clock = Date.now()
  const timers = []
  const sent = []

  const seeders = createSeeders({
    now: () => new Date(clock),
    published: () => published,
    targetOf,
    setTimer: (run) => {
      timers.push(run)
      return { cancel() {} }
    },
    store: { read: () => state, write: (next) => (state = next) },
    worker: {
      async connect() {},
      async disconnect() {},
      async send(key, frame) {
        if (!seederOnline || key !== seederKey) return false
        sent.push(frame)
        if (replies === 'drop') return true
        // The seeder answers at once.
        const answers = handleFrame(dataDir, { frame, now: clock, seederKey })
        if (replies === 'lose') return true
        for (const reply of answers) seeders.onFrame(key, reply)
        return true
      },
      async sign({ body, date, seederKey: key, seq, type }) {
        if (locked) throw new Error('The identity is locked')
        // The real worker answers over RPC, a moment later.
        if (signDelay) await new Promise((resolve) => setTimeout(resolve, 1))
        return messages.createRequest({ body, date, keyPair: teacher, seederKey: key, seq, type })
      },
    },
  })
  const pairingCode = () =>
    messages.encodePairingCode(Buffer.from(seederKey, 'hex'), Buffer.from(newPairingToken(dataDir), 'hex'))
  return {
    dataDir,
    // Time passes and the status timers run.
    later: async (ms) => {
      clock += ms
      for (const run of timers.splice(0)) run()
      for (let i = 0; i < 10; i++) await settle()
    },
    replies: (value) => (replies = value),
    sameSeeder: { dataDir, seederKey, teacher },
    goOffline: () => (seederOnline = false),
    goOnline: async () => {
      seederOnline = true
      await seeders.onOnline(seederKey, true)
    },
    lock: (value) => (locked = value),
    pairingCode,
    publisher: teacher.publicKey.toString('hex'),
    seederKey,
    seeders,
    sent,
    state: () => state,
  }
}

describe('my seeders', () => {
  it('pairs with a seeder by its code, then has it keep everything already published', async () => {
    const course = code()
    const t = setup({ published: [{ code: course, kind: 'course' }] })
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    await settle()

    expect(t.seeders.list()).toMatchObject([{ name: 'Home server', online: true, pairing: 'paired', waiting: 0 }])
    expect(readKeptList(t.dataDir).map((entry) => [entry.code, entry.askedBy])).toEqual([[course, [t.publisher]]])
  })

  it('gives every request its own number and sends them in order, also when signing takes a while', async () => {
    const published = [code(), code(), code()].map((item) => ({ code: item, kind: 'course' }))
    const t = setup({ published, signDelay: true })
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    for (let i = 0; i < 20; i++) await settle()

    const seqs = t.sent.map((frame) => frame.seq)
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b))
    expect(new Set(seqs).size).toBe(seqs.length)
    expect(readKeptList(t.dataDir).map((entry) => entry.code).sort()).toEqual(published.map((item) => item.code).sort())
    expect(t.seeders.list()).toMatchObject([{ refused: [], waiting: 0 }])
  })

  it('refuses a code that is not a pairing code, and one already added', async () => {
    const t = setup()
    await expect(t.seeders.add('nonsense', 'x')).rejects.toMatchObject({ code: 'invalid-code' })
    const pairing = t.pairingCode()
    await t.seeders.add(pairing, 'Home server')
    await expect(t.seeders.add(pairing, 'again')).rejects.toMatchObject({ code: 'already-added' })
  })

  it('marks a pairing failed when the seeder refuses the token', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    const bad = messages.encodePairingCode(Buffer.from(t.seederKey, 'hex'), crypto.randomBytes(32))
    await t.seeders.add(bad, 'Home server')
    expect(t.seeders.list()[0].pairing).toBe('failed')
  })

  it('asks every paired seeder to keep what is published, and queues it while one is offline', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    t.goOffline()
    await t.seeders.onOnline(t.seederKey, false)
    const course = code()
    await t.seeders.keepEverywhere(course, 'course')
    expect(t.seeders.list()[0].waiting).toBe(1)
    expect(t.seeders.keptOnlineBy(course)).toEqual([expect.objectContaining({ name: 'Home server', online: false, state: 'waiting' })])

    await t.goOnline()
    expect(t.seeders.list()[0].waiting).toBe(0)
    expect(readKeptList(t.dataDir).map((entry) => entry.code)).toEqual([course])
  })

  it('signs a request made while the identity is locked once it is unlocked', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    t.lock(true)
    const course = code()
    await t.seeders.keepEverywhere(course, 'course')
    expect(t.state().seeders[0].unsigned).toHaveLength(1)
    expect(readKeptList(t.dataDir)).toEqual([])

    t.lock(false)
    await t.seeders.signWaiting()
    expect(t.state().seeders[0].unsigned).toEqual([])
    expect(readKeptList(t.dataDir).map((entry) => entry.code)).toEqual([course])
  })

  it('refuses to add a seeder while the identity is locked: the token is only good for an hour', async () => {
    const t = setup()
    t.lock(true)
    await expect(t.seeders.add(t.pairingCode(), 'Home server')).rejects.toMatchObject({ code: 'locked' })
    expect(t.seeders.list()).toEqual([])
  })

  it('shows how a seeder has each course, from its status', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    const course = code()
    await t.seeders.keepEverywhere(course, 'course')
    // A status as the running seeder sends it, with the worker's report.
    const hex = IdEncoding.decode(course).toString('hex')
    t.seeders.onFrame(t.seederKey, {
      disk: { free: 1, used: 1, yours: null },
      items: [{ code: hex, kind: 'course', since: 1, state: 'kept', version: '0.4' }],
      refused: [],
      removed: [],
      type: 'status',
      v: 1,
    })
    expect(t.seeders.keptOnlineBy(course)).toEqual([
      expect.objectContaining({ name: 'Home server', online: true, state: 'kept', version: '0.4' }),
    ])
    expect(t.seeders.list()[0].keptCount).toBe(1)
  })

  it('learns that the admin removed a course; asking again is refused, and said once', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    const course = code()
    await t.seeders.keepEverywhere(course, 'course')
    for (let i = 0; i < 5; i++) await settle()
    adminRemove(t.dataDir, course)

    await t.later(60_000)
    expect(t.seeders.keptOnlineBy(course)).toEqual([expect.objectContaining({ state: 'removed' })])
    // Every start reshares it: refused each time, listed once.
    for (let i = 0; i < 3; i++) {
      await t.seeders.keepEverywhere(course, 'course')
      for (let j = 0; j < 5; j++) await settle()
    }
    expect(t.state().seeders[0].refused).toEqual([expect.objectContaining({ code: IdEncoding.decode(course).toString('hex'), reason: 'not-allowed' })])
  })

  it('lists what a seeder won’t keep once each, named by the course it is', async () => {
    const removed = code()
    const full = code()
    const hex = (item) => IdEncoding.decode(item).toString('hex')
    const t = setup({ targetOf: (item) => (item === hex(removed) ? { courseId: 'course-a' } : null) })
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    for (let i = 0; i < 5; i++) await settle()
    // Its admin removed one (its status says so, and a keep was refused), and
    // it had no space for another.
    t.state().seeders[0].status = {
      disk: { free: 0, used: 1, yours: null },
      items: [],
      removed: [{ at: 1000, code: hex(removed) }],
    }
    t.state().seeders[0].refused = [
      { at: new Date(2000).toISOString(), code: hex(removed), reason: 'not-allowed' },
      { at: new Date(3000).toISOString(), code: hex(full), reason: 'no-space' },
    ]
    expect(t.seeders.list()[0].issues).toEqual([
      { at: new Date(2000).toISOString(), courseId: 'course-a', programId: null, reason: 'not-allowed' },
      { at: new Date(3000).toISOString(), courseId: null, programId: null, reason: 'no-space' },
    ])
  })

  it('shows a keep the admin refuses as removed by its admin, before its status says so', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    const course = code()
    await t.seeders.keepEverywhere(course, 'course')
    for (let i = 0; i < 5; i++) await settle()
    adminRemove(t.dataDir, course)
    // A status from before it was kept.
    t.state().seeders[0].status = null

    await t.seeders.keepEverywhere(course, 'course')
    expect(t.state().seeders[0].refused).toEqual([expect.objectContaining({ reason: 'not-allowed' })])
    expect(t.seeders.keptOnlineBy(course)).toEqual([expect.objectContaining({ state: 'removed' })])
  })

  it('asks a seeder to keep each code once, however often it is reshared', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    for (let i = 0; i < 5; i++) await settle()
    const course = code()
    t.goOffline()
    await t.seeders.onOnline(t.seederKey, false)
    // Every start reshares what's published; a month of starts, offline.
    for (let i = 0; i < 5; i++) await t.seeders.keepEverywhere(course, 'course')
    t.lock(true)
    for (let i = 0; i < 5; i++) await t.seeders.keepEverywhere(course, 'course')
    expect(t.state().seeders[0].queue.filter((request) => request.type === 'keep')).toHaveLength(1)
    expect(t.state().seeders[0].unsigned).toEqual([])

    t.lock(false)
    await t.goOnline()
    for (let i = 0; i < 10; i++) await settle()
    const keeps = t.sent.filter((frame) => frame.type === 'keep')
    // Its status lists it now: resharing again asks for nothing.
    await t.seeders.keepEverywhere(course, 'course')
    expect(t.sent.filter((frame) => frame.type === 'keep')).toEqual(keeps)
    expect(keeps).toHaveLength(1)
  })

  it('pairs again with a seeder that never heard it was removed', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    for (let i = 0; i < 3; i++) await t.seeders.keepEverywhere(code(), 'course')
    // Removed while it's offline, and its "unpair" is lost with this profile.
    t.goOffline()
    await t.seeders.onOnline(t.seederKey, false)
    await t.seeders.remove(t.seederKey)
    t.state().leaving = []

    await t.goOnline()
    await t.seeders.add(t.pairingCode(), 'Home server')
    for (let i = 0; i < 5; i++) await settle()
    expect(t.seeders.list()).toMatchObject([{ pairing: 'paired', refused: [] }])
  })

  it('pairs from another computer with the same identity', async () => {
    const first = setup()
    await first.seeders.onOnline(first.seederKey, true)
    await first.seeders.add(first.pairingCode(), 'Home server')
    for (let i = 0; i < 3; i++) await first.seeders.keepEverywhere(code(), 'course')

    const second = setup({ dataDir: first.sameSeeder })
    await second.seeders.onOnline(second.seederKey, true)
    await second.later(1000)
    await second.seeders.add(second.pairingCode(), 'Home server')
    expect(second.seeders.list()).toMatchObject([{ pairing: 'paired' }])
  })

  it('counts a pairing as done when the seeder took it but its answer was lost', async () => {
    const course = code()
    const t = setup({ published: [{ code: course, kind: 'course' }] })
    await t.seeders.onOnline(t.seederKey, true)
    t.replies('lose')
    await t.seeders.add(t.pairingCode(), 'Home server')
    expect(t.seeders.list()[0].pairing).toBe('pending')

    // The connection drops before the answer; on the next one it's sent again.
    t.replies('answer')
    await t.seeders.onOnline(t.seederKey, false)
    await t.goOnline()
    for (let i = 0; i < 5; i++) await settle()
    expect(t.seeders.list()).toMatchObject([{ pairing: 'paired', refused: [] }])
    expect(readKeptList(t.dataDir).map((entry) => entry.code)).toEqual([course])
  })

  it('sends again a request the seeder dropped without answering, on the same connection', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    for (let i = 0; i < 5; i++) await settle()
    t.replies('drop')
    const course = code()
    await t.seeders.keepEverywhere(course, 'course')
    expect(readKeptList(t.dataDir)).toEqual([])

    t.replies('answer')
    await t.later(1000) // not yet a status round
    expect(readKeptList(t.dataDir)).toEqual([])
    await t.later(60_000)
    expect(readKeptList(t.dataDir).map((entry) => entry.code)).toEqual([course])
    expect(t.seeders.list()[0].waiting).toBe(0)
  })

  it('removes a seeder while the identity is locked: the "unpair" waits to be signed', async () => {
    const course = code()
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    await t.seeders.keepEverywhere(course, 'course')
    t.lock(true)
    await t.seeders.remove(t.seederKey)
    expect(t.seeders.list()).toEqual([])
    expect(t.state().leaving).toMatchObject([{ queue: [], unsigned: [{ type: 'unpair' }] }])
    expect(readKeptList(t.dataDir).map((entry) => entry.code)).toEqual([course])

    t.lock(false)
    await t.seeders.signWaiting()
    expect(t.state().leaving).toEqual([])
    expect(readKeptList(t.dataDir)).toEqual([])
  })

  it('removes a seeder still pairing: it may have taken the pairing already', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    t.replies('lose')
    await t.seeders.add(t.pairingCode(), 'Home server')
    t.replies('answer')
    await t.seeders.remove(t.seederKey)
    // The pairing is still on its way, unanswered: a status round later the
    // "unpair" goes.
    await t.later(60_000)
    expect(t.state().leaving).toEqual([])
    expect(t.sent.at(-1)).toMatchObject({ type: 'unpair' })
  })

  it('removes a seeder: it drops what only this teacher asked for, also once back online', async () => {
    const t = setup()
    await t.seeders.onOnline(t.seederKey, true)
    await t.seeders.add(t.pairingCode(), 'Home server')
    const course = code()
    const shared = code()
    await t.seeders.keepEverywhere(course, 'course')
    await t.seeders.keepEverywhere(shared, 'course')
    addCode(t.dataDir, shared) // the operator keeps it too

    t.goOffline()
    await t.seeders.onOnline(t.seederKey, false)
    await t.seeders.remove(t.seederKey)
    expect(t.seeders.list()).toEqual([])
    expect(t.state().leaving).toHaveLength(1)

    await t.goOnline()
    expect(t.state().leaving).toEqual([])
    expect(readKeptList(t.dataDir).map((entry) => entry.code)).toEqual([shared])
  })
})
