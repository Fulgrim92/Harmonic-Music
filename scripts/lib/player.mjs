// A scripted player for offline renders: the light stays home until the n-th
// fork (0 = the first), then flies to the gate of one kind of card.
import { STYLE_GATES } from '../../src/game/world.js'
import { CARD_KINDS } from '../../src/music/gates.js'

export function gatePlayer(kind, fork = 0) {
  const out = { x: 0, y: -0.35, active: true, held: false }
  let seen = -1
  let last = -1
  return (t, w) => {
    if (w.gates && w.gateStart !== last) { last = w.gateStart; seen++ }
    let k = -1
    if (w.gates && seen === fork) for (let i = 0; i < w.gates; i++) if (w.gateSign[i] >> 3 === CARD_KINDS.indexOf(kind)) k = i
    out.x = k < 0 ? 0 : STYLE_GATES[w.gates - 2][k][0]
    out.y = k < 0 ? -0.35 : STYLE_GATES[w.gates - 2][k][1]
    return out
  }
}

// Players for Sway, Sweep and Stillness. t in seconds; bpm of the passage.
// 'sway': weaves from `from` to `to`, once every beat or so.
export function swayPlayer(from, to, beat = 0.75) {
  const out = { x: 0, y: -0.35, active: true, held: false }
  return (t) => {
    out.x = t >= from && t < to ? 0.3 * Math.sin((Math.PI * (t - from)) / beat) : 0
    return out
  }
}
// Draws through every string of rings, in order (or back with reverse), and keeps moving gently elsewhere.
export function sweepPlayer(reverse = false, rings = 8) {
  const out = { x: 0, y: -0.35, active: true, held: false }
  return (t, w) => {
    const u = w.rings ? (w.lastFrame - w.ringW0) / (0.45 * (w.ringW1 - w.ringW0)) : -1
    if (u > -0.3 && u < 1.1) {
      const k = Math.max(0, Math.min(rings - 1, u * 7))
      const i = Math.floor(k)
      const j = Math.min(rings - 1, i + 1)
      const at = (arr, q) => arr[reverse ? 7 - q : q]
      out.x = at(w.ringX, i) + (at(w.ringX, j) - at(w.ringX, i)) * (k - i)
      out.y = at(w.ringY, i) + (at(w.ringY, j) - at(w.ringY, i)) * (k - i)
    } else if (u >= 1.1 || u <= -0.3) { out.x = 0.25 * Math.sin(t * 0.5); out.y = -0.35 }
    return out
  }
}
// Steers slowly, rests from `from`, moves again at `to`.
export function restPlayer(from, to) {
  const out = { x: 0, y: -0.35, active: true, held: false }
  return (t) => {
    if (t < from || t >= to) { out.x = 0.3 * Math.sin(t * 0.6); out.y = -0.35 + 0.1 * Math.sin(t * 0.4) }
    return out
  }
}

// Where the n-th fork's phrase starts and ends, in seconds.
export function forkTimes(phrases, fork = 0) {
  let t = 0
  let n = -1
  for (const c of phrases) {
    const len = (c.lengthTicks * 60) / (c.bpm * 480)
    if (c.info.gates && ++n === fork) return { from: t, to: t + len, beat: 60 / c.bpm, index: c.info.index }
    t += len
  }
  return null
}
