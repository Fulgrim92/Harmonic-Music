import { runSteps } from '../shared/steps.js'
import { createRng, rngNext } from '../music/rng.js'
import { PATCHES, ZONE_STRIDE, SMITH_ROOT } from '../shared/ids.js'
import { SMITH_RECIPES } from './smith-recipes.js'

// The Sound Smith's synthesis (Equilibrium Eternal, scripts/sfx/smith.py), in
// the game: renders a layered effect from a recipe once, at startup, into a
// buffer that the engine's sampler plays like a recorded instrument. Nothing
// is downloaded, and until a sound is ready its patch plays as an ordinary
// synthesized one. Pure and deterministic: same recipe, same samples.

export const SMITH_RATE = 32000
// The sampler fades every note in over 3 ms; this much silence first keeps the
// edge of a strike out of that fade.
const SMITH_LEAD_IN = 0.003
const TAU = 2 * Math.PI

function smithSeed(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

const smithRange = (rng, lo, hi) => lo + (hi - lo) * rngNext(rng)

function smithPeak(x) {
  let p = 1e-9
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]))
  return p
}

function smithUnit(x) {
  const g = 1 / smithPeak(x)
  for (let i = 0; i < x.length; i++) x[i] *= g
  return x
}

function smithNoise(n, rng) {
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = rngNext(rng) * 2 - 1
  return x
}

// A value, or a list spread evenly over the sound (interpolated in octaves).
function smithEdge(e, p) {
  if (!Array.isArray(e)) return e
  const q = p * (e.length - 1)
  const k = Math.min(e.length - 2, Math.floor(q))
  return e[k] * Math.pow(e[k + 1] / e[k], q - k)
}

// One causal two-pole Butterworth edge, in place, so a transient keeps its
// front. The cutoff may move; it is updated every 32 samples.
function smithFilter(x, edge, high) {
  let s1 = 0
  let s2 = 0
  let a1 = 0
  let a2 = 0
  let a3 = 0
  const k = Math.SQRT2
  for (let i = 0; i < x.length; i++) {
    if (i % 32 === 0) {
      const g = Math.tan((Math.PI * Math.min(smithEdge(edge, i / x.length), 0.47 * SMITH_RATE)) / SMITH_RATE)
      a1 = 1 / (1 + g * (g + k))
      a2 = g * a1
      a3 = g * a2
    }
    const v3 = x[i] - s2
    const v1 = a1 * s1 + a2 * v3
    const v2 = s2 + a2 * s1 + a3 * v3
    s1 = 2 * v1 - s1
    s2 = 2 * v2 - s2
    x[i] = high ? x[i] - k * v1 - v2 : v2
  }
  return x
}

const smithBand = (x, lo, hi) => smithFilter(smithFilter(x, lo, true), hi, false)

// ---------- Sources, one per `kind` ----------

const smithFrames = (l) => Math.round(((l.attack || 0.001) + (l.hold || 0) + l.decay) * SMITH_RATE)

const SMITH_KINDS = {
  // A tone falling (or rising) from hz to `to`.
  sine(l) {
    const x = new Float32Array(smithFrames(l))
    let phase = 0
    for (let i = 0; i < x.length; i++) {
      phase += (l.to + (l.hz - l.to) * Math.exp(-i / (SMITH_RATE * (l.slide || 0.03)))) / SMITH_RATE
      x[i] = Math.sin(TAU * phase)
    }
    return x
  },
  noise(l, rng) {
    const x = smithNoise(smithFrames(l), rng)
    if (l.color === 'brown') for (let i = 1; i < x.length; i++) x[i] += 0.995 * x[i - 1]
    return smithBand(x, l.lo, l.hi)
  },
  // A struck thing: partials at a material's ratios, higher ones fading faster.
  modal(l, rng) {
    const x = new Float32Array(Math.round(l.decay * SMITH_RATE))
    for (const r of l.ratios) {
      const w = (TAU * l.hz * r) / SMITH_RATE
      if (w > 0.9 * Math.PI) continue
      const phase = smithRange(rng, 0, TAU)
      const amp = Math.pow(r, -l.soft)
      const fall = -6.9078 / (l.decay * Math.pow(r, -(l.damp ?? 0.6)) * SMITH_RATE)
      for (let i = 0; i < x.length; i++) x[i] += amp * Math.exp(fall * i) * Math.sin(w * i + phase)
    }
    return x
  },
  // Many small events, dense at first, then fewer and quieter.
  grains(l, rng) {
    const x = new Float32Array(Math.round((l.spread + 0.25) * SMITH_RATE))
    for (let k = 0; k < l.count; k++) {
      const at = Math.pow(rngNext(rng), l.skew)
      const f = l.lo * Math.pow(l.hi / l.lo, rngNext(rng))
      const d = smithRange(rng, 0.4, 1.5) * l.ring * (1 + at)
      const g = smithBand(smithNoise(Math.round(d * SMITH_RATE), rng), f * 0.6, f * 1.7)
      const v = (1 - 0.8 * at) * Math.pow(smithRange(rng, 0.15, 1), 1.5)
      const from = Math.round(at * l.spread * SMITH_RATE)
      for (let i = 0; i < g.length && from + i < x.length; i++) x[from + i] += g[i] * v * Math.exp((-6.9078 * i) / (d * SMITH_RATE))
    }
    return x
  },
  // Electricity: ragged discharges at a rate that jumps about.
  arc(l, rng) {
    const x = new Float32Array(smithFrames(l))
    let i = 0
    while (i < x.length) {
      const burst = Math.round(smithRange(rng, 0.012, 0.06) * SMITH_RATE)
      const rate = l.hz * [1, 1, 1.5, 2, 3][Math.floor(rngNext(rng) * 5)]
      const gain = smithRange(rng, 0.25, 1)
      for (let j = i; j < Math.min(i + burst, x.length);) {
        const m = Math.round(smithRange(rng, 0.0008, 0.003) * SMITH_RATE)
        const v = gain * smithRange(rng, 0.5, 1)
        for (let q = 0; q < m && j + q < x.length; q++) x[j + q] += (rngNext(rng) * 2 - 1) * (1 - q / m) * (1 - q / m) * v
        j += Math.max(8, Math.round((SMITH_RATE / rate) * smithRange(rng, 0.85, 1.15)))
      }
      i += burst + Math.round(-Math.log(1 - rngNext(rng)) * l.gap * SMITH_RATE)
    }
    return smithBand(x, l.lo, l.hi)
  },
  // A few very steep shocks: the crack of a whip.
  tear(l, rng) {
    const x = new Float32Array(Math.round(l.decay * SMITH_RATE))
    for (let k = 0; k < l.count; k++) {
      const from = k === 0 ? 0 : Math.round(Math.pow(rngNext(rng), 2) * l.spread * SMITH_RATE)
      const m = Math.round(smithRange(rng, 0.0006, 0.0022) * SMITH_RATE)
      const v = k === 0 ? 1 : smithRange(rng, 0.2, 0.8)
      for (let i = 0; i < m && from + i < x.length; i++) x[from + i] += v * (1 - (2 * i) / (m - 1))
    }
    const air = smithBand(smithNoise(x.length, rng), 900, 14000)
    let env = 0
    for (let i = 0; i < x.length; i++) {
      env = 0.98 * env + 0.02 * Math.abs(x[i])
      x[i] += 3 * air[i] * env
    }
    return x
  },
}

// ---------- The mix ----------

const SMITH_SHAPED = ['sine', 'noise', 'arc']

function smithLayer(l, rng) {
  const x = smithUnit(SMITH_KINDS[l.kind](l, rng))
  const n = x.length
  const attack = l.attack || 0.001
  if (SMITH_SHAPED.includes(l.kind)) {
    for (let i = 0; i < n; i++) {
      const t = i / SMITH_RATE
      x[i] *= Math.pow(Math.min(1, t / attack), l.curve || 2) * Math.exp((-6.9078 * Math.max(0, t - attack - (l.hold || 0))) / l.decay)
    }
  }
  if (l.flutter) {
    // Slow random movement around 1: what makes air and leaves breathe.
    const pts = new Float32Array(Math.max(4, Math.floor((n / SMITH_RATE) * l.flutter[0]) + 3))
    for (let i = 0; i < pts.length; i++) pts[i] = rngNext(rng) * 2 - 1
    for (let i = 0; i < n; i++) {
      const p = (i / n) * (pts.length - 1)
      const k = Math.floor(p)
      x[i] *= Math.max(0, 1 + l.flutter[1] * (pts[k] + (pts[k + 1] - pts[k]) * (p - k)))
    }
  }
  smithUnit(x)
  if (l.drive) {
    // Warmth: lets a small speaker hear a low body.
    const k = 1 + 6 * l.drive
    const bias = 0.15 * l.drive
    for (let i = 0; i < n; i++) x[i] = Math.tanh(k * x[i] + bias) - Math.tanh(bias)
    smithUnit(x)
  }
  const fade = Math.min(n, Math.round(0.005 * SMITH_RATE))
  for (let i = 0; i < fade; i++) x[n - 1 - i] *= i / fade
  const g = Math.pow(10, l.db / 20)
  for (let i = 0; i < n; i++) x[i] *= g
  return x
}

// Renders one sound, peak 0.89. Each layer draws from its own random stream,
// so changing one leaves the others as they were.
export function smithRender(name, take) {
  return runSteps(smithSteps(name, take))
}

function* smithSteps(name, take = SMITH_RECIPES[name].take || 0) {
  const r = SMITH_RECIPES[name]
  const out = new Float32Array(Math.round(r.length * SMITH_RATE))
  for (const l of r.layers) {
    const x = smithLayer(l, createRng(smithSeed(`${name}/${l.role}/${take}`)))
    const from = Math.round((l.at || 0) * SMITH_RATE)
    for (let i = 0; i < x.length && from + i < out.length; i++) out[from + i] += x[i]
    yield
  }
  smithFilter(out, 28, true)
  yield
  const n = Math.round(Math.min(0.12, r.length * 0.25) * SMITH_RATE)
  for (let i = 0; i < n; i++) out[out.length - n + i] *= 0.5 + 0.5 * Math.cos((Math.PI * i) / (n - 1))
  // Layers glued as tape does it: only the tip of the peak bends.
  const k = r.glue / smithPeak(out)
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(k * out[i])
  smithUnit(out)
  for (let i = 0; i < out.length; i++) out[i] *= 0.89
  return out
}

export const SMITH_NAMES = Object.keys(SMITH_RECIPES)

// The same sound as the engine's setSamples wants it: 16-bit, one zone.
export function smithSample(name) {
  return smithPack(name, smithRender(name))
}

function smithPack(name, x) {
  const start = 4 + Math.ceil(SMITH_LEAD_IN * SMITH_RATE)
  const data = new Int16Array(start + x.length + 4)
  for (let i = 0; i < x.length; i++) data[start + i] = Math.round(x[i] * 32767)
  const zones = new Float64Array(ZONE_STRIDE)
  zones.set([SMITH_ROOT, 0, 127, 1, 127, 4, start - 4 + x.length, -1, -1, 1, 0])
  return { patch: PATCHES.indexOf(name), data, zones, rate: SMITH_RATE }
}

// Browser: renders one layer of one sound at a time between other work, and hands each to
// the worklet as soon as it is ready.
export function smithInstall(port, later = (f) => setTimeout(f, 30)) {
  let k = 0
  let work = null
  const next = () => {
    if (work === null) {
      if (k === SMITH_NAMES.length) return
      work = smithSteps(SMITH_NAMES[k])
    }
    const step = work.next()
    if (step.done) {
      const s = smithPack(SMITH_NAMES[k++], step.value)
      port.postMessage({ type: 'samples', ...s }, [s.data.buffer, s.zones.buffer])
      work = null
    }
    later(next)
  }
  later(next)
}
