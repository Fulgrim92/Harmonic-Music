import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createStyleView, updateStyleView, pulseLook, STYLE_FLOATS, SKY_RINGS } from '../src/game/styleview.js'
import { SKY_FLOATS, STYLE_AT } from '../src/gpu/common.js'
import { STYLE_FIELDS } from '../src/gpu/style.js'
import { KIND_STYLE, perspective } from '../src/game/world.js'
import { PULSES } from '../src/music/pulse.js'
import { BANDS } from '../src/music/band.js'
import { DIALECTS } from '../src/music/dialect.js'

const LOOK = 24
const BAR = 1920
const CHORD = [1, 0.2, 0.2]
const phrase = (index, slot = 'A', pulse = 'straight', band = 'orchestra', dialect = 'romantic') => ({ index, slot, pulse, band, dialect })
const step = (v, info, tick = 0, { score = 0.4, sprites = [], dt = 1 / 60 } = {}) => updateStyleView(v, dt, info, tick, score, Float32Array.from(sprites.flat()), sprites.length, 0, 0.5, 800, CHORD, 0)
const gate = (x, y, sign, alpha = 1) => [x, y, 0, 0.21, 1, 1, 1, alpha, KIND_STYLE, 0, 0, sign]

test('the numbers fill exactly what the shaders declare', () => {
  const vec4s = [...STYLE_FIELDS.matchAll(/array<vec4f, (\d+)>/g)].reduce((n, m) => n + Number(m[1]), 1)
  assert.equal(STYLE_FLOATS, vec4s * 4)
  assert.equal(SKY_FLOATS, STYLE_AT + STYLE_FLOATS)
})

test('the plain style leaves the picture as it was', () => {
  const v = createStyleView()
  for (const tick of [0, 333, 7000]) {
    step(v, phrase(0), tick, { score: 0.37 })
    assert.equal(v.plain, true)
    assert.ok(Math.abs(v.light - 0.37) < 1e-6, 'the light of the notes')
    assert.deepEqual([v.surge, v.lilt, v.lamps, v.lines], [0, 0, 0, 0])
  }
  step(v, null, 0, { score: 0 })
  assert.equal(v.plain, true, 'also before anything plays')
})

test('every pulse moves the world in its own way, on its beats', () => {
  const at = (p, beat) => { const o = new Float32Array(12); pulseLook(p, beat, 0, 1, o, 0); return o }
  const seen = new Set()
  for (const p of PULSES) {
    const o = [0, 0.5, 1, 1.7, 2, 3].flatMap((b) => [...at(p, b)])
    assert.ok(o.every(Number.isFinite))
    seen.add(o.join())
    // Four bars later everything stands where it stood.
    at(p, 1.3).forEach((x, k) => assert.ok(Math.abs(x - at(p, 17.3)[k]) < 1e-4, `${p} repeats with the phrase`))
  }
  assert.equal(seen.size, PULSES.length)
  // The wave reaches the player (phase 0) and the light jumps on the stroke.
  for (const [p, beats] of [['four', [0, 1, 2, 3]], ['swing', [1, 3]], ['half', [2]]]) {
    for (const b of beats) {
      assert.ok(at(p, b)[0] < 1e-6, `${p} arrives on beat ${b + 1}`)
      assert.ok(at(p, b)[8] > at(p, b - 0.05 + 4)[8] + 0.2, `${p} lights up on beat ${b + 1}`)
    }
  }
})

test('the light never flashes faster than three times a second', () => {
  for (const p of PULSES) {
    let jumps = 0
    const o = new Float32Array(12)
    let last = 1
    for (let i = 0; i < 1600; i++) {
      pulseLook(p, i / 100, 0, 1, o, 0)
      if (o[8] - last > 0.3) jumps++
      last = o[8]
    }
    // 16 beats at the fastest tempo of a phrase, about 140 a minute.
    assert.ok(jumps / ((16 * 60) / 140) <= 3, `${p}: ${jumps} in four bars`)
  }
})

test('asking for less motion calms the movement', () => {
  for (const p of PULSES) {
    const a = createStyleView()
    const b = createStyleView({ calm: true })
    step(a, phrase(0, 'A', p), 700)
    step(b, phrase(0, 'A', p), 700)
    assert.ok(Math.abs(b.surge) <= 0.3 * Math.abs(a.surge) + 1e-9)
    assert.ok(Math.abs(b.data[14]) <= 0.3 * Math.abs(a.data[14]) + 1e-9 && Math.abs(b.data[15]) <= 0.3 * Math.abs(a.data[15]) + 1e-9)
  }
})

test('a drawn gate is a window onto the style with its card, where it stands', () => {
  const v = createStyleView()
  step(v, phrase(0, 'C~', 'swing'), 5000, { sprites: [gate(-0.66, 0, 8 + 2), gate(0.66, 0, 16 + 1), gate(0, 0.5, 3, 0)] })
  assert.equal(v.data[STYLE_FLOATS - 1], 3)
  assert.equal(v.plain, false)
  const look = (i) => v.data.subarray(i * LOOK, (i + 1) * LOOK)
  assert.ok(Math.abs(look(1)[2] - 0.21 * perspective(0) * 0.5) < 1e-6, 'as wide as its ring')
  assert.ok(look(1)[0] < -0.1 && look(2)[0] > 0.1)
  assert.deepEqual([...look(1).subarray(8, 12)], [0, 1, 0, 0], 'Machine')
  assert.deepEqual([...look(2).subarray(8, 12)], [0, 0, 1, 0], 'Extended')
  assert.equal(look(1)[5], look(0)[5], 'the other cards stay')
  assert.equal(look(3)[2], 0, 'closed while its light is out')
})

test('a new style spreads over one bar from the gate that was flown through', () => {
  const v = createStyleView()
  step(v, phrase(0), 0)
  step(v, phrase(1, 'C~'), 7000, { sprites: [gate(-0.55, 0.1, 4), gate(0.55, 0.1, 8 + 2)] })
  const at = v.data[2 * LOOK]
  step(v, phrase(1, 'C~'), 7600)
  let last = 0
  for (let tick = 0; tick < BAR; tick += 120) {
    step(v, phrase(2, 'A', 'straight', 'machine'), tick)
    assert.equal(v.data[STYLE_FLOATS - 1], 1)
    assert.ok(Math.abs(v.data[LOOK] - at) < 1e-6, 'around the gate')
    assert.ok(v.data[LOOK + 2] > last)
    last = v.data[LOOK + 2]
    assert.equal(v.data[9], 0, 'outside it is still the old light')
    assert.equal(v.data[LOOK + 9], 1)
  }
  step(v, phrase(2, 'A', 'straight', 'machine'), BAR)
  assert.ok(last > 0.6, 'almost the whole picture')
  assert.equal(v.data[STYLE_FLOATS - 1], 0)
  assert.equal(v.data[9], 1)
  assert.equal(v.lines, 1)
})

test('every finished turn hangs a ring in the sky, the newest first', () => {
  const v = createStyleView()
  step(v, phrase(0), 0)
  const at = STYLE_FLOATS - 4
  assert.equal(v.data[at], 0)
  for (let t = 1; t <= SKY_RINGS + 3; t++) {
    const band = BANDS[t % 3]
    step(v, phrase(2 * t - 1, 'C~', 'four', band, DIALECTS[t % 3]), 0)
    assert.equal(v.data[at], Math.min(t, SKY_RINGS))
    const newest = [...v.data.subarray(at - SKY_RINGS * 4, at - SKY_RINGS * 4 + 4)]
    assert.equal(newest[3], 4, 'broken into four arcs by its pulse')
    if (band === 'machine') assert.ok(newest[2] > newest[0], 'blue for the Machine')
    step(v, phrase(2 * t - 1, 'C~', 'four', band, DIALECTS[t % 3]), 900)
    assert.equal(v.data[at], Math.min(t, SKY_RINGS), 'once per rest')
    step(v, phrase(2 * t, 'A', 'four', band, DIALECTS[t % 3]), 0)
  }
  for (let i = 0; i < 200; i++) step(v, phrase(99), 5000)
  assert.equal(v.data[at + 1], 0, 'the newest has arrived')
})

test('all 45 styles look different and stay in range', () => {
  const seen = new Set()
  for (const p of PULSES) for (const b of BANDS) for (const c of DIALECTS) {
    const v = createStyleView()
    for (let tick = 0; tick < 7680; tick += 97) {
      step(v, phrase(0, 'A', p, b, c), tick)
      assert.ok(v.data.every(Number.isFinite))
      assert.ok(v.light >= 0 && v.light <= 1 && Math.abs(v.surge) < 0.5 && Math.abs(v.lilt) < 0.03)
    }
    step(v, phrase(0, 'A', p, b, c), 700)
    seen.add([...v.data.subarray(4, LOOK)].join())
  }
  assert.equal(seen.size, 45)
})
