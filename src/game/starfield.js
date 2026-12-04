import { ACTION_HARMONY, ACTION_STRIDE, HORIZON_CLIP_Y, perspective } from './world.js'
import { pcHue, hueRgb } from './synesthesia.js'

// The stars you made (design card docs/design-cards/awakening.md). Every
// harmony note the player plays launches a light from the touch, on the note's
// own frame; it arcs into the sky and stays as a star placed by its pitch.
// Pure: reads the world's actions, writes sprite instances (same 12-float
// layout as world.writeInstances). Preallocated ring, no allocation per frame.

export const KIND_STAR = 9
export const STAR_N = 48
const STAR_FLIGHT = 1.4 // seconds from the touch to the sky
const STAR_FADE_OLDEST = 8 // the oldest this many dim before they are replaced
const STAR_LOW_PITCH = 50
const STAR_PITCH_SPAN = 40

export function createStarfield({ sampleRate = 48000 } = {}) {
  return {
    sr: sampleRate, head: 0, count: 0, total: 0,
    born: new Float64Array(STAR_N),
    fromX: new Float32Array(STAR_N), fromY: new Float32Array(STAR_N),
    toX: new Float32Array(STAR_N), toY: new Float32Array(STAR_N),
    phase: new Float32Array(STAR_N),
    rgb: new Float32Array(STAR_N * 3), // the colour of the note's pitch class
  }
}

function hash01(n) {
  const x = Math.sin(n * 127.1 + 31.7) * 43758.5453
  return x - Math.floor(x)
}

// w: the world after updateWorld. Launch points are the conductor's position.
export function updateStarfield(sf, w) {
  for (let i = 0; i < w.actionCount; i++) {
    const o = i * ACTION_STRIDE
    if (w.actions[o] !== ACTION_HARMONY) continue
    const j = sf.head
    const n = sf.total
    const pitch = w.actions[o + 2]
    const h = Math.max(0, Math.min(1, (pitch - STAR_LOW_PITCH) / STAR_PITCH_SPAN))
    sf.born[j] = w.actions[o + 1]
    sf.fromX[j] = w.cx
    sf.fromY[j] = w.cy
    // Spread across the sky by the golden ratio; higher notes sit higher.
    sf.toX[j] = -0.88 + 1.76 * ((n * 0.6180339887 + 0.31) % 1)
    sf.toY[j] = HORIZON_CLIP_Y + 0.24 + 0.58 * h + 0.08 * (hash01(n) - 0.5)
    sf.phase[j] = hash01(n + 17) * 6.2832
    hueRgb(pcHue(Math.round(pitch) % 12), 0.75, 1, sf.rgb, j * 3)
    sf.head = (j + 1) % STAR_N
    sf.total++
    if (sf.count < STAR_N) sf.count++
  }
}

// now: heard frame. r, g, b: the plain star colour; colourful (0..1) blends it
// toward the note's own colour. pulse: score onsets 0..1. awake: 0..1.
// Writes far-first sprite instances into out; returns the count.
export function writeStars(sf, now, out, max, r, g, b, pulse, awake, time, colourful = 0) {
  const p0 = perspective(0)
  let n = 0
  for (let k = 0; k < sf.count && n < max; k++) {
    // Oldest first, so the newest draws on top.
    const j = (sf.head - sf.count + k + STAR_N) % STAR_N
    const age = (now - sf.born[j]) / sf.sr
    if (!(age >= 0)) continue
    const f = Math.min(1, age / STAR_FLIGHT)
    const e = 1 - (1 - f) * (1 - f) * (1 - f)
    // Launch point in clip space, then a rising arc to the star's place.
    const ax = sf.fromX[j] * p0 * 0.85
    const ay = HORIZON_CLIP_Y + (sf.fromY[j] * 0.75 - 0.05) * p0
    const mx = (ax + sf.toX[j]) * 0.5
    const my = Math.max(ay, sf.toY[j]) + 0.25
    const cx = (1 - e) * (1 - e) * ax + 2 * (1 - e) * e * mx + e * e * sf.toX[j]
    const cy = (1 - e) * (1 - e) * ay + 2 * (1 - e) * e * my + e * e * sf.toY[j]
    const rankFromOldest = k
    const fadeOld = sf.count < STAR_N ? 1 : Math.min(1, (rankFromOldest + 1) / STAR_FADE_OLDEST)
    const twinkle = 0.8 + 0.2 * Math.sin(time * 2.3 + sf.phase[j])
    const settled = f >= 1
    const size = settled ? 0.03 : 0.075 - 0.04 * e
    const alpha = (settled ? 0.5 * (0.6 + 0.4 * awake) * twinkle * (0.75 + 0.5 * pulse) : 1.1 - 0.4 * e) * fadeOld
    const o = n * 12
    out[o] = cx / (p0 * 0.85)
    out[o + 1] = ((cy - HORIZON_CLIP_Y) / p0 + 0.05) / 0.75
    out[o + 2] = 0
    out[o + 3] = size
    out[o + 4] = r + (sf.rgb[j * 3] - r) * colourful
    out[o + 5] = g + (sf.rgb[j * 3 + 1] - g) * colourful
    out[o + 6] = b + (sf.rgb[j * 3 + 2] - b) * colourful
    out[o + 7] = alpha
    out[o + 8] = KIND_STAR
    out[o + 9] = settled ? 0 : 1 - e // misc.y: flying (the comet's tail)
    out[o + 10] = time
    out[o + 11] = 0
    n++
  }
  return n
}
