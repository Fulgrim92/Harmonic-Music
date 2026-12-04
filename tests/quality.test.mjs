import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGfx, updateGfx, GFX_LEVELS } from '../src/game/quality.js'

// Feeds frame intervals from frameAt(t) for the given seconds; returns the level over time.
function run(g, seconds, frameAt) {
  const levels = []
  let t = 0
  while (t < seconds * 1000) {
    const dt = frameAt(t)
    t += dt
    updateGfx(g, dt)
    levels.push({ t, level: g.level })
  }
  return levels
}

test('steady 60 FPS, and a 120 Hz screen, keep the top level', () => {
  for (const dt of [16.7, 8.3]) {
    const g = createGfx()
    run(g, 60, () => dt)
    assert.equal(g.level, GFX_LEVELS.length - 1)
    assert.equal(g.steps, 0)
  }
})

test('sustained slow frames step down one level at a time, with a pause between', () => {
  const g = createGfx()
  const levels = run(g, 30, () => 33.3)
  assert.equal(g.level, 0)
  const firstDrop = levels.find((x) => x.level < 2).t
  const secondDrop = levels.find((x) => x.level < 1).t
  assert.ok(firstDrop >= 3000 + 2000 - 40 && firstDrop < 5100, `first drop after warm-up and one window (${firstDrop})`)
  assert.ok(secondDrop - firstDrop >= 4000 + 2000 - 40, `waits before judging again (${secondDrop - firstDrop})`)
})

test('it stops stepping once the frames recover', () => {
  const g = createGfx()
  // Slow at the high level only: one step down fixes it.
  run(g, 40, () => (g.level === 2 ? 25 : 16.7))
  assert.equal(g.level, 1)
  assert.equal(g.steps, 1)
  assert.match(g.reason, /% of frames over 20 ms/)
})

test('occasional hitches, spikes and the warm-up are ignored', () => {
  const g = createGfx()
  // Slow during the first 3 s (loading), then a 1-in-10 hitch and rare long pauses.
  let n = 0
  run(g, 60, (t) => {
    n++
    if (t < 3000) return 40
    if (n % 500 === 0) return 900
    return n % 10 === 0 ? 30 : 16.7
  })
  assert.equal(g.level, 2)
})

test('a fixed level never changes and it never steps up', () => {
  const fixed = createGfx({ fixed: 1 })
  run(fixed, 30, () => 50)
  assert.equal(fixed.level, 1)
  assert.equal(fixed.auto, false)
  const g = createGfx()
  run(g, 15, () => 33.3)
  const low = g.level
  run(g, 60, () => 8)
  assert.equal(g.level, low)
})
