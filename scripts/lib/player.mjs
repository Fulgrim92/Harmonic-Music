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
