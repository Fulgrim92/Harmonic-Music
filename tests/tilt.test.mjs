import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rollOf, createTilt, tiltEvent, updateTilt, leanOf, lowGain, highGain, TILT_FULL } from '../src/game/tilt.js'
import { dialChord, PLAY_MAX, DIAL_MARKS } from '../src/music/plays.js'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { chordAt } from '../src/music/score.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { BANDS } from '../src/music/band.js'
import { ACTION_DIAL, writeInstances } from '../src/game/world.js'
import { runOffline } from '../scripts/lib/offline.mjs'
import { turnPlayer } from '../scripts/lib/player.mjs'

// The phone's rotation and the dial (docs/design-cards/dial.md).

const DEG = 180 / Math.PI
// The angles a sensor reports for a phone reclined by `back` degrees from flat
// and then turned clockwise by `turn` in the plane of its screen.
function sensor(back, turn) {
  const b = back / DEG
  const t = turn / DEG
  const up = [-Math.sin(b) * Math.sin(t), Math.sin(b) * Math.cos(t), Math.cos(b)]
  const beta = Math.asin(up[1])
  return [beta * DEG, Math.atan2(-up[0], up[2]) * DEG]
}

test('the roll is read right at every way of holding the phone', () => {
  for (const back of [30, 45, 60, 80]) for (const turn of [-30, -10, 0, 10, 30]) assert.ok(Math.abs(rollOf(...sensor(back, turn)) * DEG - turn) < 1.5, `${back} ${turn}: ${rollOf(...sensor(back, turn)) * DEG}`)
  // Lying flat: tilting to the right still reads as right, gently.
  assert.ok(rollOf(0, 15) > 0.2 && rollOf(0, -15) < -0.2)
  assert.ok(Math.abs(rollOf(0, 0)) < 1e-9)
})

test('in landscape the roll is measured from the picture, not the phone', () => {
  // Turned a quarter to the left, the right edge is up and the picture is level.
  assert.ok(Math.abs(rollOf(0, -89.9, 90)) < 0.01)
  assert.ok(Math.abs(rollOf(0, 89.9, 270)) < 0.01)
})

test('without a sensor nothing turns on, and a bad reading is ignored', () => {
  const t = createTilt()
  tiltEvent(t, null, null, 0)
  tiltEvent(t, NaN, 3, 0)
  assert.equal(t.on, false)
  tiltEvent(t, 45, 0, 0)
  assert.equal(t.on, true)
  tiltEvent(t, ...sensor(45, 20), 0)
  for (let i = 0; i < 60; i++) updateTilt(t, 1 / 60)
  assert.ok(Math.abs(t.roll * DEG - 20) < 1)
})

test('leaning has a rest zone, and takes nothing away completely', () => {
  assert.equal(Math.abs(leanOf(0.05)), 0)
  assert.equal(leanOf(TILT_FULL), 1)
  assert.equal(leanOf(-2), -1)
  assert.equal(lowGain(-1), 1)
  assert.ok(lowGain(1) >= 0.35 && highGain(-1) >= 0.35)
})

test('the dial answers with tones of the chord, fuller the closer', () => {
  const out = new Float64Array(PLAY_MAX * EVENT_STRIDE)
  for (const band of BANDS) {
    const d = createDirector({ seed: 4, band, build: true })
    for (let i = 0; i < 12; i++) {
      const c = nextCompiled(d)
      for (let k = 0; k < DIAL_MARKS; k++) {
        const pcs = chordAt(c, (k + 1) * 1920).pcs
        let before = 0
        for (const g of [1, 2, 3]) {
          const n = dialChord(out, c, 0, 1, (k + 1) * 1920, k, g)
          assert.ok(n > before && n <= PLAY_MAX)
          before = n
          for (let e = 0; e < n; e++) assert.ok(pcs.includes(out[e * EVENT_STRIDE + 2] % 12) && out[e * EVENT_STRIDE + 2] <= 96)
        }
      }
    }
  }
})

function play(turning, seconds = 420) {
  const steer = turnPlayer((n) => n % 3)
  const seen = []
  const dials = new Set()
  let sprites = 0
  const out = new Float32Array(192 * 12)
  const palette = new Float32Array(64).fill(0.5)
  const run = runOffline({ seed: 3, seconds, render: false, turn: true, steer: (t, w) => {
    const o = steer(t, w)
    o.tilt = turning !== 'none'
    let k = 0
    while (k < w.dial && w.dialGrade[k] >= 0) k++
    o.roll = turning === 'good' && k < w.dial ? w.dialTo[k] + 0.05 : turning === 'poor' && k < w.dial ? w.dialTo[k] * 0.5 : 0
    if (w.dial) {
      dials.add(w.dialAt[0])
      assert.ok(!w.shapes && !w.light && !w.gates && !w.rings)
      assert.equal(w.still, false)
      sprites = Math.max(sprites, writeInstances(w, w.lastFrame, out, 192, palette, t))
    }
    for (let i = 0; i < w.actionCount; i++) if (w.actions[i * 5] === ACTION_DIAL) seen.push(w.actions[i * 5 + 3])
    return o
  } })
  return { run, seen, dials: dials.size, sprites }
}

test('in the world: dials come only with a sensor, and turning to the marks is graded', () => {
  const none = play('none')
  assert.equal(none.dials, 0)
  const good = play('good')
  assert.ok(good.dials >= 4, `${good.dials} dials`)
  assert.equal(good.seen.length, good.dials * DIAL_MARKS)
  assert.ok(good.seen.every((g) => g === 3))
  assert.ok(good.sprites < 192)
  const poor = play('poor')
  assert.ok(poor.seen.length > 0 && poor.seen.some((g) => g < 3))
})

test('in the world: a phone that rests is left in peace', () => {
  const rest = play('rest')
  assert.equal(rest.seen.length, 0)
  assert.ok(rest.dials < play('good').dials)
})
