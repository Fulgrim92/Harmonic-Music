import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPacer, paceFrame } from '../src/game/pacer.js'

// Pictures drawn per second on a screen of `hz`, after the first second; jitter in ms.
function drawn(hz, { jitter = 0, off = false, p = createPacer({ off }) } = {}) {
  let n = 0
  for (let k = 0; k < hz * 5; k++) {
    const t = (k * 1000) / hz + jitter * Math.sin(k * 12.9)
    if (paceFrame(p, t) && t >= 1000) n++
  }
  return n / 4
}

test('every screen draws at 60 a second or a little above, evenly', () => {
  for (const [hz, want] of [[60, 60], [90, 90], [120, 60], [144, 72], [240, 60]]) {
    for (const jitter of [0, 0.15]) assert.ok(Math.abs(drawn(hz, { jitter }) - want) <= 1, `${hz} Hz, jitter ${jitter}: ${drawn(hz, { jitter })}`)
  }
})

test('switched off it draws every refresh', () => {
  assert.ok(Math.abs(drawn(120, { off: true }) - 120) <= 1)
})

test('it follows a screen that changes its refresh rate', () => {
  const p = createPacer()
  let t = 0
  const run = (ms, count) => { let n = 0; for (let k = 0; k < count; k++) { t += ms; if (paceFrame(p, t)) n++ } return n }
  run(1000 / 120, 200)
  assert.equal(p.every, 2)
  run(1000 / 60, 100)
  assert.equal(p.every, 1)
  assert.equal(run(1000 / 60, 100), 100)
})

test('a 120 Hz screen the GPU cannot keep up with is still paced', () => {
  // Frames that take two refreshes, with a few that make it in one.
  const p = createPacer()
  let t = 0
  for (let k = 0; k < 200; k++) { t += k % 5 === 0 ? 1000 / 120 : 1000 / 60; paceFrame(p, t) }
  assert.equal(p.every, 2)
})
