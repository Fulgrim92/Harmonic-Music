import { PATCHES, ZONE_STRIDE } from '../shared/ids.js'
import { runSteps, runSliced } from '../shared/steps.js'

// Browser loader for the recorded-orchestra pack (design doc §1, amended 1.4).
// Fetches dist/samples/manifest.json and one Ogg Opus file per instrument,
// decodes with the browser's own decoder, and hands mono PCM plus zone tables
// to the worklet (transferred, not copied). The game keeps playing on the
// synthesized orchestra while this runs; each instrument switches to its
// recordings as soon as it arrives. Not pure: uses fetch and Web Audio.

export function zonesToArray(zones, scale) {
  const out = new Float64Array(zones.length * ZONE_STRIDE)
  zones.forEach((z, k) => {
    const o = k * ZONE_STRIDE
    out.set([z.root, z.lo, z.hi, z.velLo, z.velHi, Math.round(z.start * scale), Math.round(z.length * scale),
      z.loopStart < 0 ? -1 : Math.round(z.loopStart * scale), z.loopEnd < 0 ? -1 : Math.round(z.loopEnd * scale), z.gain, z.art], o)
  })
  return out
}

// The pitch each recorded kettledrum really sounds, by the whole-semitone root
// the pack gives it. The pack's automatic pitch detection was up to 1.6
// semitones off: a kettledrum's overtones are not harmonic. Measured from the
// strongest low partial of each recording (docs/reviews/2026-12-22-timpani.md).
export const TIMPANI_PITCH = { 42: 41.46, 46: 46.78, 49: 49.5, 52: 52.44, 53: 54.6 }

// A patch's zones from the manifest, with the timpani in tune.
export function tunedZones(name, zones) {
  return name === 'timpani' ? zones.map((z) => ({ ...z, root: TIMPANI_PITCH[z.root] ?? z.root })) : zones
}

export const STORE_RATE = 32000 // decoded samples are kept as 16-bit at this rate to save memory

// Float32 at `from` Hz to Int16 at `to` Hz: a 2-pole low-pass below the new
// Nyquist, then linear interpolation. Runs once per instrument at load time; an
// instrument is minutes of sound, so the game does it in slices.
export function toStored(src, from, to) {
  return runSteps(storeSteps(src, from, to))
}

const STORE_BLOCK = 16384

export function* storeSteps(src, from, to) {
  let data = src
  if (from !== to) {
    const fc = Math.min(0.45 * to, 15000)
    const w = (2 * Math.PI * fc) / from
    const alpha = Math.sin(w) / (2 * 0.7071)
    const cw = Math.cos(w)
    const a0 = 1 + alpha
    const b0 = (1 - cw) / 2 / a0
    const b1 = (1 - cw) / a0
    const a1 = (-2 * cw) / a0
    const a2 = (1 - alpha) / a0
    const f = new Float32Array(src.length)
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < src.length; yield) for (const end = Math.min(src.length, i + STORE_BLOCK); i < end; i++) {
      const x = src[i]
      const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      f[i] = y
    }
    const ratio = from / to
    data = new Float32Array(Math.floor(src.length / ratio))
    for (let i = 0; i < data.length; yield) for (const end = Math.min(data.length, i + STORE_BLOCK); i < end; i++) {
      const p = i * ratio
      const k = p | 0
      data[i] = f[k] + ((k + 1 < f.length ? f[k + 1] : 0) - f[k]) * (p - k)
    }
  }
  const out = new Int16Array(data.length)
  for (let i = 0; i < data.length; yield) for (const end = Math.min(data.length, i + STORE_BLOCK); i < end; i++) {
    out[i] = Math.max(-32767, Math.min(32767, Math.round(data[i] * 32767)))
  }
  return out
}

// onProgress({ loaded, total, name }); resolves to the number of instruments installed (0 if no pack).
// `only`: a Set of patch ids, to load just what a piece uses (the audio export).
export async function loadSamplePack(ctx, port, baseUrl, onProgress, only = null) {
  let manifest
  try {
    const res = await fetch(baseUrl + 'manifest.json', { cache: 'force-cache' })
    if (!res.ok) return 0
    manifest = await res.json()
  } catch {
    return 0
  }
  const wanted = (name) => PATCHES.includes(name) && (only === null || only.has(PATCHES.indexOf(name)))
  const aliases = Object.entries(manifest.instruments).filter(([name, inst]) => inst.alias && wanted(name))
  // An alias plays another instrument's recordings, so those count as wanted too.
  const entries = Object.entries(manifest.instruments).filter(([name, inst]) => PATCHES.includes(name) && !inst.alias && (wanted(name) || aliases.some(([, a]) => a.alias === name)))
  let loaded = 0
  for (const [name, inst] of entries) {
    try {
      const buf = await (await fetch(baseUrl + inst.file, { cache: 'force-cache' })).arrayBuffer()
      const audio = await ctx.decodeAudioData(buf)
      const data = await runSliced(storeSteps(audio.getChannelData(0), ctx.sampleRate, STORE_RATE))
      const zones = zonesToArray(tunedZones(name, inst.zones), STORE_RATE / manifest.sampleRate)
      port.postMessage({ type: 'samples', patch: PATCHES.indexOf(name), data, zones, rate: STORE_RATE }, [data.buffer, zones.buffer])
      loaded++
    } catch (err) {
      // One bad file must not stop the rest; that instrument stays synthesized.
      console.warn(`sample pack: ${name} failed`, err)
    }
    if (onProgress) onProgress({ loaded, total: entries.length, name })
    for (const [alias, inst] of aliases) {
      if (inst.alias === name) port.postMessage({ type: 'samples-alias', patch: PATCHES.indexOf(alias), from: PATCHES.indexOf(name) })
    }
  }
  return loaded
}
