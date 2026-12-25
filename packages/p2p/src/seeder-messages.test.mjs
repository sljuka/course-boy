import { describe, expect, it } from 'vitest'
import crypto from 'hypercore-crypto'
import IdEncoding from 'hypercore-id-encoding'
import {
  MAX_CLOCK_AHEAD_MS,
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
} from './seeder-messages.cjs'

// SLJ-188: what a teacher's app and their paired seeder say to each other,
// signed and checked the same way on both sides.
const teacher = crypto.keyPair()
const otherTeacher = crypto.keyPair()
const seederKey = crypto.randomBytes(32).toString('hex')
const otherSeeder = crypto.randomBytes(32).toString('hex')
const courseKey = crypto.randomBytes(32)
const code = IdEncoding.normalize(courseKey) // z-base-32, as Share shows it
const now = 1_800_000_000_000

const paired = (...keys) => {
  const hex = new Set(keys.map((key) => key.publicKey.toString('hex')))
  return (publisher) => hex.has(publisher)
}
const seen = (map = {}) => (publisher) => map[publisher] ?? 0
const options = { keyPair: teacher, seederKey, date: now }
const context = { isPaired: paired(teacher), lastSeq: seen(), now, seederKey }

describe('seeder requests', () => {
  it('signs a keep request that the paired seeder accepts', () => {
    const request = keepRequest({ ...options, seq: 1 }, code, 'course')
    expect(request.body).toEqual({ code: courseKey.toString('hex'), kind: 'course' })
    const outcome = checkRequest(request, context)
    expect(outcome.status).toBe('ok')
    expect(outcome.request.type).toBe('keep')
  })

  it('accepts drop, status and unpair', () => {
    expect(checkRequest(dropRequest({ ...options, seq: 1 }, code), context).status).toBe('ok')
    expect(checkRequest(createRequest({ ...options, seq: 2, type: 'status' }), context).status).toBe('ok')
    expect(checkRequest(createRequest({ ...options, seq: 3, type: 'unpair' }), context).status).toBe('ok')
  })

  it('takes a code as z-base-32 or hex', () => {
    expect(codeToHex(code)).toBe(courseKey.toString('hex'))
    expect(codeToHex(courseKey.toString('hex'))).toBe(courseKey.toString('hex'))
    expect(codeToHex('not a code')).toBeNull()
    expect(() => keepRequest({ ...options, seq: 1 }, 'not a code', 'course')).toThrow()
  })

  it('refuses a teacher it is not paired with', () => {
    const request = keepRequest({ ...options, keyPair: otherTeacher, seq: 1 }, code, 'course')
    expect(checkRequest(request, context)).toEqual({ reason: 'not-paired', status: 'refused' })
  })

  it('refuses a request made for another seeder', () => {
    const request = keepRequest({ ...options, seederKey: otherSeeder, seq: 1 }, code, 'course')
    expect(checkRequest(request, context).reason).toBe('wrong-seeder')
  })

  it('refuses a request whose body or number was changed after signing', () => {
    const request = keepRequest({ ...options, seq: 1 }, code, 'course')
    const otherCode = crypto.randomBytes(32).toString('hex')
    expect(checkRequest({ ...request, body: { ...request.body, code: otherCode } }, context).reason).toBe('bad-signature')
    expect(checkRequest({ ...request, seq: 7 }, context).reason).toBe('bad-signature')
    expect(checkRequest({ ...request, type: 'drop', body: { code: request.body.code } }, context).reason).toBe(
      'bad-signature',
    )
  })

  it('refuses a request signed by someone else in the teacher’s name', () => {
    const forged = keepRequest({ ...options, keyPair: otherTeacher, seq: 1 }, code, 'course')
    const asTeacher = { ...forged, publisher: teacher.publicKey.toString('hex') }
    expect(checkRequest(asTeacher, context).reason).toBe('bad-signature')
  })

  it('refuses a replayed or older request', () => {
    const request = keepRequest({ ...options, seq: 3 }, code, 'course')
    const lastSeq = seen({ [teacher.publicKey.toString('hex')]: 3 })
    expect(checkRequest(request, { ...context, lastSeq }).reason).toBe('replayed')
    const older = keepRequest({ ...options, seq: 2 }, code, 'course')
    expect(checkRequest(older, { ...context, lastSeq }).reason).toBe('replayed')
  })

  it('refuses a request dated in the future, but not one queued long ago', () => {
    const future = keepRequest({ ...options, date: now + MAX_CLOCK_AHEAD_MS + 1, seq: 1 }, code, 'course')
    expect(checkRequest(future, context).reason).toBe('from-the-future')
    // Signed when queued: a seeder offline for a week still takes it.
    const queued = keepRequest({ ...options, date: now - 7 * 24 * 60 * 60_000, seq: 1 }, code, 'course')
    expect(checkRequest(queued, context).status).toBe('ok')
  })

  it('ignores a correctly signed request of a type it does not know', () => {
    const request = createRequest({ ...options, body: { price: 5 }, seq: 1, type: 'sell' })
    const outcome = checkRequest(request, context)
    expect(outcome).toMatchObject({ reason: 'unknown-type', status: 'ignored' })
    expect(outcome.request.seq).toBe(1)
  })

  it('refuses a known type with a body that is not valid', () => {
    expect(() => createRequest({ ...options, body: { code: 'x' }, seq: 1, type: 'keep' })).toThrow()
    const signed = createRequest({ ...options, body: {}, seq: 1, type: 'status' })
    const kindless = createRequest({ ...options, body: { code: courseKey.toString('hex'), kind: 'film' }, seq: 2, type: 'sell' })
    expect(checkRequest({ ...kindless, type: 'keep' }, context).status).toBe('refused')
    expect(checkRequest(signed, context).status).toBe('ok')
  })

  it('refuses records that are not requests at all', () => {
    expect(checkRequest(null, context).reason).toBe('invalid')
    expect(checkRequest({ v: 2 }, context).reason).toBe('unknown-version')
    expect(checkRequest({ v: 1, type: 'keep' }, context).reason).toBe('invalid')
  })

  it('signs the body independently of its key order', () => {
    expect(canonicalJson({ kind: 'course', code: 'a' })).toBe(canonicalJson({ code: 'a', kind: 'course' }))
    const request = keepRequest({ ...options, seq: 1 }, code, 'course')
    const reordered = { ...request, body: { kind: request.body.kind, code: request.body.code } }
    expect(checkRequest(reordered, context).status).toBe('ok')
  })
})

describe('pairing', () => {
  const token = crypto.randomBytes(32).toString('hex')

  it('reads back a pairing code', () => {
    const code = encodePairingCode(Buffer.from(seederKey, 'hex'), Buffer.from(token, 'hex'))
    expect(code).toMatch(/^[a-z0-9]{52}-[a-z0-9]{52}$/)
    expect(decodePairingCode(`  ${code.toUpperCase()} `)).toEqual({ seederKey, token })
    expect(decodePairingCode('nope')).toBeNull()
    expect(decodePairingCode(`${code}-x`)).toBeNull()
  })

  it('takes a pair request from a teacher not paired yet', () => {
    const request = pairRequest({ ...options, keyPair: otherTeacher, seq: 1 }, token)
    const outcome = checkRequest(request, context)
    expect(outcome.status).toBe('ok')
    expect(outcome.request.body).toEqual({ token })
  })

  it('still checks a pair request’s signature and seeder', () => {
    const request = pairRequest({ ...options, keyPair: otherTeacher, seq: 1 }, token)
    expect(checkRequest({ ...request, body: { token: seederKey } }, context).reason).toBe('bad-signature')
    expect(checkRequest(pairRequest({ ...options, seederKey: otherSeeder, seq: 1 }, token), context).reason).toBe(
      'wrong-seeder',
    )
  })
})

describe('seeder replies', () => {
  it('reads a result', () => {
    expect(parseResult(createResult({ seq: 4, status: 'ok' }))).toEqual({ reason: null, seq: 4, status: 'ok' })
    expect(parseResult(createResult({ reason: 'not-allowed', seq: 5, status: 'refused' }))).toEqual({
      reason: 'not-allowed',
      seq: 5,
      status: 'refused',
    })
    expect(parseResult({ type: 'result', v: 1, seq: 0, status: 'ok' })).toBeNull()
    expect(parseResult({ type: 'status', v: 1 })).toBeNull()
  })

  it('keeps only well-formed status entries, with codes as hex', () => {
    const status = parseStatus(
      createStatus({
        disk: { free: 1000, used: 50, yours: 20 },
        items: [
          { code, kind: 'course', since: now, state: 'kept', version: '0.4' },
          { code: 'nope', kind: 'course', state: 'kept' },
          { code, kind: 'film', state: 'kept' },
          { code, kind: 'program', state: 'sleeping' },
        ],
        refused: [{ code, reason: 'not-allowed' }, { code, reason: 'because' }],
        removed: [{ at: now, code }, { code: 'nope' }],
      }),
    )
    expect(status.items).toEqual([
      { code: courseKey.toString('hex'), kind: 'course', since: now, state: 'kept', version: '0.4' },
    ])
    expect(status.refused).toEqual([{ code: courseKey.toString('hex'), reason: 'not-allowed' }])
    expect(status.removed).toEqual([{ at: now, code: courseKey.toString('hex') }])
    expect(status.disk).toEqual({ free: 1000, used: 50, yours: 20 })
  })

  it('caps a status that lists too much', () => {
    const items = Array.from({ length: 6000 }, () => ({ code, kind: 'course', state: 'kept' }))
    expect(parseStatus(createStatus({ disk: {}, items })).items).toHaveLength(5000)
  })
})
