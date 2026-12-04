import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCues, updateCues } from '../src/game/cues.js'

const FPS = 60
const PHRASE_S = 8
const BARS = 4

// Plays phrases ({ technique, emotion }) of PHRASE_S seconds and samples the cues every frame.
function play(phrases) {
  const c = createCues()
  const samples = []
  let t = 0
  phrases.forEach((ph, index) => {
    const info = { index, technique: ph.technique || null, emotion: ph.emotion || 'serene' }
    for (let f = 0; f < PHRASE_S * FPS; f++, t += 1 / FPS) {
      const progress = f / (PHRASE_S * FPS)
      updateCues(c, t, info, progress, BARS)
      samples.push({ t, index, progress, light: c.light, hue: c.hue, warm: c.warm, flash: c.flash, vignette: c.vignette, dim: c.dim })
    }
  })
  return samples
}

const inPhrase = (s, i) => s.filter((x) => x.index === i)

test('a hit flashes on the downbeat and dies away', () => {
  const s = inPhrase(play([{}, { technique: 'hit', emotion: 'triumph' }]), 1)
  assert.ok(s[0].flash > 0.3, 'flash on the first frame of the arrival')
  assert.ok(s[Math.round(1.5 * FPS)].flash < 0.02, 'mostly gone after 1.5 s')
  assert.ok(s[2 * FPS].flash < 0.01)
  for (let i = 1; i < s.length; i++) assert.ok(s[i].flash <= s[i - 1].flash)
  const none = inPhrase(play([{}, {}]), 1)
  assert.ok(none.every((x) => x.flash === 0))
})

test('a riser builds light into the boundary, rising all the way', () => {
  const s = inPhrase(play([{}, { technique: 'riser', emotion: 'tension' }]), 1)
  assert.ok(Math.abs(s[0].light - 1) < 0.01, 'no build at the start')
  const tail = s.filter((x) => x.progress > 0.6)
  for (let i = 1; i < tail.length; i++) assert.ok(tail[i].light >= tail[i - 1].light - 1e-9)
  assert.ok(s[s.length - 1].light > 1.5)
  assert.ok(s[s.length - 1].vignette > s[0].vignette + 0.2, 'the frame closes in')
})

test('a drop dims at once and recovers across the phrase', () => {
  const s = inPhrase(play([{ emotion: 'tension' }, { technique: 'drop', emotion: 'serene' }]), 1)
  assert.ok(s[0].dim <= 0.56 && s[0].vignette >= 0.45)
  assert.ok(s[s.length - 1].dim > 0.95 && s[s.length - 1].vignette < 0.2)
})

test('a lift turns the hue and returns it after the phrase', () => {
  const s = play([{}, { technique: 'lift', emotion: 'wonder' }, {}, {}])
  const lift = inPhrase(s, 1)
  assert.ok(Math.abs(lift[lift.length - 1].hue) > 0.4)
  assert.ok(lift[10].light > 1.1, 'a short swell on the key change')
  const after = inPhrase(s, 3)
  assert.ok(Math.abs(after[after.length - 1].hue) < 0.1, 'back home two phrases later')
})

test('a pedal throbs on every beat', () => {
  const s = inPhrase(play([{}, { technique: 'pedal', emotion: 'tension' }]), 1)
  const framesPerBeat = (PHRASE_S * FPS) / (BARS * 4)
  for (let b = 1; b < BARS * 4 - 1; b++) {
    const onBeat = s[Math.round(b * framesPerBeat)].light
    const offBeat = s[Math.round((b + 0.7) * framesPerBeat)].light
    assert.ok(onBeat > offBeat + 0.05, `beat ${b}`)
  }
})

test('an amen warms toward the cadence', () => {
  const s = inPhrase(play([{ emotion: 'tension' }, { technique: 'amen', emotion: 'serene' }]), 1)
  assert.equal(s[0].warm, 0)
  assert.ok(s[s.length - 1].warm > 0.5)
})

test('melancholy frames the view darker than serene', () => {
  const last = (e) => { const s = play([{ emotion: e }]); return s[s.length - 1] }
  const mel = last('melancholy')
  const ser = last('serene')
  assert.ok(mel.vignette > ser.vignette + 0.2 && mel.dim < ser.dim - 0.1)
})

test('outputs are finite, bounded and deterministic', () => {
  const story = ['riser', 'hit', 'pedal', 'drop', 'lift', 'amen', null].map((technique, i) => ({ technique, emotion: ['tension', 'triumph', 'tension', 'serene', 'wonder', 'serene', 'melancholy'][i] }))
  const a = play(story)
  for (const x of a) {
    for (const k of ['light', 'hue', 'warm', 'flash', 'vignette', 'dim']) assert.ok(Number.isFinite(x[k]), k)
    assert.ok(x.light >= 0.9 && x.light <= 1.7)
    assert.ok(x.flash >= 0 && x.flash <= 0.35)
    assert.ok(x.dim >= 0.55 && x.dim <= 1)
    assert.ok(x.vignette >= 0 && x.vignette <= 0.8)
    assert.ok(x.warm >= 0 && x.warm <= 0.6)
  }
  assert.deepEqual(play(story), a)
})
