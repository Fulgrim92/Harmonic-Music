import { framesPerTick } from '../music/transport.js'
import { createScheduler, scheduleUntil } from '../music/scheduler.js'
import { PATCHES, EVENT_STRIDE } from '../shared/ids.js'
import { loadSamplePack } from './sample-loader.js'
import { smithInstall, SMITH_NAMES } from './smith.js'

// A finished piece as an audio file, made on the device. The worklet's own
// source runs in a Web Worker behind a small shim, so the file is rendered by
// the same engine as the game and the page carries it only once. The functions
// handed to the Worker as text (exportDriver, createOggOpus, wavHeader,
// opusPreSkip) must be self-contained: no imports, no module constants.

export const EXPORT_RATE = 48000
export const EXPORT_TAIL_SECONDS = 3
export const EXPORT_FADE_SECONDS = 0.5
const EXPORT_CHUNK = 3840 // 30 blocks, 80 ms: a whole number of microseconds and of Opus frames
const EXPORT_LOAD_SHARE = 0.2 // of the progress bar, when recordings are loaded first

// Every engine event of the piece in one array, in the order the live game sends them.
export function exportEvents(phrases, sampleRate = EXPORT_RATE) {
  let next = 0
  // After the last phrase: an endless empty one, so the scheduler has nothing to ask for.
  const rest = { events: [], eventCount: 0, lengthTicks: 1e9, bpm: 60 }
  const sched = createScheduler(() => phrases[next++] || rest, sampleRate, 0)
  let cap = 0
  let end = 0
  for (const p of phrases) {
    cap += p.eventCount
    end += p.lengthTicks * framesPerTick(p.bpm, sampleRate)
  }
  const events = new Float64Array(cap * EVENT_STRIDE)
  const frames = Math.ceil((end + EXPORT_TAIL_SECONDS * sampleRate) / EXPORT_CHUNK) * EXPORT_CHUNK
  const count = scheduleUntil(sched, frames, events, cap + 1)
  return { events, count, frames }
}

// Ogg pages for one Opus stream (RFC 3533, RFC 7845). `write` receives each
// finished page. `frames` is the length to be heard: what the encoder adds
// before (pre-skip) and after is cut by the granule positions.
export function createOggOpus(write, { channels, sampleRate, preSkip, frames, serial = 1 }) {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let r = i << 24
    for (let k = 0; k < 8; k++) r = (r << 1) ^ (r < 0 ? 0x04c11db7 : 0)
    table[i] = r
  }
  let sequence = 0
  let packets = []
  let segments = 0
  let granule = 0
  let pageStart = 0
  const end = preSkip + frames
  const page = (flags) => {
    let size = 27 + segments
    for (const p of packets) size += p.length
    const out = new Uint8Array(size)
    const view = new DataView(out.buffer)
    out.set([79, 103, 103, 83, 0, flags]) // OggS, version 0
    const g = Math.min(granule, end)
    view.setUint32(6, g % 4294967296, true)
    view.setUint32(10, Math.floor(g / 4294967296), true)
    view.setUint32(14, serial, true)
    view.setUint32(18, sequence++, true)
    out[26] = segments
    let lace = 27
    let at = 27 + segments
    for (const p of packets) {
      // Lengths as runs of 255 closed by a smaller value, which may be 0.
      for (let left = p.length; left >= 0; left -= 255) out[lace++] = Math.min(255, left)
      out.set(p, at)
      at += p.length
    }
    let crc = 0
    for (let i = 0; i < size; i++) crc = (crc << 8) ^ table[(crc >>> 24) ^ out[i]]
    view.setUint32(22, crc, true)
    write(out)
    packets = []
    segments = 0
    pageStart = granule
  }
  const put = (packet) => {
    packets.push(packet)
    segments += Math.floor(packet.length / 255) + 1
  }
  const text = (s) => Array.from(s, (c) => c.charCodeAt(0))

  const head = new Uint8Array(19)
  head.set([...text('OpusHead'), 1, channels])
  new DataView(head.buffer).setUint16(10, preSkip, true)
  new DataView(head.buffer).setUint32(12, sampleRate, true)
  put(head)
  page(2) // beginning of stream
  // Vendor and an empty comment list: nothing about the player or the device.
  put(new Uint8Array([...text('OpusTags'), 6, 0, 0, 0, ...text('QUALIA'), 0, 0, 0, 0]))
  page(0)

  return {
    add(packet) {
      if (granule >= end) return // only the encoder's padding is left
      // Duration in 48 kHz frames, from the packet's own first byte (RFC 6716, 3.1).
      const mode = packet[0] >> 3
      const size = mode < 12 ? [480, 960, 1920, 2880][mode & 3] : mode < 16 ? [480, 960][mode & 1] : 120 << (mode & 3)
      const code = packet[0] & 3
      // A page is closed only when another packet follows, so the last one can carry the end mark.
      if (packets.length > 0 && (granule - pageStart >= 48000 || segments + Math.floor(packet.length / 255) + 1 > 255)) page(0)
      put(packet)
      granule += size * (code === 0 ? 1 : code < 3 ? 2 : packet[1] & 63)
    },
    finish() {
      if (granule < end) throw new Error(`the encoder returned ${granule} of ${end} frames`)
      page(4) // end of stream
    },
  }
}

// The encoder's delay in 48 kHz frames, from the OpusHead it describes itself with.
export function opusPreSkip(description) {
  if (description) {
    const b = ArrayBuffer.isView(description) ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength) : new Uint8Array(description)
    if (b.length >= 12 && String.fromCharCode(...b.subarray(0, 8)) === 'OpusHead') return b[10] | (b[11] << 8)
  }
  return 312 // libopus at 48 kHz: 6.5 ms
}

// 16-bit stereo PCM.
export function wavHeader(frames, sampleRate) {
  const out = new Uint8Array(44)
  const view = new DataView(out.buffer)
  const text = (at, s) => { for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i) }
  text(0, 'RIFF')
  view.setUint32(4, 36 + frames * 4, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, frames * 4, true)
  return out
}

// Runs in the Worker, after the shim and the worklet source. Messages in:
// { port } is passed on to the processor, { start } renders. Messages out:
// { part } bytes of the file in order, { progress }, { done } or { error }.
function exportDriver(createOgg, wavHead, preSkipOf) {
  const processor = new self.ExportProcessor()
  const BLOCK = 128

  // Renders the next chunk, planar: all of the left channel, then the right.
  function createRenderer({ events, count, stride, frames, fade, chunk }) {
    let frame = 0
    let sent = 0
    return () => {
      const pcm = new Float32Array(2 * chunk)
      for (let i = 0; i < chunk; i += BLOCK) {
        if (frame % (BLOCK * 8) === 0) {
          // A short lookahead like the live game's: the engine's event list is limited.
          const from = sent
          while (sent < count && events[sent * stride] < frame + 9600) sent++
          if (sent > from) processor.port.onmessage({ data: { type: 'events', events: events.subarray(from * stride, sent * stride), count: sent - from } })
        }
        self.currentFrame = frame
        processor.process([], [[pcm.subarray(i, i + BLOCK), pcm.subarray(chunk + i, chunk + i + BLOCK)]], {})
        frame += BLOCK
      }
      for (let i = Math.max(0, chunk - (frame - (frames - fade))); i < chunk; i++) {
        const g = 0.5 - 0.5 * Math.cos((Math.PI * (frames - 1 - (frame - chunk + i))) / fade)
        pcm[i] *= g
        pcm[chunk + i] *= g
      }
      return pcm
    }
  }

  const part = (bytes) => self.postMessage({ part: bytes.buffer }, [bytes.buffer])

  async function renderOpus(job, config) {
    const { frames, chunk, sampleRate } = job
    const render = createRenderer(job)
    let failure = null
    let ogg = null
    const encoder = new AudioEncoder({
      output(packet, meta) {
        try {
          if (ogg === null) ogg = createOgg(part, { channels: 2, sampleRate, frames, preSkip: preSkipOf(meta && meta.decoderConfig && meta.decoderConfig.description) })
          const bytes = new Uint8Array(packet.byteLength)
          packet.copyTo(bytes)
          ogg.add(bytes)
        } catch (err) { failure = err }
      },
      error(err) { failure = err },
    })
    encoder.configure(config)
    // One chunk of silence more, to push the encoder's delay out of it.
    for (let at = 0; at <= frames; at += chunk) {
      // Not every browser announces a shorter queue, so look again after a while too.
      while (failure === null && encoder.encodeQueueSize > 8) {
        await new Promise((resolve) => {
          encoder.addEventListener('dequeue', resolve, { once: true })
          setTimeout(resolve, 20)
        })
      }
      if (failure !== null) throw failure
      const data = new AudioData({
        format: 'f32-planar', sampleRate, numberOfChannels: 2, numberOfFrames: chunk,
        timestamp: Math.round((at / sampleRate) * 1e6), data: at < frames ? render() : new Float32Array(2 * chunk),
      })
      encoder.encode(data)
      data.close()
      self.postMessage({ progress: at / frames })
    }
    await encoder.flush()
    if (failure !== null) throw failure
    if (ogg === null) throw new Error('the encoder returned nothing')
    ogg.finish()
    encoder.close()
  }

  function renderWav(job) {
    const { frames, chunk, sampleRate } = job
    const render = createRenderer(job)
    part(wavHead(frames, sampleRate))
    for (let at = 0; at < frames; at += chunk) {
      const pcm = render()
      const bytes = new Uint8Array(chunk * 4)
      const view = new DataView(bytes.buffer) // WAV is little-endian whatever the device is
      for (let i = 0; i < chunk; i++) {
        view.setInt16(i * 4, Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), true)
        view.setInt16(i * 4 + 2, Math.round(Math.max(-1, Math.min(1, pcm[chunk + i])) * 32767), true)
      }
      part(bytes)
      self.postMessage({ progress: (at + chunk) / frames })
    }
  }

  async function run(job) {
    const config = { codec: 'opus', sampleRate: job.sampleRate, numberOfChannels: 2, bitrate: 128000 }
    let opus = false
    try {
      opus = typeof AudioEncoder !== 'undefined' && (await AudioEncoder.isConfigSupported(config)).supported === true
    } catch {}
    if (opus) await renderOpus(job, config)
    else renderWav(job)
    self.postMessage({ done: opus ? { type: 'audio/ogg; codecs=opus', ext: 'ogg' } : { type: 'audio/wav', ext: 'wav' } })
  }

  self.onmessage = (e) => {
    if (e.data.port) processor.port.onmessage({ data: e.data.port })
    // A rejected promise does not reach the page's onerror, so it is sent.
    else run(e.data.start).catch((err) => self.postMessage({ error: String((err && err.message) || err) }))
  }
}

// The Worker's whole program: what an AudioWorklet would provide, the worklet, the driver.
export function exportWorkerText(workletSource) {
  return `self.sampleRate = ${EXPORT_RATE};
self.currentFrame = 0;
self.AudioWorkletProcessor = class { constructor() { this.port = { onmessage: null, postMessage() {} } } };
self.registerProcessor = (name, C) => { self.ExportProcessor = C };
${workletSource}
;(${exportDriver})(${createOggOpus}, ${wavHeader}, ${opusPreSkip});`
}

// Plays `phrases` once into a file. `ctx` decodes the recordings; without it,
// or without the pack, the synthesized orchestra plays, as in the live game.
export async function exportAudio({ phrases, workletSource, ctx, samplesUrl = 'samples/', sampled = true, onProgress, signal }) {
  const aborted = () => new DOMException('The export was cancelled', 'AbortError')
  if (signal && signal.aborted) throw aborted()
  if (!phrases || phrases.length === 0) throw new Error('Audio export: there is nothing to play')
  const { events, count, frames } = exportEvents(phrases)
  const used = new Set()
  for (let i = 0; i < count; i++) used.add(events[i * EVENT_STRIDE + 4])

  const url = URL.createObjectURL(new Blob([exportWorkerText(workletSource)], { type: 'text/javascript' }))
  let worker = null
  let onAbort = null
  let over = false
  try {
    worker = new Worker(url)
    const loads = sampled && !!ctx
    const report = (x) => { if (onProgress && !over) onProgress(x) }
    const base = loads ? EXPORT_LOAD_SHARE : 0
    const finished = new Promise((resolve, reject) => {
      const parts = []
      worker.onmessage = ({ data }) => {
        // As a Blob each part can leave the page's memory while the rest is made.
        if (data.part) parts.push(new Blob([data.part]))
        else if (data.error) reject(new Error(`Audio export failed: ${data.error}`))
        else if (data.done) resolve({ blob: new Blob(parts, { type: data.done.type }), ...data.done, seconds: frames / EXPORT_RATE })
        else report(base + (1 - base) * data.progress)
      }
      worker.onerror = (e) => reject(new Error(`Audio export failed: ${e.message || 'the worker did not start'}`))
      worker.onmessageerror = () => reject(new Error('Audio export failed: a message to the page was lost'))
      onAbort = () => reject(aborted())
      if (signal) signal.addEventListener('abort', onAbort)
    })

    const port = { postMessage: (msg, transfer) => { if (!over) worker.postMessage({ port: msg }, transfer) } }
    const install = async () => {
      if (SMITH_NAMES.some((name) => used.has(PATCHES.indexOf(name)))) {
        let left = SMITH_NAMES.length
        await new Promise((resolve, reject) => {
          const counted = { postMessage: (msg, transfer) => { port.postMessage(msg, transfer); if (--left === 0) resolve() } }
          smithInstall(counted, (f) => setTimeout(() => {
            if (over) resolve()
            else try { f() } catch (err) { reject(err) }
          }, 0))
        })
      }
      if (loads && !over) {
        await loadSamplePack(ctx, port, samplesUrl, ({ loaded, total }) => {
          if (over) throw aborted() // stops the remaining downloads
          report(base * (loaded / total))
        }, used)
      }
    }
    await Promise.race([install(), finished])
    // Messages arrive in order, so every sample is in the engine before this one.
    worker.postMessage({ start: { events, count, stride: EVENT_STRIDE, frames, fade: EXPORT_FADE_SECONDS * EXPORT_RATE, chunk: EXPORT_CHUNK, sampleRate: EXPORT_RATE } }, [events.buffer])
    const result = await finished
    report(1)
    return result
  } finally {
    over = true
    if (worker) worker.terminate()
    if (signal && onAbort) signal.removeEventListener('abort', onAbort)
    URL.revokeObjectURL(url)
  }
}
