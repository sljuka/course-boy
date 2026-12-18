// "My seeders" (SLJ-188): the teacher's own seeders, paired with this profile,
// which keep online everything the teacher publishes, also while this computer
// is off.
//
// - **Adding one** takes its pairing code (the seeder's key and a one-time
//   token, packages/p2p/src/seeder-messages.cjs). The app finds the seeder by
//   its key and sends a signed "pair" request; once paired, it asks the seeder
//   to keep everything already published.
// - **Publishing** (a course, program or channel) asks every paired seeder to
//   keep it.
// - **Requests are signed when they're queued** (the publishing identity, in
//   the worker), and wait in the profile until their seeder is online. One
//   made while the identity is locked waits unsigned, and is signed once it's
//   unlocked (`signWaiting`).
// - **Status** comes back from each seeder while it's online: what it keeps
//   of the teacher's and how it's doing, and what its admin removed. That's
//   what My seeders and a course's "Kept online by" show.
// - **Removing one** sends "unpair": the seeder drops what only this teacher
//   asked for and forgets them. If it's offline, or the identity is locked,
//   the request waits (in `leaving`, unsigned until it's unlocked) and the
//   seeder is gone from the list at once.
// - **One request at a time** is on its way to a seeder: the next goes when
//   it's answered. One with no answer for a status round (STATUS_EVERY_MS) is
//   sent again: the seeder may have dropped it (still starting, or a file it
//   couldn't read), or its answer was lost. Since nothing after it went, a
//   "replayed" refusal then means the seeder took it the first time. (Sending
//   several at once, a later one taken would make a dropped earlier one look
//   replayed, and it would be lost.)
// - **Request numbers** only go up per teacher and seeder, and the seeder
//   refuses one not above the last it took. A pairing starts them at the time
//   in milliseconds, so pairing again (after a removal it never heard of, or
//   from another computer with the same identity) starts above anything it
//   has seen.
//
// The worker carries the frames (packages/p2p/src/seeder-link.cjs) and signs;
// this file decides what to send, and keeps the state in the profile's
// seeders.json (main.ts). Codes travel as hex; the app stores and shows them
// as z-base-32 (codeToHex reads either).
import {
  codeToHex,
  decodePairingCode,
  parseResult,
  parseStatus,
  type SeederKind,
  type SeederResult,
  type SeederStatus,
} from '@matko/p2p/seeder-replies.cjs'

import type { KeptOnlineBy, SeederInfo, SeederIssue } from '../src/lib/seeders'

export type { KeptOnlineBy, SeederInfo, SeederIssue, SeederKind, SeederStatus }

// A signed request, as the worker made it (seeder-messages.cjs createRequest).
export type SignedRequest = { body: Record<string, unknown>; seq: number; type: string; [key: string]: unknown }
// One not signed yet: made while the identity was locked.
type UnsignedRequest = { body: Record<string, unknown>; type: string }

export type StoredSeeder = {
  addedAt: string
  // Hex: the seeder's key, which the transport proves.
  key: string
  name: string
  // 'pending' until the seeder accepts the pairing token; 'failed' if it
  // refused it (wrong, used or too old).
  pairing: 'pending' | 'paired' | 'failed'
  // Signed, oldest first, waiting for the seeder to answer.
  queue: SignedRequest[]
  // The last request number used with this seeder.
  seq: number
  status: SeederStatus | null
  statusAt: string | null
  // Requests the seeder refused, newest last (at most MAX_REFUSED).
  refused: Array<{ at: string; code: string | null; reason: string }>
  unsigned: UnsignedRequest[]
}

export type SeedersState = {
  // Seeders the teacher removed while they were offline (or the identity was
  // locked): their "unpair" waits here. `seq` and `unsigned` are optional:
  // entries written before they existed have neither.
  leaving: LeavingSeeder[]
  seeders: StoredSeeder[]
}

export type LeavingSeeder = {
  key: string
  queue: SignedRequest[]
  // The last request number used with this seeder.
  seq?: number
  unsigned?: UnsignedRequest[]
}

export type SeedersDeps = {
  store: { read(): SeedersState; write(state: SeedersState): void }
  worker: {
    connect(seederKey: string): Promise<void>
    disconnect(seederKey: string): Promise<void>
    send(seederKey: string, frame: unknown): Promise<boolean>
    // Throws while the identity is locked.
    sign(input: { body: Record<string, unknown>; date: number; seederKey: string; seq: number; type: string }): Promise<SignedRequest>
  }
  // Everything this teacher has published, to keep on a newly paired seeder.
  published(): Array<{ code: string; kind: SeederKind }>
  // Which of the teacher's courses or programs a code (hex) is, for My
  // seeders to name it; null if it's none of theirs (any more).
  targetOf?(code: string): { courseId: string } | { programId: string } | null
  onChange?(): void
  // How often an online seeder is asked for its status (STATUS_EVERY_MS).
  statusEveryMs?: number
  now?: () => Date
  setTimer?: (run: () => void, ms: number) => { cancel(): void }
}

const MAX_REFUSED = 50
// The seeder's reason for a code its admin removed.
const REMOVED = 'not-allowed'
// How often an online seeder is asked for its status.
export const STATUS_EVERY_MS = 60_000

const defaultSetTimer = (run: () => void, ms: number) => {
  const timer = setTimeout(run, ms)
  return { cancel: () => clearTimeout(timer) }
}

// Its message starts with the code in capitals ("LOCKED: …"): Electron's IPC
// passes on only an error's message (src/lib/seeders.ts reads it back).
export class SeederError extends Error {
  constructor(
    readonly code: 'invalid-code' | 'already-added' | 'locked',
    message: string,
  ) {
    super(`${code.toUpperCase().replace('-', '_')}: ${message}`)
  }
}

export function createSeeders(deps: SeedersDeps) {
  const now = deps.now ?? (() => new Date())
  const setTimer = deps.setTimer ?? defaultSetTimer
  const statusEveryMs = deps.statusEveryMs ?? STATUS_EVERY_MS
  const online = new Set<string>()
  const statusTimers = new Map<string, { cancel(): void }>()
  // One lane per seeder: signing, queuing and sending run one at a time, so
  // every request gets its own number and leaves in that order. The seeder
  // refuses a number not above the last it accepted, so a request that
  // overtook another would make that one look replayed.
  const lanes = new Map<string, Promise<unknown>>()
  // The request on its way to each seeder, and when it went (ms), on the
  // current connection: forgotten when it's answered, when the connection
  // opens or closes, and after a status round without an answer, so it's
  // sent again.
  const inFlight = new Map<string, { at: number; seq: number }>()
  let stopped = false

  const read = () => deps.store.read()
  function update(change: (state: SeedersState) => void) {
    const state = structuredClone(read())
    change(state)
    deps.store.write(state)
    deps.onChange?.()
  }
  const find = (state: SeedersState, key: string) => state.seeders.find((seeder) => seeder.key === key)
  const findLeaving = (state: SeedersState, key: string) => state.leaving.find((entry) => entry.key === key)
  // What's signed and waiting for one seeder, in the list or leaving it.
  const queueOf = (state: SeedersState, key: string) => find(state, key)?.queue ?? findLeaving(state, key)?.queue ?? []

  function inLane<T>(key: string, task: () => Promise<T>): Promise<T> {
    const run = (lanes.get(key) ?? Promise.resolve()).then(task, task)
    lanes.set(
      key,
      run.catch(() => undefined),
    )
    return run
  }

  // Signs a request for `key` with its next number. Throws SeederError
  // 'locked' while the identity is locked. Only inside the seeder's lane.
  async function sign(key: string, request: UnsignedRequest): Promise<SignedRequest> {
    const state = read()
    const leaving = findLeaving(state, key)
    const seq = (find(state, key)?.seq ?? leaving?.seq ?? leaving?.queue.at(-1)?.seq ?? 0) + 1
    let signed: SignedRequest
    try {
      signed = await deps.worker.sign({ ...request, date: now().getTime(), seederKey: key, seq })
    } catch (error) {
      throw new SeederError('locked', (error as Error).message)
    }
    update((state) => {
      const stored = find(state, key) ?? findLeaving(state, key)
      if (stored) stored.seq = Math.max(stored.seq ?? 0, seq)
    })
    return signed
  }

  // Whether the seeder already has, or will get, a "keep" for this code: one
  // waiting, or the code in its last status (kept or fetching). Every start
  // reshares what's published, so without this each start would queue the
  // same keeps again. One its admin removed is asked for again: the admin may
  // have allowed it since, and if not, the refusal says so.
  function alreadyAsked(seeder: StoredSeeder | undefined, code: unknown) {
    if (!seeder) return false
    const sameKeep = (request: UnsignedRequest) => request.type === 'keep' && request.body?.code === code
    return (
      seeder.queue.some(sameKeep) ||
      seeder.unsigned.some(sameKeep) ||
      (seeder.status?.items.some((item) => item.code === code) ?? false)
    )
  }

  // Queues a request for one seeder: signed now if the identity is unlocked,
  // else kept to sign later. A "keep" it already has is skipped.
  function queue(key: string, request: UnsignedRequest) {
    return inLane(key, async () => {
      if (request.type === 'keep' && alreadyAsked(find(read(), key), request.body.code)) return
      try {
        const signed = await sign(key, request)
        update((state) => find(state, key)?.queue.push(signed))
      } catch (error) {
        if (!(error instanceof SeederError)) throw error
        update((state) => find(state, key)?.unsigned.push(request))
      }
      await sendWaiting(key)
    })
  }

  const flush = (key: string) => inLane(key, () => sendWaiting(key))

  // Sends the oldest waiting request to an online seeder, unless one is on
  // its way already. A request stays queued until its result arrives (which
  // sends the next). Only inside the seeder's lane.
  async function sendWaiting(key: string) {
    if (!online.has(key) || stopped || inFlight.has(key)) return
    const request = queueOf(read(), key)[0]
    if (!request) return
    // Marked before sending: the answer can arrive before send() returns.
    inFlight.set(key, { at: now().getTime(), seq: request.seq })
    if (!(await deps.worker.send(key, request)) && inFlight.get(key)?.seq === request.seq) inFlight.delete(key)
  }

  // A request with no answer for a status round goes again. Only inside the
  // seeder's lane.
  function resendUnanswered(key: string) {
    const sent = inFlight.get(key)
    if (sent && sent.at <= now().getTime() - statusEveryMs) inFlight.delete(key)
  }

  async function askStatus(key: string) {
    statusTimers.get(key)?.cancel()
    if (!online.has(key) || stopped) return
    await inLane(key, async () => {
      resendUnanswered(key)
      // Queued behind what's waiting, so it can't overtake it; an older
      // unanswered one is dropped. Skipped while the identity is locked.
      const request =
        find(read(), key)?.pairing === 'paired' ? await sign(key, { body: {}, type: 'status' }).catch(() => null) : null
      if (request) {
        update((state) => {
          const seeder = find(state, key)
          if (seeder) seeder.queue = [...seeder.queue.filter((entry) => entry.type !== 'status'), request]
        })
      }
      await sendWaiting(key)
    })
    statusTimers.set(key, setTimer(() => void askStatus(key), statusEveryMs))
  }

  function keepAllPublishedOn(key: string) {
    for (const { code, kind } of deps.published()) {
      const hex = codeToHex(code)
      if (hex) void queue(key, { body: { code: hex, kind }, type: 'keep' })
    }
  }

  // What My seeders lists under a seeder: each code its admin removed (from
  // its status, or a "not allowed" refusal) and each other refusal, once per
  // code and reason, oldest first, named by the course or program it is.
  function issuesOf(seeder: StoredSeeder): SeederIssue[] {
    const byCodeAndReason = new Map<string, { at: string; code: string | null; reason: string }>()
    const note = (entry: { at: string; code: string | null; reason: string }) => {
      const id = `${entry.code}:${entry.reason}`
      const known = byCodeAndReason.get(id)
      if (!known || known.at < entry.at) byCodeAndReason.set(id, entry)
    }
    for (const entry of seeder.status?.removed ?? []) {
      // A removal without its time: when the status said so.
      const at = entry.at ?? (Date.parse(seeder.statusAt ?? '') || 0)
      note({ at: new Date(at).toISOString(), code: entry.code, reason: REMOVED })
    }
    for (const entry of seeder.refused) note(entry)
    return [...byCodeAndReason.values()]
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((entry) => {
        const target = entry.code ? (deps.targetOf?.(entry.code) ?? null) : null
        return {
          at: entry.at,
          courseId: target && 'courseId' in target ? target.courseId : null,
          programId: target && 'programId' in target ? target.programId : null,
          reason: entry.reason,
        }
      })
  }

  function onResult(key: string, result: SeederResult) {
    if (inFlight.get(key)?.seq === result.seq) inFlight.delete(key)
    let paired = false
    let accepted = false
    update((state) => {
      const leaving = findLeaving(state, key)
      if (leaving) {
        leaving.queue = leaving.queue.filter((request) => request.seq !== result.seq)
        if (leaving.queue.length === 0 && !leaving.unsigned?.length) {
          state.leaving = state.leaving.filter((entry) => entry !== leaving)
        }
        return
      }
      const seeder = find(state, key)
      if (!seeder) return
      const request = seeder.queue.find((entry) => entry.seq === result.seq)
      seeder.queue = seeder.queue.filter((entry) => entry.seq !== result.seq)
      if (request?.type === 'pair') {
        // "Replayed": the seeder took this pairing already (its answer was
        // lost and it was sent again), or a later request from this teacher,
        // which only a paired teacher can make. Paired either way.
        const taken = result.status === 'ok' || (result.status === 'refused' && result.reason === 'replayed')
        seeder.pairing = taken ? 'paired' : 'failed'
        paired = seeder.pairing === 'paired'
      }
      // A new code accepted: its state (fetching, then kept) is worth asking
      // for now, not at the next minute.
      accepted = request?.type === 'keep' && result.status === 'ok'
      if (result.status === 'refused' && result.reason !== 'replayed') {
        const code = typeof request?.body?.code === 'string' ? request.body.code : null
        const reason = result.reason ?? 'refused'
        // The same refusal again (a removed course, asked for at every start)
        // replaces the old one rather than piling up.
        seeder.refused = [
          ...seeder.refused.filter((entry) => entry.code !== code || entry.reason !== reason),
          { at: now().toISOString(), code, reason },
        ].slice(-MAX_REFUSED)
      }
    })
    if (!findLeaving(read(), key) && !find(read(), key)) void deps.worker.disconnect(key)
    else void flush(key)
    if (paired) {
      keepAllPublishedOn(key)
      void askStatus(key)
    } else if (accepted) {
      void askStatus(key)
    }
  }

  return {
    // Every profile open: find the seeders, and send what's waiting.
    start() {
      stopped = false
      const state = read()
      for (const key of [...state.seeders.map((seeder) => seeder.key), ...state.leaving.map((entry) => entry.key)]) {
        void deps.worker.connect(key)
      }
      void this.signWaiting()
    },

    // A profile switch: no more sending.
    stop() {
      stopped = true
      for (const timer of statusTimers.values()) timer.cancel()
      statusTimers.clear()
      online.clear()
      inFlight.clear()
    },

    // The worker: a seeder's channel opened or closed.
    async onOnline(key: string, isOnline: boolean) {
      inFlight.delete(key)
      if (isOnline) online.add(key)
      else online.delete(key)
      deps.onChange?.()
      if (!isOnline) {
        statusTimers.get(key)?.cancel()
        return
      }
      await flush(key)
      await askStatus(key)
    },

    // The worker: a frame from a seeder (a result or a status).
    onFrame(key: string, frame: unknown) {
      const result = parseResult(frame)
      if (result) {
        onResult(key, result)
        return
      }
      const status = parseStatus(frame)
      if (status) {
        update((state) => {
          const seeder = find(state, key)
          if (!seeder) return
          seeder.status = status
          seeder.statusAt = now().toISOString()
        })
      }
    },

    // Adds a seeder by its pairing code. Throws SeederError: 'invalid-code',
    // 'already-added' or 'locked' (the pairing must be signed now: the token is
    // only good for an hour).
    async add(pairingCode: string, name: string): Promise<{ key: string }> {
      const decoded = decodePairingCode(pairingCode)
      if (!decoded) throw new SeederError('invalid-code', "This isn't a seeder's pairing code")
      const { seederKey: key, token } = decoded
      if (find(read(), key)) throw new SeederError('already-added', 'This seeder is already in My seeders')
      // What was on its way belonged to the removed entry (its "unpair").
      inFlight.delete(key)
      update((state) => {
        const leaving = findLeaving(state, key)
        state.leaving = state.leaving.filter((entry) => entry.key !== key)
        // Numbered from the time, so the pairing is above anything this
        // seeder took from this teacher before (see the top of the file).
        const seq = Math.max(now().getTime(), leaving?.seq ?? 0, leaving?.queue.at(-1)?.seq ?? 0)
        state.seeders.push({
          addedAt: now().toISOString(),
          key,
          name: name.trim().slice(0, 60),
          pairing: 'pending',
          queue: [],
          refused: [],
          seq,
          status: null,
          statusAt: null,
          unsigned: [],
        })
      })
      await inLane(key, async () => {
        let request: SignedRequest
        try {
          request = await sign(key, { body: { token }, type: 'pair' })
        } catch (error) {
          update((state) => {
            state.seeders = state.seeders.filter((seeder) => seeder.key !== key)
          })
          throw error
        }
        update((state) => find(state, key)?.queue.push(request))
      })
      await deps.worker.connect(key)
      await flush(key)
      return { key }
    },

    // Removes a seeder: it's asked to drop what only this teacher asked for,
    // now or once it's online (and the identity is unlocked). Also one still
    // pairing: it may have taken the pairing already. A failed pairing has
    // nothing to undo.
    async remove(key: string) {
      const seeder = find(read(), key)
      if (!seeder) return
      const unpairs = seeder.pairing !== 'failed'
      await inLane(key, async () => {
        const request: UnsignedRequest = { body: {}, type: 'unpair' }
        let unpair: SignedRequest | null = null
        if (unpairs) {
          try {
            unpair = await sign(key, request)
          } catch (error) {
            if (!(error instanceof SeederError)) throw error
          }
        }
        update((state) => {
          const seq = find(state, key)?.seq ?? 0
          state.seeders = state.seeders.filter((entry) => entry.key !== key)
          if (unpairs) state.leaving.push({ key, queue: unpair ? [unpair] : [], seq, unsigned: unpair ? [] : [request] })
        })
      })
      statusTimers.get(key)?.cancel()
      if (unpairs && online.has(key)) await flush(key)
      else if (!unpairs) await deps.worker.disconnect(key)
    },

    rename(key: string, name: string) {
      update((state) => {
        const seeder = find(state, key)
        if (seeder) seeder.name = name.trim().slice(0, 60)
      })
    },

    // After Publish: every paired (or pairing) seeder keeps it.
    async keepEverywhere(code: string, kind: SeederKind) {
      const hex = codeToHex(code)
      if (!hex) return
      await Promise.all(
        read()
          .seeders.filter((seeder) => seeder.pairing !== 'failed')
          .map((seeder) => queue(seeder.key, { body: { code: hex, kind }, type: 'keep' })),
      )
    },

    // The identity was unlocked: sign what waited for it, and send it.
    async signWaiting() {
      for (const seeder of read().seeders) {
        if (seeder.unsigned.length === 0) continue
        const waiting = seeder.unsigned
        update((state) => {
          const stored = find(state, seeder.key)
          if (stored) stored.unsigned = []
        })
        for (const request of waiting) await queue(seeder.key, request)
      }
      for (const entry of read().leaving) {
        if (!entry.unsigned?.length) continue
        await inLane(entry.key, async () => {
          for (const request of findLeaving(read(), entry.key)?.unsigned ?? []) {
            let signed: SignedRequest
            try {
              signed = await sign(entry.key, request)
            } catch (error) {
              if (error instanceof SeederError) return
              throw error
            }
            update((state) => {
              const leaving = findLeaving(state, entry.key)
              if (!leaving) return
              leaving.queue.push(signed)
              leaving.unsigned = (leaving.unsigned ?? []).slice(1)
            })
          }
          await sendWaiting(entry.key)
        })
      }
    },

    list(): SeederInfo[] {
      return read().seeders.map((seeder) => ({
        issues: issuesOf(seeder),
        addedAt: seeder.addedAt,
        key: seeder.key,
        keptCount: seeder.status?.items.filter((item) => item.state === 'kept').length ?? 0,
        name: seeder.name,
        online: online.has(seeder.key),
        pairing: seeder.pairing,
        refused: seeder.refused,
        statusAt: seeder.statusAt,
        waiting: seeder.queue.filter((entry) => entry.type !== 'status').length + seeder.unsigned.length,
      }))
    },

    // How each seeder has one code (z-base-32, as Share shows it).
    keptOnlineBy(code: string): KeptOnlineBy[] {
      const hex = codeToHex(code)
      if (!hex) return []
      return read()
        .seeders.filter((seeder) => seeder.pairing === 'paired')
        .flatMap((seeder): KeptOnlineBy[] => {
          const base = { name: seeder.name, online: online.has(seeder.key), statusAt: seeder.statusAt, version: null }
          if (seeder.status?.removed.some((entry) => entry.code === hex)) return [{ ...base, state: 'removed' }]
          // A refusal newer than the last status wins: that status is from
          // before (its admin removed it since).
          // A "not allowed" refusal is the admin's removal, before a status
          // has said so.
          const refusal = [...seeder.refused].reverse().find((entry) => entry.code === hex) ?? null
          const refusedState = refusal?.reason === REMOVED ? 'removed' : 'refused'
          if (refusal && (!seeder.statusAt || refusal.at >= seeder.statusAt)) return [{ ...base, state: refusedState }]
          const item = seeder.status?.items.find((entry) => entry.code === hex)
          if (item) return [{ ...base, state: item.state, version: item.version }]
          if (refusal) return [{ ...base, state: refusedState }]
          const asked =
            seeder.queue.some((request) => request.body?.code === hex) ||
            seeder.unsigned.some((request) => request.body?.code === hex)
          return asked ? [{ ...base, state: 'waiting' }] : []
        })
    },
  }
}

export type SeedersService = ReturnType<typeof createSeeders>
