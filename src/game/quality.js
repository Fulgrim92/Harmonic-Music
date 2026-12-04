// Graphics quality levels and the automatic step-down (design card
// docs/design-cards/performance-tiers.md). Pure: fed the measured frame
// intervals by main.js, it never reads a clock itself and allocates nothing.
// It only ever steps down, one level at a time, so it cannot flicker.

// Per level: render scale (of device pixels, DPR capped by main.js), scenery
// thinning (writeScenery) and sky detail (1 = everything).
export const GFX_LEVELS = [
  { name: 'low', scale: 0.5, thin: 2, detail: 0 },
  { name: 'medium', scale: 0.6, thin: 1, detail: 1 },
  { name: 'high', scale: 0.75, thin: 0, detail: 1 },
]
const GFX_TOP = GFX_LEVELS.length - 1
const WARM_MS = 3000 // ignore the first seconds (shader compile, loading)
const WINDOW_MS = 2000
const SLOW_MS = 20 // a frame slower than this missed 60 FPS
const SLOW_SHARE = 0.2
const MIN_FRAMES = 20
const SETTLE_MS = 4000 // after a step, wait before judging again
const SPIKE_MS = 250 // tab switches, GC pauses on load: not the renderer

// fixed: 0..2 pins the level and turns the controller off; -1 is automatic.
export function createGfx({ fixed = -1 } = {}) {
  const pinned = fixed >= 0 && fixed <= GFX_TOP
  return {
    level: pinned ? Math.round(fixed) : GFX_TOP, auto: !pinned,
    elapsed: 0, judgeAfter: WARM_MS, windowMs: 0, frames: 0, slow: 0,
    lastShare: 0, reason: pinned ? 'fixed by ?gfx' : 'start', steps: 0,
  }
}

// dtMs: the interval since the previous frame. Returns true when the level changed.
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
  if (share <= SLOW_SHARE || g.level === 0) return false
  g.level--
  g.steps++
  g.reason = `${Math.round(share * 100)}% of frames over ${SLOW_MS} ms`
  g.judgeAfter = g.elapsed + SETTLE_MS
  return true
}
