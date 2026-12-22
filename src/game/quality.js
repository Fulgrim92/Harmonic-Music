// Graphics quality ladder and its controller (design cards
// docs/design-cards/performance-tiers.md and lean-colour.md). Pure: fed the
// measured frame intervals by main.js, it never reads a clock itself and
// allocates nothing.
//
// Resolution drops first; scenery thinning and sky detail follow only on the
// lower rungs. A slow window steps down one rung. Calm windows step back up,
// at most once per back-off period, which doubles whenever a step up is
// followed by a step down soon after, so it cannot flicker.

// Per rung: render scale (of device pixels, DPR capped by main.js), scenery
// thinning (writeScenery), sky detail (1 = everything, with reflections) and
// antialiasing samples.
export const GFX_RUNGS = [
  { name: 'low', scale: 0.45, thin: 2, detail: 0, msaa: 1 },
  { name: 'low', scale: 0.5, thin: 2, detail: 0, msaa: 1 },
  { name: 'medium', scale: 0.55, thin: 1, detail: 1, msaa: 1 },
  { name: 'medium', scale: 0.6, thin: 1, detail: 1, msaa: 1 },
  { name: 'high', scale: 0.67, thin: 0, detail: 1, msaa: 4 },
  { name: 'high', scale: 0.75, thin: 0, detail: 1, msaa: 4 },
]
// ?gfx=0|1|2 pins these rungs (the earlier three levels).
export const GFX_PINS = [1, 3, 5]
const GFX_TOP = GFX_RUNGS.length - 1
const WARM_MS = 3000 // ignore the first seconds (shader compile, loading)
const WINDOW_MS = 2000
const SLOW_MS = 20 // a frame slower than this missed 60 FPS
const SLOW_SHARE = 0.2
const CALM_SHARE = 0.02
const CALM_WINDOWS = 3 // calm windows in a row before a step up
const MIN_FRAMES = 20
const SETTLE_MS = 4000 // after any step, wait before judging again
const UP_WAIT_MS = 8000 // shortest time on a rung before stepping up
const UP_WAIT_MAX_MS = 120000
const FAIL_MS = 10000 // a step down this soon after a step up doubles the wait
const SPIKE_MS = 250 // tab switches, GC pauses on load: not the renderer

// fixed: 0..2 pins a rung (GFX_PINS) and turns the controller off; -1 is automatic.
export function createGfx({ fixed = -1 } = {}) {
  const pinned = fixed >= 0 && fixed <= GFX_PINS.length - 1
  return {
    rung: pinned ? GFX_PINS[Math.round(fixed)] : GFX_TOP, auto: !pinned,
    elapsed: 0, judgeAfter: WARM_MS, windowMs: 0, frames: 0, slow: 0, calm: 0,
    lastShare: 0, reason: pinned ? 'fixed by ?gfx' : 'start', downs: 0, ups: 0,
    lastChange: 0, lastUp: -1e9, upWait: UP_WAIT_MS,
  }
}

export function gfxRung(g) {
  return GFX_RUNGS[g.rung]
}

// Holds the current rung (the bench measures at a fixed rung).
export function pinGfx(g, reason) {
  g.auto = false
  g.reason = reason
}

// dtMs: the interval since the previous frame. Returns true when the rung changed.
export function updateGfx(g, dtMs) {
  if (!g.auto || !(dtMs > 0)) return false
  if (dtMs > SPIKE_MS) return false
  g.elapsed += dtMs
  if (g.elapsed < g.judgeAfter) return false
  g.windowMs += dtMs
  g.frames++
  if (dtMs > SLOW_MS) g.slow++
  if (g.windowMs < WINDOW_MS) return false
  const share = g.frames >= MIN_FRAMES ? g.slow / g.frames : 1
  g.lastShare = share
  g.windowMs = 0
  g.frames = 0
  g.slow = 0
  if (share > SLOW_SHARE) {
    g.calm = 0
    if (g.rung === 0) return false
    if (g.elapsed - g.lastUp < FAIL_MS) g.upWait = Math.min(UP_WAIT_MAX_MS, g.upWait * 2)
    g.rung--
    g.downs++
    g.reason = `${Math.round(share * 100)}% of frames over ${SLOW_MS} ms`
    g.lastChange = g.elapsed
    g.judgeAfter = g.elapsed + SETTLE_MS
    return true
  }
  g.calm = share <= CALM_SHARE ? g.calm + 1 : 0
  if (g.calm < CALM_WINDOWS || g.rung === GFX_TOP || g.elapsed - g.lastChange < g.upWait) return false
  g.rung++
  g.ups++
  g.calm = 0
  g.reason = `recovered (${CALM_WINDOWS} calm windows)`
  g.lastChange = g.elapsed
  g.lastUp = g.elapsed
  g.judgeAfter = g.elapsed + SETTLE_MS
  return true
}
