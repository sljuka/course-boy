import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'hypercore-crypto'
import IdEncoding from 'hypercore-id-encoding'
import messages from '../packages/p2p/src/seeder-messages.cjs'
import { HERE, addCode, readKeptList, removeCode } from './kept-list.mjs'
import { allowCode, markRemoved, newPairingToken, readPairing } from './pairing.mjs'
import { handleFrame } from './requests.mjs'

// SLJ-188: what the seeder does with each request from a teacher's app.
const { createRequest, dropRequest, keepRequest, pairRequest, parseResult, parseStatus } = messages
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'matko-seeder-requests-'))
afterAll(() => fs.rmSync(root, { force: true, recursive: true }))

let folders = 0
const seederKey = crypto.randomBytes(32).toString('hex')
const now = 1_800_000_000_000

function setup() {
  const dataDir = path.join(root, `seeder-${folders++}`)
  fs.mkdirSync(dataDir)
  return dataDir
}

// A teacher's app: signs requests in order, as the queue would.
function teacher() {
  const keyPair = crypto.keyPair()
  let seq = 0
  const options = () => ({ date: now, keyPair, seederKey, seq: ++seq })
  return {
    drop: (code) => dropRequest(options(), code),
    hex: keyPair.publicKey.toString('hex'),
    keep: (code, kind = 'course') => keepRequest(options(), code, kind),
    pair: (token) => pairRequest(options(), token),
    request: (type, body = {}) => createRequest({ ...options(), body, type }),
  }
}

const code = () => IdEncoding.normalize(crypto.randomBytes(32))
const send = (dataDir, frame, state) => handleFrame(dataDir, { frame, now, seederKey, state })
const result = (frames) => parseResult(frames[0])
const askers = (dataDir, wanted) => readKeptList(dataDir).find((entry) => entry.code === wanted)?.askedBy

async function paired(dataDir) {
  const ana = teacher()
  expect(result(send(dataDir, ana.pair(newPairingToken(dataDir, now)))).status).toBe('ok')
  return ana
}

describe('seeder requests', () => {
  it('pairs a teacher with a valid token, once', async () => {
    const dataDir = setup()
    const token = newPairingToken(dataDir, now)
    const ana = teacher()
    expect(result(send(dataDir, ana.pair(token))).status).toBe('ok')
    expect(readPairing(dataDir).teachers.map((entry) => entry.publisher)).toEqual([ana.hex])
    // The token is used up.
    expect(result(send(dataDir, teacher().pair(token)))).toMatchObject({ reason: 'bad-token', status: 'refused' })
  })

  it('refuses an expired or unknown token, and keeps tokens only as hashes', () => {
    const dataDir = setup()
    const token = newPairingToken(dataDir, now - 2 * 60 * 60_000)
    expect(result(send(dataDir, teacher().pair(token))).reason).toBe('bad-token')
    expect(result(send(dataDir, teacher().pair(crypto.randomBytes(32).toString('hex')))).reason).toBe('bad-token')
    expect(fs.readFileSync(path.join(dataDir, 'pairing.json'), 'utf8')).not.toContain(token)
  })

  it('refuses requests from a teacher who isn’t paired', () => {
    const dataDir = setup()
    expect(result(send(dataDir, teacher().keep(code())))).toMatchObject({ reason: 'not-paired', status: 'refused' })
    expect(readKeptList(dataDir)).toEqual([])
  })

  it('keeps what a paired teacher publishes, and drops it when they ask', async () => {
    const dataDir = setup()
    const ana = await paired(dataDir)
    const course = code()
    expect(result(send(dataDir, ana.keep(course))).status).toBe('ok')
    expect(askers(dataDir, course)).toEqual([ana.hex])
    expect(result(send(dataDir, ana.drop(course))).status).toBe('ok')
    expect(readKeptList(dataDir)).toEqual([])
  })

  it('keeps a code until everyone who asked for it has dropped it', async () => {
    const dataDir = setup()
    const ana = await paired(dataDir)
    const marko = await paired(dataDir)
    const shared = code()
    addCode(dataDir, shared) // added here too
    send(dataDir, ana.keep(shared))
    send(dataDir, marko.keep(shared))
    expect(askers(dataDir, shared)).toEqual([HERE, ana.hex, marko.hex])
    send(dataDir, ana.drop(shared))
    send(dataDir, marko.drop(shared))
    expect(askers(dataDir, shared)).toEqual([HERE])
  })

  it('never lets a teacher drop what someone else asked for', async () => {
    const dataDir = setup()
    const ana = await paired(dataDir)
    const marko = await paired(dataDir)
    const hers = code()
    send(dataDir, ana.keep(hers))
    send(dataDir, marko.drop(hers))
    expect(askers(dataDir, hers)).toEqual([ana.hex])
  })

  it('refuses a code the admin removed, until the admin allows it again', async () => {
    const dataDir = setup()
    const ana = await paired(dataDir)
    const course = code()
    send(dataDir, ana.keep(course))
    removeCode(dataDir, course)
    markRemoved(dataDir, course, [ana.hex], now)
    expect(result(send(dataDir, ana.keep(course)))).toMatchObject({ reason: 'not-allowed', status: 'refused' })
    expect(readKeptList(dataDir)).toEqual([])
    allowCode(dataDir, course)
    expect(result(send(dataDir, ana.keep(course))).status).toBe('ok')
  })

  it('sends a teacher their status: their items, what was removed, the disk', async () => {
    const dataDir = setup()
    const ana = await paired(dataDir)
    const marko = await paired(dataDir)
    const kept = code()
    const fetching = code()
    const removed = code()
    send(dataDir, ana.keep(kept))
    send(dataDir, ana.keep(fetching))
    send(dataDir, marko.keep(code()))
    markRemoved(dataDir, removed, [ana.hex], now)
    const state = () => ({
      kept: [{ driveKey: kept, kept: { keptAt: new Date(now).toISOString() }, kind: 'course', state: 'kept', version: '0.4' }],
      space: { disk: { free: 1000 }, storeBytes: 400 },
    })
    const frames = send(dataDir, ana.request('status'), state)
    expect(result(frames).status).toBe('ok')
    const status = parseStatus(frames[1])
    const hex = (z32) => IdEncoding.decode(z32).toString('hex')
    expect(status.items).toEqual([
      { code: hex(kept), kind: 'course', since: now, state: 'kept', version: '0.4' },
      { code: hex(fetching), kind: 'course', since: null, state: 'fetching', version: null },
    ])
    expect(status.removed).toEqual([{ at: now, code: hex(removed) }])
    expect(status.disk).toEqual({ free: 1000, used: 400, yours: null })
  })

  it('unpairs a teacher: only their own codes go, then they’re refused', async () => {
    const dataDir = setup()
    const ana = await paired(dataDir)
    const marko = await paired(dataDir)
    const hers = code()
    const shared = code()
    send(dataDir, ana.keep(hers))
    send(dataDir, ana.keep(shared))
    send(dataDir, marko.keep(shared))
    expect(result(send(dataDir, ana.request('unpair'))).status).toBe('ok')
    expect(readKeptList(dataDir).map((entry) => entry.code)).toEqual([shared])
    expect(result(send(dataDir, ana.keep(code()))).reason).toBe('not-paired')
  })

  it('refuses a replayed request, and ignores a type it doesn’t know', async () => {
    const dataDir = setup()
    const ana = await paired(dataDir)
    const request = ana.keep(code())
    send(dataDir, request)
    expect(result(send(dataDir, request)).reason).toBe('replayed')
    expect(result(send(dataDir, ana.request('sell', { price: 5 })))).toMatchObject({ reason: 'unknown-type', status: 'ignored' })
  })
})
