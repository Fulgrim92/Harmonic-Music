import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGfx, updateGfx, gfxRung, GFX_RUNGS, GFX_PINS } from '../src/game/quality.js'

const TOP = GFX_RUNGS.length - 1

// Feeds frame intervals from frameAt(t) for the given seconds; returns the rung over time.
function run(g, seconds, frameAt) {
  const rungs = []
  let t = 0
  while (t < seconds * 1000) {
    const dt = frameAt(t)
    t += dt
    updateGfx(g, dt)
    rungs.push({ t, rung: g.rung })
  }
  return rungs
}

test('the ladder drops resolution before detail', () => {
  for (let i = 1; i < GFX_RUNGS.length; i++) {
    // Each rung is sharper, or adds only the four samples.
    assert.ok(GFX_RUNGS[i].scale > GFX_RUNGS[i - 1].scale || (i === TOP && GFX_RUNGS[i].msaa > GFX_RUNGS[i - 1].msaa))
    assert.ok(GFX_RUNGS[i].thin <= GFX_RUNGS[i - 1].thin)
    assert.ok(GFX_RUNGS[i].detail >= GFX_RUNGS[i - 1].detail)
  }
  // The rungs ?gfx pins are the earlier three levels.
  assert.deepEqual(GFX_PINS.map((r) => GFX_RUNGS[r].scale), [0.5, 0.6, 0.75])
})

test('steady 60 FPS, and a 120 Hz screen, keep the top rung', () => {
  for (const dt of [16.7, 8.3]) {
    const g = createGfx()
    run(g, 60, () => dt)
    assert.equal(g.rung, TOP)
    assert.equal(g.downs + g.ups, 0)
  }
})

test('slow frames step down by what they cost, then pause before judging again', () => {
  // 25 ms: a little too slow, one rung at a time.
  const g = createGfx()
  const rungs = run(g, 60, () => 25)
  assert.equal(g.rung, 0)
  assert.equal(g.ups, 0)
  const firstDrop = rungs.find((x) => x.rung < TOP)
  const secondDrop = rungs.find((x) => x.rung < firstDrop.rung)
  assert.equal(firstDrop.rung, TOP - 1)
  assert.ok(firstDrop.t >= 3000 + 2000 - 40 && firstDrop.t < 5100, `first drop after warm-up and one window (${firstDrop.t})`)
  assert.ok(secondDrop.t - firstDrop.t >= 4000 + 2000 - 40, `waits before judging again (${secondDrop.t - firstDrop.t})`)
})

test('a phone far too slow for the top rung is where it belongs within ten seconds', () => {
  // The cost follows the pixels and the samples: 40 ms at the top rung.
  const ms = (r) => 40 * (GFX_RUNGS[r].scale / GFX_RUNGS[TOP].scale) ** 2 * (GFX_RUNGS[r].msaa > 1 ? 1 : 0.6)
  const cost = (g) => Math.max(16.7, ms(g.rung))
  const g = createGfx()
  const rungs = run(g, 120, () => cost(g))
  assert.ok(rungs.find((x) => x.rung < TOP).t < 4200, 'the first drop comes early')
  const settled = rungs.find((x) => x.t >= 10000).rung
  assert.ok(ms(settled) <= 20, `rung ${settled} holds`)
  assert.ok(settled > 0, 'and it does not fall further than needed')
})

test('a session starts where the last one ended, and waits before trying higher', () => {
  const g = createGfx({ start: 2 })
  assert.equal(g.rung, 2)
  const rungs = run(g, 400, () => 16.7)
  const up = rungs.find((x) => x.rung > 2).t
  assert.ok(up >= 60000 && up < 70000, `first step up at ${up}`)
  assert.equal(g.rung, TOP)
  for (const start of [-1, NaN, 1.5, TOP, 99]) assert.equal(createGfx({ start }).rung, TOP, String(start))
  assert.equal(createGfx({ fixed: 1, start: 0 }).rung, GFX_PINS[1])
})

test('it recovers when the frames do, one rung at a time', () => {
  const g = createGfx()
  let slowUntil = 20000
  run(g, 120, (t) => (t < slowUntil ? 33.3 : 16.7))
  assert.equal(g.rung, TOP)
  assert.ok(g.ups >= 1)
  assert.match(g.reason, /recovered/)
})

test('a failed step up doubles the wait, so it cannot flicker', () => {
  // Slow only on the top rung: the controller keeps trying it, ever less often.
  const g = createGfx()
  const rungs = run(g, 600, () => (g.rung === TOP ? 25 : 16.7))
  let changes = 0
  for (let i = 1; i < rungs.length; i++) if (rungs[i].rung !== rungs[i - 1].rung) changes++
  assert.ok(g.upWait >= 64000, `wait grew to ${g.upWait}`)
  // Each try costs one up and one down; with doubling waits (8, 16, 32, 64, 120 s...)
  // ten minutes allow only a handful.
  assert.ok(changes <= 16, `${changes} changes in ten minutes`)
  assert.ok(g.rung >= TOP - 1)
})

test('the Poco as measured only gives up the four samples', () => {
  const g = createGfx()
  run(g, 60, () => (gfxRung(g).msaa > 1 ? 27 : 16.7))
  assert.equal(gfxRung(g).scale, GFX_RUNGS[TOP].scale)
  assert.equal(gfxRung(g).msaa, 1)
})

test('occasional hitches, spikes and the warm-up are ignored', () => {
  const g = createGfx()
  let n = 0
  run(g, 60, (t) => {
    n++
    if (t < 3000) return 40
    if (n % 500 === 0) return 900
    return n % 10 === 0 ? 30 : 16.7
  })
  assert.equal(g.rung, TOP)
})

test('a fixed rung never changes', () => {
  const fixed = createGfx({ fixed: 1 })
  assert.equal(fixed.rung, GFX_PINS[1])
  assert.equal(gfxRung(fixed).scale, 0.6)
  run(fixed, 30, () => 50)
  assert.equal(fixed.rung, GFX_PINS[1])
  assert.equal(fixed.auto, false)
})

test('frames that are all beyond the spike limit still count', () => {
  const g = createGfx()
  run(g, 60, () => 400)
  assert.equal(g.rung, 0)
})
