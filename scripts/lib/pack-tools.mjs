// Building blocks for the recorded-orchestra pack (scripts/build-samples.mjs).
// Development tooling only: never shipped, never run in the browser.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

// Reads a PCM WAV (16/24/32-bit int or 32-bit float, any channel count) and
// returns a mono Float32Array plus its sample rate. Untrusted input: every
// chunk length is bounds-checked.
export function readWav(file) {
  const b = readFileSync(file)
  if (b.length < 12 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${file}: not a RIFF/WAVE file`)
  let o = 12
  let fmt = null
  while (o + 8 <= b.length) {
    const id = b.toString('ascii', o, o + 4)
    const size = b.readUInt32LE(o + 4)
    const body = o + 8
    if (body + size > b.length + 1) throw new Error(`${file}: truncated chunk ${id}`)
    if (id === 'fmt ') {
      fmt = { format: b.readUInt16LE(body), channels: b.readUInt16LE(body + 2), rate: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) }
      if (fmt.format === 0xfffe && size >= 26) fmt.format = b.readUInt16LE(body + 24) // WAVE_FORMAT_EXTENSIBLE sub-format
    } else if (id === 'data') {
      if (!fmt) throw new Error(`${file}: data before fmt`)
      const { format, channels, bits } = fmt
      const bytes = bits / 8
      const frames = Math.floor(Math.min(size, b.length - body) / (bytes * channels))
      const out = new Float32Array(frames)
      for (let f = 0; f < frames; f++) {
        let sum = 0
        for (let c = 0; c < channels; c++) {
          const p = body + (f * channels + c) * bytes
          let x
          if (format === 3 && bits === 32) x = b.readFloatLE(p)
          else if (bits === 16) x = b.readInt16LE(p) / 32768
          else if (bits === 24) x = (b.readIntLE(p, 3)) / 8388608
          else if (bits === 32) x = b.readInt32LE(p) / 2147483648
          else throw new Error(`${file}: unsupported ${bits}-bit format ${format}`)
          sum += x
        }
        out[f] = sum / channels
      }
      return { data: out, rate: fmt.rate }
    }
    o = body + size + (size & 1)
  }
  throw new Error(`${file}: no data chunk`)
}

const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
// SFZ key values may be MIDI numbers or note names (c4 = 60, c#4, db4).
export function parseKey(v) {
  if (v == null) return null
  const s = String(v).trim().toLowerCase()
  if (/^-?\d+$/.test(s)) return Number(s)
  const m = /^([a-g])([#b]?)(-?\d+)$/.exec(s)
  if (!m) return null
  return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12
}

// Minimal SFZ parser: <control> default_path, <global>/<master>/<group>
// inheritance, <region> opcodes, #define macros, comments. Opcode values may
// contain spaces (sample paths), so a value runs until the next "name=".
export function parseSfz(file) {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const defines = {}
  const expanded = text.replace(/#define\s+(\$\w+)\s+(\S+)/g, (_, k, v) => {
    defines[k] = v
    return ''
  }).replace(/\$\w+/g, (k) => defines[k] ?? k)
  const regions = []
  let defaultPath = ''
  let global = {}
  let master = {}
  let group = {}
  let current = null
  let section = null
  const tokens = expanded.split(/(<\w+>)/)
  for (const tok of tokens) {
    const h = /^<(\w+)>$/.exec(tok)
    if (h) {
      section = h[1]
      if (section === 'global') global = {}
      else if (section === 'master') { master = {}; group = {} }
      else if (section === 'group') group = {}
      else if (section === 'region') {
        current = { ...global, ...master, ...group }
        regions.push(current)
      }
      continue
    }
    const opcodes = {}
    const re = /([A-Za-z0-9_]+)=([\s\S]*?)(?=\s+[A-Za-z0-9_]+=|$)/g
    let m
    while ((m = re.exec(tok.trim()))) opcodes[m[1]] = m[2].trim()
    if (section === 'control') { if (opcodes.default_path) defaultPath = opcodes.default_path }
    else if (section === 'global') Object.assign(global, opcodes)
    else if (section === 'master') Object.assign(master, opcodes)
    else if (section === 'group') Object.assign(group, opcodes)
    else if (section === 'region' && current) Object.assign(current, opcodes)
  }
  const base = dirname(file)
  return regions.filter((r) => r.sample).map((r) => {
    const key = parseKey(r.key)
    const root = parseKey(r.pitch_keycenter) ?? key ?? 60
    return {
      sample: resolve(base, (defaultPath + r.sample).replace(/\\/g, '/')),
      root,
      lo: parseKey(r.lokey) ?? key ?? root,
      hi: parseKey(r.hikey) ?? key ?? root,
      velLo: Number(r.lovel ?? 1),
      velHi: Number(r.hivel ?? 127),
      tune: Number(r.tune ?? 0),
      seq: Number(r.seq_position ?? 1),
      trigger: r.trigger || 'attack',
      volume: Number(r.volume ?? 0),
    }
  })
}

export function resample(data, from, to) {
  if (from === to) return data
  const ratio = from / to
  const out = new Float32Array(Math.floor(data.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const p = i * ratio
    const k = p | 0
    const f = p - k
    out[i] = data[k] + ((k + 1 < data.length ? data[k + 1] : 0) - data[k]) * f
  }
  return out
}

// Index of the first sample louder than `threshold` x peak, minus a short pre-roll.
export function attackStart(data, rate, threshold = 0.004) {
  let peak = 0
  for (const x of data) peak = Math.max(peak, Math.abs(x))
  const t = peak * threshold
  for (let i = 0; i < data.length; i++) if (Math.abs(data[i]) > t) return Math.max(0, i - Math.round(0.002 * rate))
  return 0
}

export function rms(data, from = 0, to = data.length) {
  let s = 0
  for (let i = from; i < to; i++) s += data[i] * data[i]
  return Math.sqrt(s / Math.max(1, to - from))
}

// Bakes a seamless loop into a sustained note: the last `xfade` frames before
// loopEnd are cross-faded (equal power) with the frames before loopStart, so
// jumping from loopEnd back to loopStart continues the waveform smoothly.
// Returns { data, loopStart, loopEnd } with data trimmed just past loopEnd.
export function makeLoop(data, rate, { from = 0.45, to = 0.85, minStart = 0.35, xfadeSeconds = 0.15 } = {}) {
  const len = data.length
  let ls = Math.max(Math.round(minStart * rate), Math.round(from * len))
  let le = Math.round(to * len)
  if (le - ls < 0.3 * rate) return null
  // Snap both points to upward zero crossings for a cleaner seam.
  const snap = (i) => {
    for (let d = 0; d < 0.01 * rate; d++) {
      for (const j of [i + d, i - d]) if (j > 0 && j < len && data[j - 1] < 0 && data[j] >= 0) return j
    }
    return i
  }
  ls = snap(ls)
  le = snap(le)
  const x = Math.min(Math.round(xfadeSeconds * rate), Math.floor((le - ls) / 3), ls)
  const out = data.slice(0, le + 4)
  for (let i = 0; i < x; i++) {
    const t = (i + 1) / x
    const a = Math.cos(t * Math.PI * 0.5)
    const b = Math.sin(t * Math.PI * 0.5)
    out[le - x + i] = data[le - x + i] * a + data[ls - x + i] * b
  }
  // The guard frames after loopEnd repeat the loop start so interpolation reads continuous data.
  for (let i = 0; i < 4; i++) out[le + i] = data[ls + i]
  return { data: out, loopStart: ls, loopEnd: le }
}

// Encodes mono Float32 PCM at `rate` to Ogg Opus with ffmpeg.
export function encodeOpus(data, rate, outFile, bitrate = '64k') {
  const dir = mkdtempSync(join(tmpdir(), 'qualia-pack-'))
  try {
    const raw = join(dir, 'pcm.f32')
    writeFileSync(raw, Buffer.from(data.buffer, data.byteOffset, data.byteLength))
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', raw, '-c:a', 'libopus', '-b:a', bitrate, '-application', 'audio', '-vbr', 'on', outFile])
    if (r.status !== 0) throw new Error(`ffmpeg opus encode failed: ${r.stderr}`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
