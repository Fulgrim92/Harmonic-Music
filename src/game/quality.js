// Graphics quality ladder and its controller (design cards
// docs/design-cards/performance-tiers.md and lean-colour.md). Pure: fed the
// measured frame intervals by main.js, it never reads a clock itself and
// allocates nothing.
//
// Resolution drops first; scenery thinning and sky detail follow only on the
// lower rungs. A slow window steps down, by as many rungs as the measured frame
// time asks for, and very slow frames are judged early. Calm windows step back up
// one rung, at most once per back-off period, which doubles whenever a step up is
// followed by a step down soon after, so it cannot flicker. The rung a device
// ended on is where its next session starts (main.js keeps it).

// Per rung: render scale (of device pixels, DPR capped by main.js), scenery
// thinning (writeScenery), sky detail (1 = everything, with reflections) and
// antialiasing samples. With one sample the composite smooths edges instead
// (src/gpu/post.js): on the Poco (Adreno 618) four samples cost about 10 ms of a
// frame, so they are for the very top only.
export const GFX_RUNGS = [
  { name: 'lowest', scale: 0.38, thin: 2, detail: 0, msaa: 1 },
  { name: 'low', scale: 0.45, thin: 2, detail: 0, msaa: 1 },
  { name: 'low', scale: 0.5, thin: 2, detail: 0, msaa: 1 },
  { name: 'medium', scale: 0.55, thin: 1, detail: 1, msaa: 1 },
  { name: 'medium', scale: 0.6, thin: 1, detail: 1, msaa: 1 },
  { name: 'high', scale: 0.67, thin: 0, detail: 1, msaa: 1 },
  { name: 'high', scale: 0.75, thin: 0, detail: 1, msaa: 1 },
  { name: 'full', scale: 0.75, thin: 0, detail: 1, msaa: 4 },
]
// ?gfx=0|1|2 pins these rungs (the earlier three levels).
export const GFX_PINS = [2, 4, 7]
const GFX_TOP = GFX_RUNGS.length - 1
export const GFX_PHONE = GFX_TOP - 1 // where a touch device starts the first time
const WARM_MS = 3000 // ignore the first seconds (shader compile, loading)
const WINDOW_MS = 2000
const EARLY_MS = 1000 // a window this long is enough when frames are VERY_SLOW_MS on average
const VERY_SLOW_MS = 30
const GOAL_MS = 1000 / 60
// Frame times come in whole refreshes, so the true cost is lower than measured.
const COST_LEEWAY = 1.3
const SLOW_MS = 20 // a frame slower than this missed 60 FPS
const SLOW_SHARE = 0.2
const CALM_SHARE = 0.02
const CALM_WINDOWS = 3 // calm windows in a row before a step up
const MIN_FRAMES = 20
const SETTLE_MS = 4000 // after any step, wait before judging again
const UP_WAIT_MS = 8000 // shortest time on a rung before stepping up
const UP_WAIT_MAX_MS = 120000
const REMEMBERED_WAIT_MS = 60000 // a remembered rung was found by trying: do not try again at once
const FAIL_MS = 10000 // a step down this soon after a step up doubles the wait
const SPIKE_MS = 250 // tab switches, GC pauses on load: not the renderer
const SPIKES_IN_A_ROW = 4

// Relative cost: the pixels, and what four samples add (Poco, 2026-12-22: 25 to 29 ms against 16).
const rungCost = (r) => GFX_RUNGS[r].scale ** 2 * (GFX_RUNGS[r].msaa > 1 ? 1.65 : 1)

// The best rung expected to hold when frames of meanMs were measured on `rung`.
function rungFor(rung, meanMs) {
  const most = rungCost(rung) * Math.min(1, (GOAL_MS / meanMs) * COST_LEEWAY)
  let r = rung - 1
  while (r > 0 && rungCost(r) > most) r--
  return r
}

// fixed: 0..2 pins a rung (GFX_PINS) and turns the controller off; -1 is automatic.
// start: the rung an earlier session ended on or a guess for the device, or -1.
export function createGfx({ fixed = -1, start = -1 } = {}) {
  const pinned = fixed >= 0 && fixed <= GFX_PINS.length - 1
  const known = !pinned && Number.isInteger(start) && start >= 0 && start < GFX_TOP
  return {
    rung: pinned ? GFX_PINS[Math.round(fixed)] : known ? start : GFX_TOP, auto: !pinned,
    elapsed: 0, judgeAfter: WARM_MS, windowMs: 0, frames: 0, slow: 0, calm: 0, spikes: 0,
    lastShare: 0, reason: pinned ? 'fixed by ?gfx' : known ? 'start for this device' : 'start', downs: 0, ups: 0,
    lastChange: 0, lastUp: -1e9, upWait: known ? REMEMBERED_WAIT_MS : UP_WAIT_MS,
  }
}

export function gfxRung(g) {
  return GFX_RUNGS[g.rung]
}

// dtMs: the interval since the previous frame. Returns true when the rung changed.
export function updateGfx(g, dtMs) {
  if (!g.auto || !(dtMs > 0)) return false
  // One long gap is a spike; several in a row are a device that cannot cope.
  g.spikes = dtMs > SPIKE_MS ? g.spikes + 1 : 0
  if (g.spikes > 0 && g.spikes < SPIKES_IN_A_ROW) return false
  g.elapsed += dtMs
  if (g.elapsed < g.judgeAfter) return false
  g.windowMs += dtMs
  g.frames++
  if (dtMs > SLOW_MS) g.slow++
  const mean = g.windowMs / g.frames
  if (g.windowMs < (mean > VERY_SLOW_MS ? EARLY_MS : WINDOW_MS)) return false
  const share = g.frames >= MIN_FRAMES ? g.slow / g.frames : 1
  g.lastShare = share
  g.windowMs = 0
  g.frames = 0
  g.slow = 0
  if (share > SLOW_SHARE) {
    g.calm = 0
    if (g.rung === 0) return false
    if (g.elapsed - g.lastUp < FAIL_MS) g.upWait = Math.min(UP_WAIT_MAX_MS, g.upWait * 2)
    g.rung = rungFor(g.rung, mean)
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
