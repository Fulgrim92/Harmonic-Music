// Measurements on rendered audio, for the agent that cannot hear
// (scripts/audio-check.mjs, tests/audio-check.test.mjs). Development tooling
// only; nothing here ships in the game. Pure functions on Float32Arrays.
import { encodePng } from './icon.mjs'

export const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity)

export function rms(x, from = 0, to = x.length) {
  let s = 0
  for (let i = from; i < to; i++) s += x[i] * x[i]
  return Math.sqrt(s / Math.max(1, to - from))
}

export function peakOf(x, from = 0, to = x.length) {
  let p = 0
  for (let i = from; i < to; i++) { const a = Math.abs(x[i]); if (a > p) p = a }
  return p
}

// In-place radix-2 FFT.
export function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k
        const b = a + len / 2
        const xr = re[b] * cr - im[b] * ci
        const xi = re[b] * ci + im[b] * cr
        re[b] = re[a] - xr; im[b] = im[a] - xi
        re[a] += xr; im[a] += xi
        const t = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = t
      }
    }
  }
}

// Magnitude spectrogram: frames[k] is a Float32Array(size / 2) for the window
// starting at k * hop (Hann window, amplitude-normalised so a full-scale sine reads 1).
export function stft(x, size, hop, from = 0, to = x.length) {
  const win = new Float32Array(size)
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
  const frames = []
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let s = from; s + size <= to; s += hop) {
    for (let i = 0; i < size; i++) { re[i] = x[s + i] * win[i]; im[i] = 0 }
    fft(re, im)
    const m = new Float32Array(size / 2)
    for (let i = 0; i < size / 2; i++) m[i] = (Math.hypot(re[i], im[i]) * 4) / size
    frames.push(m)
  }
  return frames
}

// Average power spectrum of a stretch, and figures read from it.
export function spectrum(x, sr, from, to, size = 4096) {
  const frames = stft(x, size, size / 2, from, Math.max(to, from + size))
  const p = new Float64Array(size / 2)
  for (const f of frames) for (let i = 0; i < p.length; i++) p[i] += f[i] * f[i]
  const hz = sr / size
  let total = 0
  let weighted = 0
  let top = 1
  for (let i = 1; i < p.length; i++) { total += p[i]; weighted += p[i] * i * hz; if (p[i] > p[top]) top = i }
  return {
    centroid: total > 0 ? weighted / total : 0,
    peakHz: top * hz,
    // Share of the energy between two frequencies (0..1).
    share: (lo, hi) => {
      let s = 0
      for (let i = Math.max(1, Math.round(lo / hz)); i < Math.min(p.length, Math.round(hi / hz)); i++) s += p[i]
      return total > 0 ? s / total : 0
    },
  }
}

// Fundamental frequency of a stretch by the normalised difference function
// (YIN), or 0 when no clear pitch is found.
export function pitchOf(x, sr, from, len, fmin = 50, fmax = 2200) {
  const maxLag = Math.min(Math.floor(sr / fmin), Math.floor(len / 2))
  const minLag = Math.max(2, Math.floor(sr / fmax))
  const d = new Float64Array(maxLag + 2)
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    let s = 0
    for (let i = 0; i < len - maxLag - 1; i++) { const e = x[from + i] - x[from + i + lag]; s += e * e }
    d[lag] = s
  }
  let run = 0
  let best = 0
  let bestVal = Infinity
  const cm = new Float64Array(maxLag + 2)
  cm[0] = 1
  for (let lag = 1; lag <= maxLag + 1; lag++) { run += d[lag]; cm[lag] = run > 0 ? (d[lag] * lag) / run : 1 }
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (cm[lag] < 0.15 && cm[lag] <= cm[lag + 1]) { best = lag; break }
    if (cm[lag] < bestVal) { bestVal = cm[lag]; best = lag }
  }
  if (!best || cm[best] > 0.45) return 0
  const a = cm[best - 1]
  const b = cm[best]
  const c = cm[best + 1]
  const shift = a + c - 2 * b !== 0 ? (0.5 * (a - c)) / (a + c - 2 * b) : 0
  return sr / (best + shift)
}

// Onset strength: positive spectral change per frame (frames `hop` apart).
export function onsetFlux(x, size = 512, hop = 128) {
  const frames = stft(x, size, hop)
  const flux = new Float32Array(frames.length)
  for (let k = 1; k < frames.length; k++) {
    let s = 0
    for (let i = 1; i < size / 2; i++) { const dlt = frames[k][i] - frames[k - 1][i]; if (dlt > 0) s += dlt }
    flux[k] = s
  }
  // A window starting at k*hop responds to a hit once the hit is inside it:
  // the peak belongs to the frame whose centre is at the onset.
  return { flux, hop, frameOf: (sample) => Math.round((sample - size / 2) / hop), sampleOf: (k) => k * hop + size / 2 }
}

// The strongest onset near an expected sample: { found, offsetMs, strength }
// (strength = peak flux over the local median).
export function onsetNear(o, sample, sr, beforeMs = 6, afterMs = 18) {
  const lo = Math.max(1, o.frameOf(sample - (beforeMs / 1000) * sr))
  const hi = Math.min(o.flux.length - 1, o.frameOf(sample + (afterMs / 1000) * sr))
  let top = lo
  for (let i = lo; i <= hi; i++) if (o.flux[i] > o.flux[top]) top = i
  // The onset is where the change begins (a low drum keeps changing for a
  // while): the first frame that reaches 30% of the strongest change.
  let k = lo
  while (k < top && o.flux[k] < 0.3 * o.flux[top]) k++
  const span = Math.round((0.25 * sr) / o.hop)
  const around = Array.from(o.flux.subarray(Math.max(0, k - span), Math.min(o.flux.length, k + span))).sort((a, b) => a - b)
  const median = around[Math.floor(around.length / 2)] || 1e-9
  const strength = o.flux[top] / Math.max(median, 1e-9)
  return { found: strength >= 3 && o.flux[top] > 1e-4, offsetMs: ((o.sampleOf(k) - sample) / sr) * 1000, strength }
}

// Average frequency of a stretch from its zero crossings (for sounds whose
// pitch moves too fast for a pitch tracker, such as a kick's fall).
export function zeroCrossHz(x, sr, from, to) {
  let first = -1
  let last = -1
  let n = 0
  for (let i = Math.max(1, from); i < to; i++) {
    if (x[i - 1] < 0 !== x[i] < 0) { if (first < 0) first = i; else n++; last = i }
  }
  return n > 0 ? (n * sr) / (2 * (last - first)) : 0
}

// Seconds for the level to fall `drop` dB below its peak (10 ms RMS steps).
export function decayTime(x, sr, drop = 30) {
  const step = Math.round(sr * 0.01)
  let top = 0
  let at = 0
  const lv = []
  for (let s = 0; s + step <= x.length; s += step) { const r = rms(x, s, s + step); lv.push(r); if (r > top) { top = r; at = lv.length - 1 } }
  const floor = top * Math.pow(10, -drop / 20)
  for (let i = at; i < lv.length; i++) if (lv[i] < floor) return (i - at) * 0.01
  return Infinity
}

// Defects of a finished stereo render.
export function defects(L, R, sr) {
  let clipped = 0
  let maxStep = 0
  let dcL = 0
  let dcR = 0
  for (let i = 0; i < L.length; i++) {
    if (Math.abs(L[i]) >= 0.999 || Math.abs(R[i]) >= 0.999) clipped++
    if (i) { const s = Math.max(Math.abs(L[i] - L[i - 1]), Math.abs(R[i] - R[i - 1])); if (s > maxStep) maxStep = s }
    dcL += L[i]; dcR += R[i]
  }
  // Longest stretch below -60 dBFS (100 ms steps), after the first sound.
  const step = Math.round(sr * 0.1)
  let silent = 0
  let longest = 0
  let started = false
  for (let s = 0; s + step <= L.length; s += step) {
    const quiet = Math.max(rms(L, s, s + step), rms(R, s, s + step)) < 0.001
    if (!quiet) started = true
    silent = quiet && started ? silent + 0.1 : 0
    if (silent > longest) longest = silent
  }
  return {
    peakDb: db(Math.max(peakOf(L), peakOf(R))), rmsDb: db(Math.sqrt((rms(L) ** 2 + rms(R) ** 2) / 2)),
    clipped, maxStep, dcDb: db(Math.max(Math.abs(dcL), Math.abs(dcR)) / L.length),
    balanceDb: db(rms(L)) - db(rms(R)), longestSilence: longest,
  }
}

// A spectrogram picture: time left to right, frequency on a log scale from
// fmin (bottom) to fmax (top), level as brightness over an 80 dB range (dark
// blue = quiet, yellow-white = loud). Grid lines at 100 Hz, 1 kHz and 10 kHz.
export function spectrogramPng(x, sr, { from = 0, to = x.length, width = 900, height = 360, fmin = 30, fmax = 16000, size = 4096, marks = [] } = {}) {
  const hop = Math.max(16, Math.floor((to - from - size) / width))
  const pad = new Float32Array(to - from + size)
  pad.set(x.subarray(from, to), size / 2)
  const frames = stft(pad, size, hop)
  const rgba = Buffer.alloc(width * height * 4)
  const hz = sr / size
  for (let px = 0; px < width; px++) {
    const f = frames[Math.min(frames.length - 1, Math.floor((px * (frames.length - 1)) / Math.max(1, width - 1)))]
    for (let py = 0; py < height; py++) {
      const freq = fmin * Math.pow(fmax / fmin, 1 - py / (height - 1))
      const next = fmin * Math.pow(fmax / fmin, 1 - (py - 1) / (height - 1))
      let m = 0
      for (let b = Math.max(1, Math.floor(freq / hz)); b <= Math.min(f.length - 1, Math.max(Math.floor(freq / hz), Math.ceil(next / hz) - 1)); b++) if (f[b] > m) m = f[b]
      const v = Math.max(0, Math.min(1, (db(m) + 90) / 80))
      const o = (py * width + px) * 4
      rgba[o] = 255 * Math.min(1, Math.max(0, v * 2.2 - 0.6))
      rgba[o + 1] = 255 * Math.min(1, Math.max(0, v * 1.8 - 0.35))
      rgba[o + 2] = 255 * Math.min(1, 0.12 + v * 1.1 - Math.max(0, v - 0.6) * 1.2)
      rgba[o + 3] = 255
    }
  }
  const line = (py, r, g, b) => { if (py >= 0 && py < height) for (let px = 0; px < width; px += 2) { const o = (py * width + px) * 4; rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b } }
  for (const g of [100, 1000, 10000]) line(Math.round((1 - Math.log(g / fmin) / Math.log(fmax / fmin)) * (height - 1)), 120, 120, 140)
  // Vertical marks (for example where the score places a beat): sample positions.
  for (const s of marks) {
    const px = Math.round(((s - from) / (to - from)) * (width - 1))
    if (px >= 0 && px < width) for (let py = 0; py < 10; py++) { const o = (py * width + px) * 4; rgba[o] = 255; rgba[o + 1] = 80; rgba[o + 2] = 80 }
  }
  return encodePng(width, height, rgba)
}
