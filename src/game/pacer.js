// Frame pacing: draws at about 60 pictures a second on faster screens, by using
// every second (or third) refresh. On a 120 Hz phone this halves the work and the
// heat, which leaves room for a sharper picture that stays steady. Pure: fed the
// display callback's times by main.js, allocates nothing.

const TARGET_MS = 1000 / 60
const LEEWAY = 0.15 // timestamps jitter a little; 90 Hz must still count as "every refresh"
const LOOK = 40 // callbacks per estimate of the refresh time

// off: draw on every callback (?fps=max, and the bench, which must see the headroom).
export function createPacer({ off = false } = {}) {
  return { off, every: 1, wait: 0, last: -1, seen: 0, low: Infinity, low2: Infinity, refreshMs: 0 }
}

// t: the callback's time in ms. True when this refresh should be drawn.
export function paceFrame(p, t) {
  const dt = p.last < 0 ? 0 : t - p.last
  p.last = t
  if (dt > 1) {
    // The second shortest interval: slow frames only lengthen intervals, and one freak short one is ignored.
    if (dt < p.low) { p.low2 = p.low; p.low = dt } else if (dt < p.low2) p.low2 = dt
    if (++p.seen >= LOOK) {
      p.refreshMs = p.low2
      p.every = p.off ? 1 : Math.max(1, Math.floor(TARGET_MS / p.low2 + LEEWAY))
      p.seen = 0
      p.low = p.low2 = Infinity
    }
  }
  if (++p.wait < p.every) return false
  p.wait = 0
  return true
}
