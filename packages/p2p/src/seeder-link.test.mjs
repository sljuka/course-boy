import { afterAll, describe, expect, it } from 'vitest'
import crypto from 'hypercore-crypto'
import SecretStream from '@hyperswarm/secret-stream'
import { createSeederLink, seederTopic } from './seeder-link.cjs'

// SLJ-188: the channel between a teacher's app and their seeder. Two
// encrypted streams piped together stand in for a Hyperswarm connection; each
// side learns the other's proven key from the handshake.
const streams = []
afterAll(() => {
  for (const stream of streams) stream.destroy()
})

function connect(app, seeder) {
  const appKeys = crypto.keyPair()
  const seederKeys = seeder.keyPair
  const left = new SecretStream(true, null, { keyPair: appKeys })
  const right = new SecretStream(false, null, { keyPair: seederKeys })
  left.rawStream.pipe(right.rawStream).pipe(left.rawStream)
  streams.push(left, right)
  left.once('open', () => app.link.attach(left, left.remotePublicKey))
  right.once('open', () => seeder.link.attach(right, right.remotePublicKey))
  return { appKey: appKeys.publicKey.toString('hex'), left, right }
}

async function until(check, timeout = 3000) {
  const end = Date.now() + timeout
  while (!check()) {
    if (Date.now() > end) throw new Error('Timed out')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

function seederSide() {
  const frames = []
  const keyPair = crypto.keyPair()
  const link = createSeederLink({ onFrame: (peer, frame) => frames.push({ frame, peer }), role: 'seeder' })
  return { frames, hex: keyPair.publicKey.toString('hex'), keyPair, link }
}

function appSide() {
  const frames = []
  const online = []
  const link = createSeederLink({
    onFrame: (seeder, frame) => frames.push({ frame, seeder }),
    onOnline: (seeder, isOnline) => online.push({ isOnline, seeder }),
    role: 'app',
  })
  return { frames, link, online }
}

describe('seeder link', () => {
  it('carries frames both ways between an app and the seeder it asked for', async () => {
    const seeder = seederSide()
    const app = appSide()
    app.link.connect(seeder.hex)
    const { appKey } = connect(app, seeder)

    await until(() => app.link.isOpen(seeder.hex))
    expect(app.online).toEqual([{ isOnline: true, seeder: seeder.hex }])

    app.link.send(seeder.hex, { type: 'keep', v: 1 })
    await until(() => seeder.frames.length === 1)
    expect(seeder.frames[0]).toEqual({ frame: { type: 'keep', v: 1 }, peer: appKey })

    seeder.link.send(appKey, { status: 'ok', type: 'result', v: 1, seq: 1 })
    await until(() => app.frames.length === 1)
    expect(app.frames[0].seeder).toBe(seeder.hex)
  })

  it('opens no channel with a connection that is not a wanted seeder', async () => {
    const seeder = seederSide()
    const app = appSide()
    const { left } = connect(app, seeder) // never asked for
    await new Promise((resolve) => left.once('open', resolve))
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(app.link.isOpen(seeder.hex)).toBe(false)
    expect(app.link.send(seeder.hex, { v: 1 })).toBe(false)
  })

  it('opens the channel when the app asks for a seeder it is already connected to', async () => {
    const seeder = seederSide()
    const app = appSide()
    const { left } = connect(app, seeder)
    await new Promise((resolve) => left.once('open', resolve))
    app.link.connect(seeder.hex)
    await until(() => app.link.isOpen(seeder.hex))
  })

  it('tells the app when the seeder goes offline', async () => {
    const seeder = seederSide()
    const app = appSide()
    app.link.connect(seeder.hex)
    const { right } = connect(app, seeder)
    await until(() => app.link.isOpen(seeder.hex))
    right.destroy()
    await until(() => app.online.some((entry) => !entry.isOnline))
    expect(app.link.isOpen(seeder.hex)).toBe(false)
  })

  it('finds a seeder on a topic that does not reveal its key', () => {
    const key = crypto.randomBytes(32)
    expect(seederTopic(key)).toEqual(seederTopic(key.toString('hex')))
    expect(seederTopic(key).equals(key)).toBe(false)
  })
})
