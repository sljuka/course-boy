import { afterAll, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import createTestnet from 'hyperdht/testnet.js'
import protocol from './protocol.json' with { type: 'json' }
import { startWorker } from './worker-client.mjs'

// SLJ-188: two real workers on a local DHT, one serving as a seeder and one
// as a teacher's app, find each other by the seeder's key and pass frames on
// the matko-seeder/1 channel (seeder-link.cjs), through the worker's commands
// and events.
const here = path.dirname(fileURLToPath(import.meta.url))
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'matko-seeder-worker-'))
afterAll(() => fs.rmSync(root, { force: true, recursive: true }))

const CMD = protocol.commands
const EVENT = protocol.events

async function until(check, timeout = 20_000) {
  const end = Date.now() + timeout
  while (!check()) {
    if (Date.now() > end) throw new Error('Timed out')
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

function worker(name, bootstrap) {
  const events = []
  const handle = startWorker({
    args: [path.join(root, name), bootstrap],
    onEvent: (command, data) => events.push({ command, data: data ? JSON.parse(data) : null }),
    workerPath: path.join(here, 'main.cjs'),
  })
  return { events, handle, of: (event) => events.filter((entry) => entry.command === event).map((entry) => entry.data) }
}

describe('seeder link between workers', () => {
  it('connects an app to its seeder by key and carries frames both ways', async () => {
    const testnet = await createTestnet(3)
    const bootstrap = testnet.bootstrap.map(({ host, port }) => `${host}:${port}`).join(',')
    const seeder = worker('seeder', bootstrap)
    const app = worker('app', bootstrap)
    try {
      const { seederKey } = await seeder.handle.request(CMD.SEEDER_SERVE, {})
      expect(seederKey).toMatch(/^[0-9a-f]{64}$/)

      await app.handle.request(CMD.SEEDER_CONNECT, { seederKey })
      await until(() => app.of(EVENT.SEEDER_ONLINE).some((entry) => entry.seeder === seederKey && entry.online))

      const sent = await app.handle.request(CMD.SEEDER_SEND, { frame: { type: 'hello', v: 1 }, peer: seederKey })
      expect(sent).toEqual({ sent: true })
      await until(() => seeder.of(EVENT.SEEDER_FRAME).length > 0)
      const [{ frame, peer: appKey }] = seeder.of(EVENT.SEEDER_FRAME)
      expect(frame).toEqual({ type: 'hello', v: 1 })

      await seeder.handle.request(CMD.SEEDER_SEND, { frame: { type: 'result', v: 1, seq: 1, status: 'ok' }, peer: appKey })
      await until(() => app.of(EVENT.SEEDER_FRAME).length > 0)
      expect(app.of(EVENT.SEEDER_FRAME)[0]).toEqual({ frame: { seq: 1, status: 'ok', type: 'result', v: 1 }, peer: seederKey })

      // Signing needs the publishing identity, which this app never unlocked.
      const locked = await app.handle
        .request(CMD.SEEDER_SIGN, { body: {}, date: Date.now(), seederKey, seq: 1, type: 'status' })
        .catch((error) => error)
      expect(locked).toBeInstanceOf(Error)

      // Disconnecting closes the channel.
      await app.handle.request(CMD.SEEDER_DISCONNECT, { seederKey })
      await until(() => app.of(EVENT.SEEDER_ONLINE).some((entry) => entry.seeder === seederKey && !entry.online))
      expect(await app.handle.request(CMD.SEEDER_SEND, { frame: { v: 1 }, peer: seederKey })).toEqual({ sent: false })
    } finally {
      await Promise.all([seeder.handle.stop(), app.handle.stop()])
      await testnet.destroy()
    }
  }, 60_000)
})
