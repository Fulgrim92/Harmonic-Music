import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { resolveObjectURL } from 'node:buffer'
import { Worker as NodeWorker } from 'node:worker_threads'
import { exportAudio, exportEvents, exportWorkerText, createOggOpus, opusPreSkip, wavHeader, EXPORT_RATE, EXPORT_FADE_SECONDS } from '../src/audio/export.js'
import { loadSamplePack } from '../src/audio/sample-loader.js'
import { createEngine, enqueueEvents, renderBlock, warmUp } from '../src/audio/engine.js'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { PATCHES, EVENT_STRIDE, ZONE_STRIDE } from '../src/shared/ids.js'
import { encodeWav } from '../scripts/lib/wav.mjs'
import { bundle } from '../scripts/lib/bundle.mjs'
import { minifyJs } from '../scripts/lib/minify.mjs'
import { installSmith } from '../scripts/lib/samples-node.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const WORKLET = minifyJs(bundle(resolve(ROOT, 'src/audio/worklet.js'), { root: ROOT }))

// ---------- Ogg ----------

// Bit by bit, not the table of the code under test.
function crcOf(bytes) {
  let crc = 0
  for (const b of bytes) {
    crc ^= b << 24
    for (let k = 0; k < 8; k++) crc = crc & 0x80000000 ? (crc << 1) ^ 0x04c11db7 : crc << 1
  }
  return crc >>> 0
}

function readOgg(pages) {
  const packets = []
  const heads = pages.map((p) => {
    const v = new DataView(p.buffer, p.byteOffset, p.byteLength)
    assert.equal(Buffer.from(p.subarray(0, 4)).toString(), 'OggS')
    const crc = v.getUint32(22, true)
    const zeroed = p.slice()
    zeroed.fill(0, 22, 26)
    assert.equal(crc, crcOf(zeroed), 'page checksum')
    let at = 27 + p[26]
    let from = at
    let done = 0
    for (let i = 0; i < p[26]; i++) {
      at += p[27 + i]
      if (p[27 + i] < 255) { packets.push(p.slice(from, at)); from = at; done++ }
    }
    assert.equal(from, at, 'no packet is left open')
    assert.equal(at, p.length, 'the lacing adds up to the page')
    return { flags: p[5], granule: Number(v.getBigUint64(6, true)), serial: v.getUint32(14, true), sequence: v.getUint32(18, true), packets: done }
  })
  return { heads, packets }
}

// A packet of one 20 ms CELT frame with a recognizable filling.
function opusPacket(length, k) {
  const p = new Uint8Array(length).fill(k)
  p[0] = 31 << 3
  return p
}

test('the bitwise checksum of the test matches the published check value', () => {
  assert.equal(crcOf(Buffer.from('123456789')), 0x89a1897f) // CRC-32/CKSUM without its final inversion
})

test('Ogg: headers, lacing, granules and the end mark', () => {
  const pages = []
  const frames = 120 * 960 - 500
  const ogg = createOggOpus((p) => pages.push(p), { channels: 2, sampleRate: 48000, preSkip: 312, frames })
  const lengths = [254, 255, 256, 509, 510, 511, 1275]
  const sent = []
  for (let k = 0; k < 130; k++) {
    const p = opusPacket(lengths[k % lengths.length], k)
    sent.push(p)
    ogg.add(p)
  }
  ogg.finish()
  const { heads, packets } = readOgg(pages)

  const head = Buffer.from(packets[0])
  assert.equal(head.length, 19)
  assert.equal(head.toString('latin1', 0, 8), 'OpusHead')
  assert.deepEqual([head[8], head[9], head.readUInt16LE(10), head.readUInt32LE(12), head.readUInt16LE(16), head[18]], [1, 2, 312, 48000, 0, 0])
  assert.equal(Buffer.from(packets[1]).toString('latin1'), 'OpusTags\x06\0\0\0QUALIA\0\0\0\0')

  // Only packets that start before the end (312 + frames) are kept.
  const need = Math.ceil((312 + frames) / 960)
  assert.equal(packets.length, 2 + need)
  for (let k = 0; k < need; k++) assert.deepEqual(packets[2 + k], sent[k])

  heads.forEach((h, i) => {
    assert.equal(h.sequence, i)
    assert.equal(h.serial, 1)
    assert.equal(h.flags, i === 0 ? 2 : i === heads.length - 1 ? 4 : 0)
  })
  assert.deepEqual([heads[0].granule, heads[1].granule, heads[0].packets, heads[1].packets], [0, 0, 1, 1])
  let total = 0
  for (const h of heads.slice(2, -1)) {
    total += h.packets * 960
    assert.equal(h.granule, total)
  }
  assert.ok(heads.length > 4, 'more than one page of sound')
  assert.equal(heads.at(-1).granule, 312 + frames)
})

test('Ogg: a full lacing table starts a new page, and too little sound is an error', () => {
  const pages = []
  const ogg = createOggOpus((p) => pages.push(p), { channels: 2, sampleRate: 48000, preSkip: 0, frames: 960 * 45 })
  for (let k = 0; k < 44; k++) ogg.add(opusPacket(2000, k)) // 8 entries each
  assert.throws(() => ogg.finish(), /of 43200 frames/)
  ogg.add(opusPacket(2000, 44))
  ogg.finish()
  const { heads } = readOgg(pages)
  assert.deepEqual(heads.map((h) => h.packets), [1, 1, 31, 14])
})

test('the pre-skip comes from the encoder when it says so', () => {
  const head = new Uint8Array(24)
  head.set(Buffer.from('OpusHead\x01\x02\x38\x02'), 5)
  assert.equal(opusPreSkip(head.subarray(5)), 0x238)
  assert.equal(opusPreSkip(head.slice(5).buffer), 0x238)
  assert.equal(opusPreSkip(undefined), 312)
  assert.equal(opusPreSkip(new Uint8Array(19)), 312)
})

// ---------- WAV ----------

test('WAV header equals the development writer\'s', () => {
  const x = new Float32Array(1000)
  assert.deepEqual(Buffer.from(wavHeader(1000, 48000)), encodeWav(x, x, 48000).subarray(0, 44))
})

// ---------- The worklet behind the shim ----------

// The browser's Worker on a Node thread: a real second thread with real
// transfers. Node has no AudioEncoder, so exports come out as WAV.
let alive = 0
class WebWorker {
  constructor(url) {
    this.queue = []
    this.dead = false
    alive++
    resolveObjectURL(url).text().then((text) => {
      if (this.dead) return
      const shell = `const { parentPort } = require('node:worker_threads'); globalThis.self = globalThis; globalThis.postMessage = (m, t) => parentPort.postMessage(m, t); parentPort.on('message', (data) => self.onmessage({ data }));\n`
      this.thread = new NodeWorker(shell + text, { eval: true })
      this.thread.on('message', (data) => this.dead || this.onmessage({ data }))
      this.thread.on('error', (err) => this.dead || this.onerror({ message: err.message }))
      for (const m of this.queue) this.thread.postMessage(...m)
    })
  }
  postMessage(...m) { if (this.thread) this.thread.postMessage(...m); else this.queue.push(m) }
  terminate() { if (!this.dead) alive--; this.dead = true; if (this.thread) this.thread.terminate() }
}
globalThis.Worker = WebWorker

function piece(n, options = { seed: 7 }) {
  const d = createDirector(options)
  return Array.from({ length: n }, () => nextCompiled(d))
}

test('the shimmed worklet renders the same samples as the engine itself', async () => {
  const phrases = piece(2)
  const progress = []
  const r = await exportAudio({ phrases, workletSource: WORKLET, sampled: false, onProgress: (x) => progress.push(x) })
  assert.equal(r.ext, 'wav')
  assert.equal(r.type, 'audio/wav')
  assert.equal(alive, 0, 'the worker is terminated')
  const file = Buffer.from(await r.blob.arrayBuffer())

  const { events, count, frames } = exportEvents(phrases)
  assert.equal(count, phrases[0].eventCount + phrases[1].eventCount)
  assert.equal(r.seconds, frames / EXPORT_RATE)
  assert.equal(file.length, 44 + frames * 4)
  const eng = createEngine(EXPORT_RATE)
  warmUp(eng) // as the worklet does; it also moves the noise generator on
  installSmith(eng)
  const L = new Float32Array(frames)
  const R = new Float32Array(frames)
  let sent = 0
  for (let f = 0; f < frames; f += 128) {
    // Handed over block by block: when events arrive must not matter.
    while (sent < count && events[sent * EVENT_STRIDE] < f + 128) enqueueEvents(eng, events.subarray(sent++ * EVENT_STRIDE), 1)
    renderBlock(eng, f, L.subarray(f, f + 128), R.subarray(f, f + 128), 128)
  }
  assert.equal(eng.stats.dropped + eng.stats.late, 0)
  const own = encodeWav(L, R, EXPORT_RATE)
  const fade = 44 + (frames - EXPORT_FADE_SECONDS * EXPORT_RATE) * 4
  assert.ok(file.subarray(0, fade).equals(own.subarray(0, fade)), 'every 16-bit sample before the fade')
  assert.ok(L.some((x) => Math.abs(x) > 0.05), 'there is something to compare')
  assert.equal(file.readInt16LE(file.length - 4), 0, 'the fade ends in silence')

  assert.ok(progress.every((x, i) => x >= 0 && x <= 1 && (i === 0 || x >= progress[i - 1])))
  assert.equal(progress.at(-1), 1)
})

test('cancelling, a broken worklet and an empty piece all reject and leave no worker', async () => {
  const phrases = piece(2)
  const c = new AbortController()
  await assert.rejects(exportAudio({ phrases, workletSource: WORKLET, sampled: false, signal: c.signal, onProgress: () => c.abort() }), { name: 'AbortError' })
  await assert.rejects(exportAudio({ phrases, workletSource: WORKLET, signal: AbortSignal.abort() }), { name: 'AbortError' })
  await assert.rejects(exportAudio({ phrases, workletSource: 'throw new Error("no engine")', sampled: false }), /Audio export failed: .*no engine/)
  await assert.rejects(exportAudio({ phrases: [], workletSource: WORKLET }), /nothing to play/)
  assert.equal(alive, 0)
})

test('the driver survives the minifier', () => {
  // The page is minified, so the text handed to the Worker is too.
  const main = minifyJs(bundle(resolve(ROOT, 'src/audio/export.js'), { root: ROOT }).replace(/\}\)\(\);\s*$/, 'return exportWorkerText })()'))
  const text = new Function(`return ${main}`)()(WORKLET)
  new Function(text) // parses
  assert.ok(text.length < exportWorkerText(WORKLET).length)
})

// ---------- The recorded pack ----------

test('only the instruments of the piece are loaded, through aliases too', async () => {
  const zone = { root: 60, lo: 0, hi: 127, velLo: 1, velHi: 127, start: 0, length: 90, loopStart: -1, loopEnd: -1, gain: 1, art: 0 }
  const instruments = { violins: { file: 'v', zones: [zone] }, flute: { file: 'f', zones: [zone] }, horn: { file: 'h', zones: [zone] }, violas: { alias: 'violins' }, oboe: { alias: 'flute' } }
  const real = globalThis.fetch
  const fetched = []
  globalThis.fetch = async (url) => {
    fetched.push(url)
    return { ok: true, json: async () => ({ sampleRate: 48000, instruments }), arrayBuffer: async () => new ArrayBuffer(8) }
  }
  const ctx = { sampleRate: 48000, decodeAudioData: async () => ({ getChannelData: () => new Float32Array(100) }) }
  const run = async (only) => {
    const posted = []
    fetched.length = 0
    const n = await loadSamplePack(ctx, { postMessage: (m) => posted.push(m) }, 's/', undefined, only)
    return { n, files: fetched.slice(1), posted: posted.map((m) => `${m.type} ${PATCHES[m.patch]}`), zones: posted[0].zones.length }
  }
  try {
    assert.deepEqual(await run(new Set([PATCHES.indexOf('violas'), PATCHES.indexOf('horn')])),
      { n: 2, files: ['s/v', 's/h'], posted: ['samples violins', 'samples-alias violas', 'samples horn'], zones: ZONE_STRIDE })
    const all = await run(undefined)
    assert.deepEqual([all.n, all.posted.length], [3, 5], 'the live game still gets everything')
  } finally {
    globalThis.fetch = real
  }
})
