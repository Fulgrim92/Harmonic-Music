// The Sound Smith's own measurements and rules (Equilibrium Eternal,
// docs/sound-smith.md and scripts/sfx/smith.json there), for a mono sound.
// They describe punch and balance; whether a sound is good is the director's ear.
import { fft } from './audio-analysis.mjs'

export const SMITH_RULES = {
  strike: { peak_ms: [0, 14], crest: [14, 26], fall20_ms: [90, 520], fall40_ms: [250, 1200], low: [-16, -1.5], mud: [-20, -4] },
  gather: { peak_ms: [330, 760], crest: [8, 22], low: [-45, -3] },
}

export function smithMeasure(x, sr) {
  const n = Math.round(0.005 * sr)
  const e = new Float64Array(x.length)
  let sum = 0
  for (let i = 0; i < x.length + n; i++) {
    if (i < x.length) sum += x[i] * x[i]
    if (i >= n) sum -= x[i - n] * x[i - n]
    const c = i - (n >> 1)
    if (c >= 0 && c < x.length) e[c] = Math.sqrt(Math.max(0, sum) / n)
  }
  let peak = 0
  let top = 0
  let energy = 0
  for (let i = 0; i < x.length; i++) {
    if (e[i] > e[peak]) peak = i
    top = Math.max(top, Math.abs(x[i]))
    energy += x[i] * x[i]
  }
  const after = (db) => {
    let i = x.length - 1
    while (i > peak && e[i] < e[peak] * 10 ** (db / 20)) i--
    return ((i - peak) / sr) * 1000
  }
  const size = 2 ** Math.ceil(Math.log2(x.length))
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  re.set(x)
  fft(re, im)
  const share = (lo, hi) => {
    let part = 0
    let all = 0
    for (let k = 0; k <= size / 2; k++) {
      const p = re[k] * re[k] + im[k] * im[k]
      const f = (k * sr) / size
      all += p
      if (f >= lo && f < hi) part += p
    }
    return 10 * Math.log10(part / all + 1e-12)
  }
  return {
    peak_ms: (x.findIndex((v) => Math.abs(v) >= 0.8 * top) / sr) * 1000,
    crest: 20 * Math.log10(top / Math.sqrt(energy / x.length)),
    fall20_ms: after(-20), fall40_ms: after(-40),
    low: share(28, 120), mud: share(180, 450), bite: share(2000, 8000),
  }
}

// { got, bad }: the measurements, and the rules they break.
export function smithJudge(name, x, sr) {
  const got = smithMeasure(x, sr)
  const bad = []
  for (const [key, [lo, hi]] of Object.entries(SMITH_RULES[name.split('_')[0]])) if (!(got[key] >= lo && got[key] <= hi)) bad.push(`${key} ${got[key].toFixed(1)}, wants ${lo} to ${hi}`)
  return { got, bad }
}
