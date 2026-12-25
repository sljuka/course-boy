// The link between a teacher's app and their seeders (SLJ-188, "My seeders"):
// a `matko-seeder/1` Protomux channel on a connection the worker already has,
// next to Hypercore's own channels. What travels on it is in
// seeder-messages.cjs; this file only carries it.
//
// - **A seeder** joins a topic made from its own key (`serve`), so apps that
//   know the key find it. It accepts a channel from any connection and hands
//   every frame to its host (the seeder process), which checks it (requests
//   are signed) and answers with `send`.
// - **An app** joins the topic of each seeder it's paired with or pairing with
//   (`connect`). It opens the channel only on a connection whose other end is
//   that seeder's key, which the encrypted transport proves, so replies come
//   from the real seeder. It tells its host when a seeder comes online or
//   goes offline.
//
// A frame is JSON, at most MAX_FRAME_BYTES; anything else is dropped.

const Protomux = require('protomux')
const sodium = require('sodium-native')

// A permanent network name (SLJ-265): it keeps the app's first name, Matko,
// because changing it would break what's already shared.
const PROTOCOL = 'matko-seeder/1'
// A status lists at most 5000 items (seeder-messages.cjs), about 750 KB.
const MAX_FRAME_BYTES = 1024 * 1024
// A permanent network name (SLJ-265): it keeps the app's first name, Matko,
// because changing it would break what's already shared.
const TOPIC_CONTEXT = Buffer.from('matko-seeder-topic/1')

const json = {
  preencode(state, value) {
    state.end += Buffer.byteLength(JSON.stringify(value))
  },
  encode(state, value) {
    state.start += state.buffer.write(JSON.stringify(value), state.start)
  },
  decode(state) {
    const bytes = state.buffer.subarray(state.start, state.end)
    state.start = state.end
    if (bytes.length > MAX_FRAME_BYTES) return null
    try {
      return JSON.parse(bytes.toString())
    } catch {
      return null
    }
  },
}

// The topic a seeder is found on: a hash of its key, so the key itself isn't
// announced.
function seederTopic(seederKey) {
  const key = Buffer.isBuffer(seederKey) ? seederKey : Buffer.from(seederKey, 'hex')
  const out = Buffer.alloc(32)
  sodium.crypto_generichash(out, Buffer.concat([TOPIC_CONTEXT, key]))
  return out
}

// `role`: 'seeder' or 'app'.
// - seeder: `onFrame(peerHex, frame)` for every frame from an app.
// - app: `onFrame(seederHex, frame)` for every frame from a seeder;
//   `onOnline(seederHex, online)` when a seeder's channel opens or closes.
function createSeederLink({ onFrame, onOnline = () => {}, role }) {
  if (role !== 'seeder' && role !== 'app') throw new Error('A seeder link is a seeder\'s or an app\'s')
  // hex remote key -> { channel, send } while the channel is open.
  const open = new Map()
  // The app's seeders: hex keys it wants a channel with.
  const wanted = new Set()
  // Every connection's mux, by hex remote key, so `connect` can open a
  // channel on a connection that's already there.
  const muxes = new Map()

  function openChannel(mux, remoteHex) {
    const entry = { channel: null, send: null }
    const channel = mux.createChannel({
      onclose() {
        if (open.get(remoteHex) !== entry) return
        open.delete(remoteHex)
        if (role === 'app') onOnline(remoteHex, false)
      },
      onopen() {
        open.set(remoteHex, entry)
        if (role === 'app') onOnline(remoteHex, true)
      },
      protocol: PROTOCOL,
    })
    if (!channel) return // already open on this connection
    entry.channel = channel
    entry.send = channel.addMessage({
      encoding: json,
      onmessage(frame) {
        if (frame && typeof frame === 'object') onFrame(remoteHex, frame)
      },
    })
    channel.open()
  }

  return {
    // A connection: call after Corestore's replicate(), so both share its
    // Protomux. `remotePublicKey` is the other end's proven key.
    attach(stream, remotePublicKey) {
      const remoteHex = Buffer.from(remotePublicKey).toString('hex')
      const mux = Protomux.from(stream)
      muxes.set(remoteHex, mux)
      stream.once('close', () => {
        if (muxes.get(remoteHex) === mux) muxes.delete(remoteHex)
      })
      if (role === 'seeder') {
        // Any app may open a channel; what it sends is checked by the host.
        mux.pair({ protocol: PROTOCOL }, () => openChannel(mux, remoteHex))
      } else if (wanted.has(remoteHex)) {
        openChannel(mux, remoteHex)
      }
    },

    // The app: keep a channel with this seeder whenever it's connected.
    connect(seederHex) {
      wanted.add(seederHex)
      const mux = muxes.get(seederHex)
      if (mux && !open.has(seederHex)) openChannel(mux, seederHex)
    },

    // The app: stop wanting this seeder (its channel closes).
    disconnect(seederHex) {
      wanted.delete(seederHex)
      open.get(seederHex)?.channel.close()
    },

    // Whether a channel with this key is open now.
    isOpen(remoteHex) {
      return open.has(remoteHex)
    },

    // Sends a frame; false if there's no open channel with that key.
    send(remoteHex, frame) {
      const entry = open.get(remoteHex)
      if (!entry) return false
      entry.send.send(frame)
      return true
    },
  }
}

module.exports = { MAX_FRAME_BYTES, PROTOCOL, createSeederLink, seederTopic }
