// Feature benchmark (?bench=1, design card docs/design-cards/lean-colour.md).
// Steps through feature switches, holding each for a settle and a measuring
// time, and records frame intervals and, where the browser offers them, GPU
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
export const OFF_NAMES = ['field', 'place', 'scenery', 'stars', 'beings', 'grade', 'mirror', 'smooth']

export function parseOff(text) {
  let bits = 0
  if (!text) return 0
  for (const part of text.split(',')) {
    const i = OFF_NAMES.indexOf(part.trim())
    if (i >= 0) bits |= 1 << i
  }
  return bits
}

export const BENCH_STEPS = [
  { name: 'all on', off: 0 },
  { name: 'no colour field', off: OFF_FIELD },
  { name: 'no place', off: OFF_PLACE },
  { name: 'no scenery', off: OFF_SCENERY },
  { name: 'no stars', off: OFF_STARS },
  { name: 'no beings', off: OFF_BEINGS },
  { name: 'no reflections', off: OFF_MIRROR },
  { name: 'no smoothing', off: OFF_SMOOTH },
  { name: 'all on (again)', off: 0 },
]

const BIN_MS = 0.1
const BINS = 1000 // 0..100 ms; longer intervals land in the last bin
const BENCH_SPIKE_MS = 250
const BENCH_SLOW_MS = 20
// Results per step: frame p50, p95, share over 20 ms, frames, GPU field p50, GPU main p50, GPU samples.
export const BENCH_COLS = 7

export function createBench({ settleMs = 2000, measureMs = 4000 } = {}) {
  return {
    settleMs, measureMs, step: 0, t: 0, done: false,
    frameHist: new Uint32Array(BINS), fieldHist: new Uint32Array(BINS), mainHist: new Uint32Array(BINS),
    frames: 0, slow: 0, gpuSamples: 0,
    results: new Float64Array(BENCH_STEPS.length * BENCH_COLS),
  }
}

// The feature bits to apply this frame.
export function benchOff(b) {
  return b.done ? 0 : BENCH_STEPS[b.step].off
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

// dtMs: this frame's interval. gpuFieldMs / gpuMainMs: a new GPU sample, or -1 if none arrived.
// Returns true when the benchmark has just finished.
export function updateBench(b, dtMs, gpuFieldMs = -1, gpuMainMs = -1) {
  if (b.done || !(dtMs > 0) || dtMs > BENCH_SPIKE_MS) return false
  b.t += dtMs
  if (b.t <= b.settleMs) return false
  b.frameHist[binOf(dtMs)]++
  b.frames++
  if (dtMs > BENCH_SLOW_MS) b.slow++
  if (gpuMainMs >= 0) {
    b.fieldHist[binOf(gpuFieldMs)]++
    b.mainHist[binOf(gpuMainMs)]++
    b.gpuSamples++
  }
  if (b.t < b.settleMs + b.measureMs) return false
  const o = b.step * BENCH_COLS
  b.results[o] = histQuantile(b.frameHist, b.frames, 0.5)
  b.results[o + 1] = histQuantile(b.frameHist, b.frames, 0.95)
  b.results[o + 2] = b.frames > 0 ? b.slow / b.frames : 0
  b.results[o + 3] = b.frames
  b.results[o + 4] = histQuantile(b.fieldHist, b.gpuSamples, 0.5)
  b.results[o + 5] = histQuantile(b.mainHist, b.gpuSamples, 0.5)
  b.results[o + 6] = b.gpuSamples
  b.frameHist.fill(0)
  b.fieldHist.fill(0)
  b.mainHist.fill(0)
  b.frames = 0
  b.slow = 0
  b.gpuSamples = 0
  b.t = 0
  b.step++
  if (b.step < BENCH_STEPS.length) return false
  b.done = true
  b.step = BENCH_STEPS.length - 1
  return true
}

// Below the first histogram bin the value is only known to be under 0.1 ms.
function gpuMs(ms) {
  return ms < BIN_MS ? '<0.1' : ms.toFixed(2)
}

// The result table as text lines (for the diagnostics; allocates, so call it
// from the diagnostics refresh, not the frame loop).
export function benchLines(b) {
  const lines = []
  const doneSteps = b.done ? BENCH_STEPS.length : b.step
  lines.push(b.done ? 'bench           done' : `bench           step ${b.step + 1}/${BENCH_STEPS.length}: ${BENCH_STEPS[b.step].name}`)
  lines.push('  step              frame p50   p95  >20ms   GPU field  GPU main')
  for (let s = 0; s < doneSteps; s++) {
    const o = s * BENCH_COLS
    const r = b.results
    const gpu = r[o + 6] > 0 ? `${gpuMs(r[o + 4]).padStart(9)} ${gpuMs(r[o + 5]).padStart(9)}` : '      n/a       n/a'
    lines.push(`  ${BENCH_STEPS[s].name.padEnd(17)} ${r[o].toFixed(1).padStart(9)} ${r[o + 1].toFixed(1).padStart(5)} ${(r[o + 2] * 100).toFixed(0).padStart(5)}%  ${gpu}`)
  }
  return lines
}
