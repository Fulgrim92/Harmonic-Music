import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGfx, updateGfx, gfxRung, pinGfx, GFX_RUNGS, GFX_PINS } from '../src/game/quality.js'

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
    assert.ok(GFX_RUNGS[i].scale > GFX_RUNGS[i - 1].scale)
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

test('sustained slow frames step down one rung at a time, with a pause between', () => {
  const g = createGfx()
  const rungs = run(g, 60, () => 33.3)
  assert.equal(g.rung, 0)
  assert.equal(g.ups, 0)
  const firstDrop = rungs.find((x) => x.rung < TOP).t
  const secondDrop = rungs.find((x) => x.rung < TOP - 1).t
  assert.ok(firstDrop >= 3000 + 2000 - 40 && firstDrop < 5100, `first drop after warm-up and one window (${firstDrop})`)
  assert.ok(secondDrop - firstDrop >= 4000 + 2000 - 40, `waits before judging again (${secondDrop - firstDrop})`)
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

test('a fixed or pinned rung never changes', () => {
  const fixed = createGfx({ fixed: 1 })
  assert.equal(fixed.rung, GFX_PINS[1])
  assert.equal(gfxRung(fixed).scale, 0.6)
  run(fixed, 30, () => 50)
  assert.equal(fixed.rung, GFX_PINS[1])
  assert.equal(fixed.auto, false)
  const g = createGfx()
  pinGfx(g, 'bench')
  run(g, 30, () => 50)
  assert.equal(g.rung, TOP)
  assert.equal(g.reason, 'bench')
})
