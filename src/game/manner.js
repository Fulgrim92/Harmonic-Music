import { MANNERS } from '../music/gates.js'

// Leaning (docs/design-cards/leaning.md): four slow averages of how a turn is
// played, which decide what the next gates offer. Nothing is judged and nothing
// is shown. Pure; no allocation per update.

const MANNER_ENOUGH = 20 // seconds of playing before a turn says anything about the player
const REST_SPEED = 0.1 // plane units per second: slower is resting
const LOW_BELOW = -0.2
const REACH_FROM = 0.3
const DEED_SECONDS = 4 // a sweep or an answer counts as this many seconds of reaching
// Riding the path is most of the game, so the other manners count for more.
const MANNER_WEIGHT = [0.5, 1.6, 1.2, 1.3]

export function createManner() {
  return { ready: false, share: { arcs: 0, weave: 0, low: 0, high: 0 }, sum: new Float64Array(4), time: 0, at: -1, x: 0, y: 0, speed: 0, deeds: 0 }
}

// After each updateWorld. The sums are numbered as MANNERS: 0 arcs, 1 weave, 2 low, 3 high.
export function updateManner(m, w) {
  const dt = m.at < 0 ? 0 : Math.max(0, Math.min(0.1, (w.lastFrame - m.at) / w.sr))
  m.at = w.lastFrame
  if (dt > 0) m.speed += (Math.hypot(w.cx - m.x, w.cy - m.y) / dt - m.speed) * (1 - Math.exp(-dt * 2))
  m.x = w.cx
  m.y = w.cy
  const deeds = w.playStats.sweeps + w.playStats.responses
  if (w.gates) {
    // The fork closes the turn: it starts from nothing again.
    m.sum.fill(0)
    m.time = 0
    m.deeds = deeds
    m.ready = false
    return
  }
  m.sum[3] += (deeds - m.deeds) * DEED_SECONDS
  m.deeds = deeds
  if (w.lastFrame - w.touchedAt < 0.3 * w.sr) {
    m.time += dt
    const k = w.sway >= 0.4 ? 1 : m.speed < REST_SPEED ? (w.cy < LOW_BELOW ? 2 : -1) : w.riding > 0.5 ? 0 : w.cy > REACH_FROM ? 3 : w.cy < LOW_BELOW ? 2 : 0
    if (k >= 0) m.sum[k] += dt
  }
  let all = 0
  for (let k = 0; k < 4; k++) all += m.sum[k] * MANNER_WEIGHT[k]
  m.ready = m.time >= MANNER_ENOUGH && all > 0
  if (m.ready) for (let k = 0; k < 4; k++) m.share[MANNERS[k]] = (m.sum[k] * MANNER_WEIGHT[k]) / all
}
