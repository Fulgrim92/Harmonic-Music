// Feature benchmark (?bench=1, design card docs/design-cards/lean-colour.md).
// Steps through feature switches, holding each for a settle and a measuring
// time, then lets the automatic quality settle, and records frame intervals and, where the browser offers them, GPU
// pass times. Pure: fed intervals by main.js, no clock, no allocation per frame
// (fixed histograms, cleared in place at each step).

// Feature bits, shared with ?off= (main.js) and the sky shader (bits 1 and 2).
export const OFF_FIELD = 1
export const OFF_PLACE = 2
export const OFF_SCENERY = 4
export const OFF_STARS = 8
export const OFF_BEINGS = 16
export const OFF_GRADE = 32
export const OFF_MIRROR = 64
export const OFF_SMOOTH = 128
export const OFF_STYLE = 256
export const OFF_NAMES = ['field', 'place', 'scenery', 'stars', 'beings', 'grade', 'mirror', 'smooth', 'style']

export function parseOff(text) {
  let bits = 0
  if (!text) return 0
  for (const part of text.split(',')) {
    const i = OFF_NAMES.indexOf(part.trim())
    if (i >= 0) bits |= 1 << i
  }
  return bits
}

// full: with four-sample antialiasing instead of the edge smoothing.
export const BENCH_STEPS = [
  { name: 'all on', off: 0 },
  { name: 'no colour field', off: OFF_FIELD },
  { name: 'no place', off: OFF_PLACE },
  { name: 'no scenery', off: OFF_SCENERY },
  { name: 'no beings', off: OFF_BEINGS },
  { name: 'no reflections', off: OFF_MIRROR },
  { name: 'no style look', off: OFF_STYLE },
  { name: '4x antialiasing', off: 0, full: true },
]

const BIN_MS = 0.1
const BINS = 1000 // 0..100 ms; longer intervals land in the last bin
const BENCH_SPIKE_MS = 250
const BENCH_SLOW_MS = 20
// Results per step: frame p50, p95, share over 20 ms, frames, GPU field p50, GPU main p50, GPU samples, script p50.
export const BENCH_COLS = 8
const AUTO = BENCH_STEPS.length // the last row: the automatic quality, after the steps

// The steps run in several short rounds, so that a change in the music, the place
// or the phone's temperature touches all of them alike. Then the quality ladder
// is let go (main.js reads benchAuto) and the second half of that time is measured.
export function createBench({ settleMs = 600, measureMs = 1700, rounds = 3, autoMs = 24000 } = {}) {
  const rows = BENCH_STEPS.length + 1
  const hists = () => Array.from({ length: rows }, () => new Uint32Array(BINS))
  return {
    settleMs, measureMs, rounds, autoMs, step: 0, round: 0, t: 0, done: false,
    frameHist: hists(), fieldHist: hists(), mainHist: hists(), jsHist: hists(),
    frames: new Uint32Array(rows), slow: new Uint32Array(rows), gpuSamples: new Uint32Array(rows),
    results: new Float64Array(rows * BENCH_COLS),
  }
}

// The feature bits to apply this frame.
export function benchOff(b) {
  return b.done || b.step === AUTO ? 0 : BENCH_STEPS[b.step].off
}

export function benchFull(b) {
  return !b.done && b.step < AUTO && BENCH_STEPS[b.step].full === true
}

// True from the end of the steps on: the quality ladder may move.
export function benchAuto(b) {
  return b.done || b.step === AUTO
}

function binOf(ms) {
  return Math.min(BINS - 1, Math.max(0, Math.floor(ms / BIN_MS)))
}

// The q-quantile of a histogram, in ms (the bin's centre); -1 when empty.
export function histQuantile(hist, total, q) {
  if (total <= 0) return -1
  const want = Math.min(total - 1, Math.floor(q * total))
  let seen = 0
  for (let i = 0; i < hist.length; i++) {
    seen += hist[i]
    if (seen > want) return (i + 0.5) * BIN_MS
  }
  return (hist.length - 0.5) * BIN_MS
}

function benchResult(b, s) {
  const o = s * BENCH_COLS
  b.results[o] = histQuantile(b.frameHist[s], b.frames[s], 0.5)
  b.results[o + 1] = histQuantile(b.frameHist[s], b.frames[s], 0.95)
  b.results[o + 2] = b.frames[s] > 0 ? b.slow[s] / b.frames[s] : 0
  b.results[o + 3] = b.frames[s]
  b.results[o + 4] = histQuantile(b.fieldHist[s], b.gpuSamples[s], 0.5)
  b.results[o + 5] = histQuantile(b.mainHist[s], b.gpuSamples[s], 0.5)
  b.results[o + 6] = b.gpuSamples[s]
  b.results[o + 7] = histQuantile(b.jsHist[s], b.frames[s], 0.5)
}

// dtMs: this frame's interval. gpuFieldMs / gpuMainMs: a new GPU sample, or -1 if
// none arrived. jsMs: the script's own time in the last frame.
// Returns true when the benchmark has just finished.
export function updateBench(b, dtMs, gpuFieldMs = -1, gpuMainMs = -1, jsMs = 0) {
  if (b.done || !(dtMs > 0) || dtMs > BENCH_SPIKE_MS) return false
  const s = b.step
  const settle = s === AUTO ? b.autoMs / 2 : b.settleMs
  b.t += dtMs
  if (b.t <= settle) return false
  b.frameHist[s][binOf(dtMs)]++
  b.jsHist[s][binOf(jsMs)]++
  b.frames[s]++
  if (dtMs > BENCH_SLOW_MS) b.slow[s]++
  if (gpuMainMs >= 0) {
    b.fieldHist[s][binOf(gpuFieldMs)]++
    b.mainHist[s][binOf(gpuMainMs)]++
    b.gpuSamples[s]++
  }
  if (b.t < (s === AUTO ? b.autoMs : settle + b.measureMs)) return false
  benchResult(b, s)
  b.t = 0
  if (s === AUTO) {
    b.done = true
    return true
  }
  b.step++
  if (b.step === AUTO && ++b.round < b.rounds) b.step = 0
  return false
}

// Below the first histogram bin the value is only known to be under 0.1 ms.
function gpuMs(ms) {
  return ms < BIN_MS ? '<0.1' : ms.toFixed(2)
}

// The result table as text lines (for the diagnostics; allocates, so call it
// from the diagnostics refresh, not the frame loop).
export function benchLines(b) {
  const lines = []
  lines.push(b.done ? 'bench           done' : b.step === AUTO ? 'bench           finding the quality this device holds' : `bench           round ${b.round + 1}/${b.rounds}: ${BENCH_STEPS[b.step].name}`)
  lines.push('  step              frame p50   p95  >20ms   GPU field  GPU main  script')
  for (let s = 0; s <= AUTO; s++) {
    const o = s * BENCH_COLS
    const r = b.results
    if (r[o + 3] === 0) continue
    const gpu = r[o + 6] > 0 ? `${gpuMs(r[o + 4]).padStart(9)} ${gpuMs(r[o + 5]).padStart(9)}` : '      n/a       n/a'
    lines.push(`  ${(s === AUTO ? 'automatic' : BENCH_STEPS[s].name).padEnd(17)} ${r[o].toFixed(1).padStart(9)} ${r[o + 1].toFixed(1).padStart(5)} ${(r[o + 2] * 100).toFixed(0).padStart(5)}%  ${gpu} ${gpuMs(r[o + 7]).padStart(7)}`)
  }
  return lines
}
