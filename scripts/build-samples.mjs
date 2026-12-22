// Builds the recorded-orchestra pack from VSCO 2 Community Edition (CC0,
// Versilian Studios) into dist/samples/: manifest.json plus one mono Ogg Opus
// file per instrument. Development tooling (uses ffmpeg); see
// docs/design-cards/sampled-orchestra.md.
// Usage: npm run samples [-- --source .samples/VSCO-2-CE] [--bitrate 72k]
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs'
import { resolve, join, basename } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { ROOT } from './lib/build-html.mjs'
import { attackStart, rms, makeLoop, encodeOpus } from './lib/pack-tools.mjs'
import { ARTICULATIONS } from '../src/shared/ids.js'

const { values } = parseArgs({ options: { source: { type: 'string', default: resolve(ROOT, '.samples', 'VSCO-2-CE') }, bitrate: { type: 'string', default: '72k' } } })
const SRC = values.source
const OUT = resolve(ROOT, 'dist', 'samples')
const RATE = 48000 // Opus decodes at 48 kHz natively
const GAP = 4096
const STORE_RATE = 32000 // the engine keeps decoded samples as 16-bit at this rate // silent frames between zones so codec smearing never crosses notes

const art = (name) => ARTICULATIONS.indexOf(name)
// patch -> list of sources. kind: 'sustain' (looped), 'short', 'oneshot', 'unpitched'.
const MAP = {
  violins: [
    { dir: 'Strings/Violin Section/susVib', art: 'sustain', kind: 'sustain' },
    { dir: 'Strings/Violin Section/Spic', art: 'staccato', kind: 'short' },
    { dir: 'Strings/Violin Section/Pizz', art: 'pizzicato', kind: 'short' },
    { dir: 'Strings/Violin Section/Trem', art: 'tremolo', kind: 'sustain', layers: 1 },
  ],
  violas: [
    { dir: 'Strings/Viola Section/susvib', art: 'sustain', kind: 'sustain' },
    { dir: 'Strings/Viola Section/spic', art: 'staccato', kind: 'short' },
    { dir: 'Strings/Viola Section/pizz', art: 'pizzicato', kind: 'short' },
    { dir: 'Strings/Viola Section/trem', art: 'tremolo', kind: 'sustain', layers: 1 },
  ],
  cellos: [
    { dir: 'Strings/Cello Section/susvib', art: 'sustain', kind: 'sustain' },
    { dir: 'Strings/Cello Section/spic', art: 'staccato', kind: 'short' },
    { dir: 'Strings/Cello Section/pizzT', art: 'pizzicato', kind: 'short' },
    { dir: 'Strings/Cello Section/trem', art: 'tremolo', kind: 'sustain', layers: 1 },
  ],
  contrabasses: [
    { dir: 'Strings/Solo Contrabass/SusVib', art: 'sustain', kind: 'sustain' },
    { dir: 'Strings/Solo Contrabass/Spic', art: 'staccato', kind: 'short' },
    { dir: 'Strings/Solo Contrabass/Pizz', art: 'pizzicato', kind: 'short' },
    { dir: 'Strings/Solo Contrabass/Trem', art: 'tremolo', kind: 'sustain', layers: 1 },
  ],
  strings_pizz: [
    { dir: 'Strings/Cello Section/pizzT', art: 'sustain', kind: 'short', maxPitch: 59 },
    { dir: 'Strings/Violin Section/Pizz', art: 'sustain', kind: 'short', minPitch: 60 },
  ],
  flute: [
    { dir: 'Woodwinds/Flute/susvib', art: 'sustain', kind: 'sustain' },
    { dir: 'Woodwinds/Flute/stac', art: 'staccato', kind: 'short' },
  ],
  oboe: [
    { dir: 'Woodwinds/Oboe/Vib', art: 'sustain', kind: 'sustain' },
    { dir: 'Woodwinds/Oboe/Stacc', art: 'staccato', kind: 'short' },
  ],
  clarinet: [
    { dir: 'Woodwinds/Clarinet/susLong', art: 'sustain', kind: 'sustain' },
    { dir: 'Woodwinds/Clarinet/stac', art: 'staccato', kind: 'short' },
  ],
  horn: [
    { dir: 'Brass/F Horn/sus', art: 'sustain', kind: 'sustain' },
    { dir: 'Brass/F Horn/stac', art: 'staccato', kind: 'short' },
  ],
  trumpet: [
    { dir: 'Brass/Trumpet/sus', art: 'sustain', kind: 'sustain' },
    { dir: 'Brass/Trumpet/stac', art: 'staccato', kind: 'short' },
  ],
  trombone: [
    { dir: 'Brass/Tenor Trombone/sus', art: 'sustain', kind: 'sustain' },
    { dir: 'Brass/Tenor Trombone/stac', art: 'staccato', kind: 'short' },
  ],
  // Brass band: euphonium from the lyrical vibrato trombone, basses from the tuba.
  euphonium: [
    { dir: 'Brass/Tenor Trombone/vib', art: 'sustain', kind: 'sustain' },
    { dir: 'Brass/Tenor Trombone/stac', art: 'staccato', kind: 'short' },
  ],
  tuba: [
    { dir: 'Brass/Tuba/sus', art: 'sustain', kind: 'sustain' },
    { dir: 'Brass/Tuba/stac', art: 'staccato', kind: 'short' },
  ],
  harp: [{ dir: 'Strings/Harp', art: 'sustain', kind: 'oneshot' }],
  // Timpani file names carry no pitch: each drum's tuning is measured across its takes.
  timpani: [{ dir: 'Percussion/Timpani', art: 'sustain', kind: 'oneshot', match: /_Hit_/, pitch: 'drum', layers: 2, maxSeconds: 3 }],
  // Glockenspiel files are named an octave below what they sound (measured: "C5" rings at C6).
  glockenspiel: [{ dir: 'Percussion/Glock', art: 'sustain', kind: 'oneshot', pitch: 'name+12' }],
  // Piano file names are indexes into the library's MappingChart.txt.
  glass_piano: [{ dir: 'Keys/Upright Piano', art: 'sustain', kind: 'oneshot', match: /^Player_dyn[13]_rr1_/, pitch: 'chart', layers: 2, maxSeconds: 4 }],
  cymbal: [
    { dir: 'Percussion', art: 'sustain', kind: 'unpitched', match: /^cymbal-crash1_(pp|ff)_rr1/ },
    { dir: 'Percussion', art: 'tremolo', kind: 'unpitched', match: /^susCymb1-bow/ },
  ],
  bass_drum: [{ dir: 'Percussion', art: 'sustain', kind: 'unpitched', match: /^BDrumNewhit_v[25]_rr1/ }],
}
// Patches that reuse another instrument's recordings (no extra memory).
const ALIASES = { cornet: 'trumpet', flugelhorn: 'horn' }
const MAX_SECONDS = { sustain: 2.8, short: 0.9, oneshot: 3.5, unpitched: 4 }
// Loudness layers kept per note: sustained notes keep soft and loud; short notes keep the loud one.
const LAYERS = { sustain: 2, short: 1, oneshot: 1, unpitched: 2 }

function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), 'pipe:1'], { maxBuffer: 1 << 30 })
  if (r.status !== 0) throw new Error(`ffmpeg could not decode ${file}: ${r.stderr}`)
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 4).slice()
}

// YIN fundamental estimate (Hz) on a window starting at `at`; 0 if unvoiced.
function yin(x, at, W = 2048, fmin = 28, fmax = 2400, threshold = 0.15) {
  const tauMax = Math.min(Math.floor(RATE / fmin), x.length - at - W - 1)
  const tauMin = Math.floor(RATE / fmax)
  if (tauMax <= tauMin) return 0
  const d = new Float64Array(tauMax + 1)
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0
    for (let i = 0; i < W; i++) {
      const v = x[at + i] - x[at + i + tau]
      s += v * v
    }
    d[tau] = s
  }
  let run = 0
  for (let tau = 1; tau <= tauMax; tau++) {
    run += d[tau]
    const cmnd = (d[tau] * tau) / (run || 1)
    if (tau >= tauMin && cmnd < threshold) {
      while (tau + 1 <= tauMax && d[tau + 1] < d[tau]) tau++
      const a = d[tau - 1]
      const b = d[tau]
      const c = tau + 1 <= tauMax ? d[tau + 1] : b
      const shift = (a - c) / (2 * (a - 2 * b + c) || 1)
      return RATE / (tau + shift)
    }
  }
  return 0
}

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
// Note name in the file name, if any: returns candidates for both octave conventions.
function nameCandidates(file) {
  const m = /[_ -]([A-G])(#|b)?(-?\d)(?=[_ .-])/.exec(basename(file))
  if (!m) return []
  const pc = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
  const o = Number(m[3])
  return [(o + 1) * 12 + pc, (o + 2) * 12 + pc]
}

function readChart(dir) {
  const file = resolve(SRC, dir, 'MappingChart.txt')
  const map = new Map()
  if (!existsSync(file)) return map
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^(\d+)=(\d+)$/.exec(line.trim())
    if (m) map.set(Number(m[1]), Number(m[2]))
  }
  return map
}

// Gives every take a root note. Name-based pitches are checked against the
// audio; files whose pitch cannot be heard follow the octave convention the
// rest of their folder uses. Timpani are measured per drum; the piano uses its chart.
function assignPitches(src, raw) {
  if (src.kind === 'unpitched') return raw.map((x) => ({ ...x, root: 60 }))
  const detect = (x, relaxed) => {
    const at = Math.min(Math.round((relaxed ? 0.08 : 0.25) * RATE), Math.max(0, x.data.length - 6000))
    const f0 = yin(x.data, at, 2048, relaxed ? 40 : 28, 2400, relaxed ? 0.3 : 0.15)
    return f0 > 0 ? 69 + 12 * Math.log2(f0 / 440) : null
  }
  if (src.pitch === 'name+12') {
    return raw.map((x) => {
      const c = nameCandidates(x.file)
      return c.length ? { ...x, root: c[0] + 12 } : null
    }).filter(Boolean)
  }
  if (src.pitch === 'chart') {
    const chart = readChart(src.dir)
    return raw.map((x) => {
      const m = /_(\d{3})\.wav$/i.exec(basename(x.file))
      return m && chart.has(Number(m[1])) ? { ...x, root: chart.get(Number(m[1])) } : null
    }).filter(Boolean)
  }
  // These roots are only rough; the loader corrects them (TIMPANI_PITCH in
  // src/audio/sample-loader.js). Change both together.
  if (src.pitch === 'drum') {
    const drums = new Map()
    for (const x of raw) {
      const d = (/Timpani(\d)/.exec(basename(x.file)) || [0, 0])[1]
      if (!drums.has(d)) drums.set(d, [])
      drums.get(d).push(x)
    }
    const out = []
    const fallback = [40, 43, 46, 50, 53]
    for (const [d, takes] of [...drums].sort((a, b) => a[0] - b[0])) {
      const ests = takes.map((x) => detect(x, true)).filter((v) => v != null)
      let root = ests.length ? Math.round(ests.sort((a, b) => a - b)[Math.floor(ests.length / 2)]) : fallback[(Number(d) - 1) % 5]
      while (root < 38) root += 12 // timpani sound between D2 and C4
      while (root > 60) root -= 12
      for (const x of takes) out.push({ ...x, root })
    }
    return out
  }
  const results = raw.map((x) => {
    const cands = nameCandidates(x.file)
    const detected = detect(x, false)
    let idx = -1
    if (cands.length && detected != null) idx = Math.abs(cands[1] - detected) < Math.abs(cands[0] - detected) ? 1 : 0
    return { x, cands, detected, idx }
  })
  const votes = [0, 0]
  for (const r of results) if (r.idx >= 0) votes[r.idx]++
  const convention = votes[1] > votes[0] ? 1 : 0
  const out = []
  for (const r of results) {
    let root
    if (r.cands.length) root = r.cands[r.idx >= 0 ? r.idx : convention]
    else if (r.detected != null) root = Math.round(r.detected)
    else {
      console.warn(`  ${basename(r.x.file)}: no pitch in name or audio, skipped`)
      continue
    }
    if ((src.minPitch && root < src.minPitch) || (src.maxPitch && root > src.maxPitch)) continue
    out.push({ ...r.x, root })
  }
  return out
}

function layerOf(file) {
  const b = basename(file)
  const v = /_v(\d)/.exec(b) || /dyn(\d)/.exec(b)
  if (v) return Number(v[1])
  const named = { ppp: 1, pp: 2, p: 3, mp: 4, mf: 5, f: 6, ff: 7, fff: 8 }
  const n = /_(ppp|pp|p|mp|mf|f|ff|fff)(?=[_.])/.exec(b)
  return n ? named[n[1]] : 1
}

function isFirstRoundRobin(file) {
  const b = basename(file)
  if (/_rr(\d)/.test(b)) return /_rr1/.test(b)
  if (/_(\d)\.wav$/i.test(b) && /_v\d_\d\.wav$/i.test(b)) return /_1\.wav$/i.test(b)
  return true
}

function listWavs(dir, match) {
  const full = resolve(SRC, dir)
  if (!existsSync(full)) {
    console.warn(`  missing folder ${dir}`)
    return []
  }
  return readdirSync(full)
    .filter((f) => /\.wav$/i.test(f) && statSync(join(full, f)).isFile() && (!match || match.test(f)))
    .map((f) => join(full, f))
}

function buildPatch(patch, sources) {
  const zones = []
  for (const src of sources) {
    const files = listWavs(src.dir, src.match).filter(isFirstRoundRobin)
    const raw = []
    for (const file of files) {
      let data = decode(file)
      data = data.subarray(attackStart(data, RATE))
      raw.push({ file, data, layer: layerOf(file) })
    }
    const items = assignPitches(src, raw)
    // Per note, keep the softest and loudest take (or only the loudest), so notes
    // recorded at a single dynamic are never dropped.
    const want = src.layers || LAYERS[src.kind]
    const byRoot = new Map()
    for (const x of items) {
      if (!byRoot.has(x.root)) byRoot.set(x.root, [])
      byRoot.get(x.root).push(x)
    }
    const chosen = []
    for (const takes of byRoot.values()) {
      takes.sort((a, b) => a.layer - b.layer)
      const loud = takes[takes.length - 1]
      loud.loud = true
      if (want > 1 && takes.length > 1) {
        takes[0].loud = false
        chosen.push(takes[0])
      }
      chosen.push(loud)
    }
    const keep = [...new Set(chosen.map((x) => (x.loud ? 1 : 0)))]
    const roots = [...new Set(chosen.map((x) => x.root))].sort((a, b) => a - b)
    // Level matching: within a layer, every note to the layer's median level.
    const level = (x) => {
      const n = Math.min(x.data.length, Math.round(1.0 * RATE))
      return src.kind === 'sustain' ? rms(x.data, Math.round(0.1 * RATE), Math.max(Math.round(0.1 * RATE) + 1, n)) : rms(x.data, 0, Math.min(n, Math.round(0.3 * RATE)))
    }
    const medianOf = (arr) => arr.slice().sort((a, b) => a - b)[Math.floor(arr.length / 2)] || 1
    const layerMedian = new Map(keep.map((l) => [l, medianOf(chosen.filter((x) => (x.loud ? 1 : 0) === l).map(level))]))
    for (const x of chosen) {
      const ri = roots.indexOf(x.root)
      const lo = src.kind === 'unpitched' ? 0 : ri === 0 ? 0 : Math.floor((roots[ri - 1] + x.root) / 2) + 1
      const hi = src.kind === 'unpitched' ? 127 : ri === roots.length - 1 ? 127 : Math.floor((x.root + roots[ri + 1]) / 2)
      const twoLayers = byRoot.get(x.root).length > 1 && want > 1
      let data = x.data.slice(0, Math.round((src.maxSeconds || MAX_SECONDS[src.kind]) * RATE))
      let loopStart = -1
      let loopEnd = -1
      if (src.kind === 'sustain') {
        const loop = makeLoop(data, RATE)
        if (loop) {
          data = loop.data
          loopStart = loop.loopStart
          loopEnd = loop.loopEnd
        }
      }
      if (loopStart < 0) {
        // One-shots end with a short fade instead of a cut.
        const fade = Math.min(Math.round(0.25 * RATE), Math.floor(data.length / 4))
        for (let i = 0; i < fade; i++) data[data.length - fade + i] *= 1 - i / fade
      }
      let peak = 1e-9
      for (const v of data) peak = Math.max(peak, Math.abs(v))
      const norm = 0.98 / peak
      for (let i = 0; i < data.length; i++) data[i] *= norm
      // Soft takes keep their timbre but sit 6 dB under the loud layer (natural pp
      // recordings are often 12-15 dB lower, too quiet once the engine shapes dynamics).
      const layerTarget = x.loud || !layerMedian.has(1) ? layerMedian.get(x.loud ? 1 : 0) : 0.5 * layerMedian.get(1)
      const match = layerTarget / Math.max(1e-6, level(x))
      zones.push({
        root: src.kind === 'unpitched' ? -1 : x.root, lo, hi,
        velLo: twoLayers ? (x.loud ? 81 : 1) : 1, velHi: twoLayers ? (x.loud ? 127 : 80) : 127,
        data, loopStart, loopEnd, art: art(src.art),
        gain: Math.min(8, Math.max(0.05, match / norm)),
        source: basename(x.file),
      })
    }
    console.log(`  ${patch} ${src.art.padEnd(9)} ${chosen.length} takes (${roots.length} pitches${roots.length ? `, ${roots[0]}–${roots[roots.length - 1]}` : ''})`)
  }
  return zones
}

if (!existsSync(SRC)) {
  console.error(`Sample source not found: ${SRC}\nDownload VSCO 2 CE (CC0) first, e.g. git clone --depth 1 https://github.com/sgossner/VSCO-2-CE.git .samples/VSCO-2-CE`)
  process.exit(1)
}
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const manifest = {
  version: 1,
  source: 'VSCO 2 Community Edition by Versilian Studios, CC0 1.0 (public domain). https://versilian-studios.com/vsco-community/',
  sampleRate: RATE,
  instruments: {},
}
let totalBytes = 0
const alignment = []
let totalFrames = 0
for (const [patch, sources] of Object.entries(MAP)) {
  const zones = buildPatch(patch, sources)
  if (!zones.length) continue
  // Normalize the instrument so its loud layer sits at a common level.
  const loudGains = zones.filter((z) => z.velHi === 127).map((z) => z.gain).sort((a, b) => a - b)
  const ref = loudGains[Math.floor(loudGains.length / 2)] || 1
  let frames = GAP
  for (const z of zones) frames += z.data.length + GAP
  const pcm = new Float32Array(frames)
  let at = GAP
  const out = []
  for (const z of zones) {
    pcm.set(z.data, at)
    out.push({ root: z.root, lo: z.lo, hi: z.hi, velLo: z.velLo, velHi: z.velHi, start: at, length: z.data.length, loopStart: z.loopStart, loopEnd: z.loopEnd, gain: Math.round((z.gain / ref) * 1000) / 1000, art: z.art })
    at += z.data.length + GAP
  }
  const file = `${patch}.opus`
  encodeOpus(pcm, RATE, resolve(OUT, file), values.bitrate)
  const bytes = statSync(resolve(OUT, file)).size
  // Alignment check: decode what was written and correlate each zone's opening
  // with the original at zero lag and at small offsets. Lossy coding must not move notes.
  const back = decode(resolve(OUT, file))
  let worst = 1
  let worstShift = 0
  for (const z of out) {
    const n = Math.min(4096, z.length)
    const corrAt = (lag) => {
      let xy = 0
      let xx = 0
      let yy = 0
      for (let i = 0; i < n; i++) {
        const x = pcm[z.start + i]
        const y = back[z.start + i + lag] || 0
        xy += x * y
        xx += x * x
        yy += y * y
      }
      return xy / Math.sqrt(xx * yy || 1)
    }
    const c0 = corrAt(0)
    let bestLag = 0
    let best = c0
    for (const lag of [-64, -16, -4, -1, 1, 4, 16, 64]) {
      const c = corrAt(lag)
      if (c > best) { best = c; bestLag = lag }
    }
    if (c0 < worst) { worst = c0; worstShift = bestLag }
  }
  alignment.push([patch, worst, worstShift])
  totalBytes += bytes
  totalFrames += frames
  manifest.instruments[patch] = { file, frames, zones: out }
  console.log(`  -> ${file} ${(bytes / 1048576).toFixed(2)} MB, ${(frames / RATE).toFixed(1)} s`)
}
for (const [alias, from] of Object.entries(ALIASES)) if (manifest.instruments[from]) manifest.instruments[alias] = { alias: from }
writeFileSync(resolve(OUT, 'manifest.json'), JSON.stringify(manifest))
const bad = alignment.filter(([, c, lag]) => c < 0.9 || lag !== 0)
console.log(`Alignment after Opus round trip: worst zero-lag correlation ${Math.min(...alignment.map((x) => x[1])).toFixed(3)}${bad.length ? `; CHECK ${bad.map(([p, c, lag]) => `${p} ${c.toFixed(2)} best lag ${lag}`).join(', ')}` : ', every zone aligned'}`)
writeFileSync(resolve(OUT, 'ATTRIBUTION.txt'), 'Instrument samples: VSCO 2 Community Edition by Versilian Studios (Sam Gossner), released under CC0 1.0 Universal (public domain dedication).\nhttps://versilian-studios.com/vsco-community/ - https://github.com/sgossner/VSCO-2-CE\nTrimmed, level-matched, looped and Opus-encoded for QUALIA by scripts/build-samples.mjs.\n')
console.log(`Pack: ${Object.keys(manifest.instruments).length} instruments, ${(totalBytes / 1048576).toFixed(2)} MB on disk (Opus ${values.bitrate}), ${(totalFrames / RATE).toFixed(0)} s of audio = ${((totalFrames / RATE) * STORE_RATE * 2 / 1048576).toFixed(1)} MB in memory (16-bit at ${STORE_RATE} Hz)`)
