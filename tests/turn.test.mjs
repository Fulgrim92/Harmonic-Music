import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, setPeak, saveJourney, replayJourney, journeyError, INTENTS } from '../src/music/director.js'
import { ROOM, LAYER_MAX, addLayer, levelsOf, openShapes, peakFrom, peakBy, buildArrangement } from '../src/music/build.js'
import { PULSES } from '../src/music/pulse.js'
import { BANDS } from '../src/music/band.js'
import { DIALECTS } from '../src/music/dialect.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'
import { createTutorial, updateTutorial, explainRoom, LIGHT_CAPTION, ROOM_CAPTION, KNOWN_ALL } from '../src/game/tutorial.js'
import { createWorld, KIND_LIGHT, writeInstances } from '../src/game/world.js'
import { runOffline } from '../scripts/lib/offline.mjs'
import { turnPlayer } from '../scripts/lib/player.mjs'

// The turn (docs/design-cards/the-turn.md).

// pick(ask, turnIndex) returns an intent or null; the light is taken when `light`.
function play(phrases, options, { pick = (ask, i) => ask.shapes[i % ask.shapes.length], light = true } = {}) {
  const d = createDirector({ build: true, ...options })
  const out = []
  let ask = null
  for (let i = 0; i < phrases; i++) {
    if (ask && ask.shapes) { const k = pick(ask, i); if (k) setIntent(d, k) } else if (ask && ask.peak && light) setPeak(d, true)
    const c = nextCompiled(d)
    ask = c.info.ask
    out.push(c)
  }
  return { d, out }
}
const notes = (c) => JSON.stringify(c.plan.tracks.map((t) => [t.role, t.patch, t.notes.map((n) => [n[0], n[2]])]))

test('there is room for four layers, two of a kind; the oldest makes room, the composer\'s first', () => {
  const layers = []
  for (const k of ['texture', 'foundation', 'texture', 'ornament']) assert.equal(addLayer(layers, k), null)
  assert.equal(addLayer(layers, 'texture'), null)
  assert.equal(layers.length, ROOM)
  assert.deepEqual(openShapes(layers, INTENTS).sort(), ['foundation', 'ornament'])
  assert.equal(addLayer(layers, 'foundation'), 'texture')
  assert.deepEqual(levelsOf(layers), { foundation: 2, texture: 1, ornament: 1 })
  const mixed = []
  addLayer(mixed, 'ornament')
  addLayer(mixed, 'texture', true)
  addLayer(mixed, 'ornament')
  addLayer(mixed, 'foundation')
  assert.equal(addLayer(mixed, 'foundation'), 'texture')
  // The oldest is of the same kind: another kind goes, so the pick still adds.
  const same = ['texture', 'ornament', 'ornament', 'foundation'].map((kind) => ({ kind, auto: false }))
  assert.equal(addLayer(same, 'texture'), 'ornament')
})

test('every kind of layer changes the arrangement at each level, in every pulse', () => {
  for (const pulse of PULSES) for (const texture of [1, 2]) {
    const at = (n) => JSON.stringify(buildArrangement({ foundation: 0, ornament: 0, texture: n }, pulse, 'Aq', false))
    assert.notEqual(at(texture), at(texture - 1), pulse)
  }
})

test('every phrase of the turn passes the validator in every style, with and without a player', () => {
  for (const family of FAMILY_ORDER) for (const pulse of PULSES) for (const band of BANDS) for (const dialect of DIALECTS) {
    for (const seed of [1, 2]) {
      const { d } = play(30, { seed, family, pulse, band, dialect }, seed === 1 ? {} : { pick: () => null, light: false })
      assert.deepEqual(d.diagnostics, [], `${family} ${pulse} ${band} ${dialect} ${seed}`)
    }
  }
})

test('nine in ten picks change what is played, still two phrases later', () => {
  let picks = 0
  let same = 0
  for (const seed of [1, 2, 3, 4]) for (const pulse of PULSES) {
    const d = createDirector({ build: true, seed, pulse })
    let ask = null
    for (let i = 0; i < 40; i++) {
      if (ask && ask.shapes) {
        const without = structuredClone(d)
        without.chose = true
        setIntent(d, ask.shapes[(i * 7 + seed) % ask.shapes.length])
        const c = structuredClone(d)
        picks++
        if (notes(nextCompiled(c)) === notes(nextCompiled(without)) || notes(nextCompiled(c)) === notes(nextCompiled(without))) same++
      } else if (ask && ask.peak) setPeak(d, true)
      ask = nextCompiled(d).info.ask
    }
  }
  assert.ok(picks > 150, `${picks} picks`)
  assert.ok(same / picks <= 0.1, `${same} of ${picks} picks changed nothing`)
})

test('each turn peaks just before its rest, and only the peak is a triumph', () => {
  for (const light of [true, false]) for (const seed of [1, 5, 8]) {
    const { out } = play(90, { seed }, { light })
    let turns = 0
    let last = -1
    out.forEach((c, i) => {
      if (c.info.emotion === 'triumph') assert.equal(c.info.peak, 'set')
      if (!c.info.gates) return
      assert.equal(out[i - 1].info.peak, light ? 'set' : 'gentle', `seed ${seed} phrase ${i}`)
      assert.ok(i - last <= peakBy(1) + 2, `a turn of ${i - last}`)
      last = i
      turns++
      // The rest is bare, and so is the start of the next turn.
      assert.deepEqual(c.info.layers, [])
      if (out[i + 1]) assert.ok(out[i + 1].info.layers.length <= 1)
    })
    assert.ok(turns >= 5, `${turns} turns`)
  }
})

test('the light is not accepted before its time', () => {
  const d = createDirector({ build: true, seed: 3 })
  for (let i = 0; i < peakFrom(0); i++) { setPeak(d, true); assert.equal(nextCompiled(d).info.peak, null, `phrase ${i}`) }
})

test('someone who chooses nothing still gets layers and a gentle peak', () => {
  const { out } = play(40, { seed: 6 }, { pick: () => null, light: false })
  const peaks = out.filter((c) => c.info.peak)
  assert.ok(peaks.length >= 2)
  for (const c of peaks) { assert.equal(c.info.peak, 'gentle'); assert.equal(c.info.layers.length, 2) }
})

test('a journey with its peaks replays exactly; older journeys keep the old rules', () => {
  const { d, out } = play(50, { seed: 11 })
  const saved = JSON.parse(JSON.stringify(saveJourney(d)))
  assert.equal(journeyError(saved), null)
  const again = replayJourney(saved)
  assert.equal(again.length, out.length)
  again.forEach((c, i) => {
    assert.deepEqual(c.info, out[i].info)
    assert.deepEqual(Array.from(c.events.subarray(0, c.eventCount * EVENT_STRIDE)), Array.from(out[i].events.subarray(0, out[i].eventCount * EVENT_STRIDE)))
  })
  assert.equal(typeof journeyError({ ...saved, inputs: [{ ...saved.inputs[0], peak: 3 }, ...saved.inputs.slice(1)] }), 'string')
  const old = createDirector({ seed: 2 })
  for (let i = 0; i < 12; i++) nextCompiled(old)
  const j = JSON.parse(JSON.stringify(saveJourney(old)))
  delete j.build
  assert.equal(replayJourney(j)[3].info.ask, undefined)
})

test('in the world: playing fills the ring, the light comes alone, and taking it sets off the peak', () => {
  let alone = true
  let seen = false
  let rose = 0
  const steer = turnPlayer((n) => n % 3)
  const run = runOffline({ seed: 2, seconds: 330, render: false, turn: true, steer: (t, w) => {
    let light = false
    let other = false
    for (let i = 0; i < w.kind.length; i++) if (w.inGroup[i] && w.state[i] === 1) { if (w.kind[i] === KIND_LIGHT) light = true; else if (w.kind[i] < 3) other = true }
    if (light) { seen = true; if (other) alone = false }
    rose = Math.max(rose, w.ring)
    return steer(t, w)
  } })
  assert.ok(seen && alone)
  assert.equal(rose, 1)
  const peaks = run.phrases.map((c) => c.info.peak).filter(Boolean)
  assert.ok(peaks.length >= 2)
  assert.ok(peaks.every((p) => p === 'set'), peaks.join())
})

test('in the world: a light that is ignored returns, and the peak then comes by itself', () => {
  const run = runOffline({ seed: 2, seconds: 200, render: false, turn: true, steer: turnPlayer((n) => n % 3, { light: false }) })
  assert.equal(run.phrases.map((c) => c.info.peak).find(Boolean), 'gentle')
})

test('the ring draws nothing unless the turn is on, and fits the sprite budget', () => {
  const w = createWorld({ seed: 1, sampleRate: 48000 })
  const out = new Float32Array(192 * 16)
  const palette = new Float32Array(64).fill(0.5)
  const before = writeInstances(w, 0, out, 192, palette, 0)
  w.turn = true
  assert.equal(writeInstances(w, 0, out, 192, palette, 0) - before, 24)
})

test('the light and the first replaced layer are explained once', () => {
  const tut = createTutorial({ active: false, lessons: false, known: 0 })
  const w = createWorld({ seed: 1, sampleRate: 48000 })
  updateTutorial(tut, 0.5, w)
  explainRoom(tut, 1)
  updateTutorial(tut, 1.1, w)
  assert.equal(tut.text, ROOM_CAPTION)
  w.light = true
  w.kind[0] = KIND_LIGHT
  w.state[0] = 1
  updateTutorial(tut, 1.5, w)
  updateTutorial(tut, 1.6, w)
  assert.equal(tut.text, LIGHT_CAPTION)
  assert.equal(tut.known, 48)
  assert.equal(createTutorial({ active: false, known: KNOWN_ALL }).known, 127)
})
