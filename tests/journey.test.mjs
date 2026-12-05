import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, cancelIntent, setMood, setAnswer, setSwell, requestTravel, saveJourney, replayJourney, journeyError, INTENTS } from '../src/music/director.js'
import { createRng, rngNext } from '../src/music/rng.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'

// Save, reload and replay (milestone C gate C2; design doc §9 "Save the art").

function play(phrases, seed, atlas = []) {
  const d = createDirector({ seed, family: 'river', atlas })
  const rng = createRng(seed * 31 + 1)
  const out = []
  for (let i = 0; i < phrases; i++) {
    const r = rngNext(rng)
    if (r < 0.35) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
    else if (r < 0.4) { setIntent(d, 'texture'); cancelIntent(d) }
    if (rngNext(rng) < 0.08) requestTravel(d)
    setMood(d, Math.sin(i * 0.37 + seed) * 0.95)
    if (rngNext(rng) < 0.3) setAnswer(d)
    setSwell(d, rngNext(rng) < 0.5)
    out.push(nextCompiled(d))
  }
  return { d, out }
}

test('a saved journey replays to the identical score and event order', () => {
  for (const seed of [1, 4, 9]) {
    const { d, out } = play(70, seed, seed === 9 ? ['mirror'] : [])
    const text = JSON.stringify(saveJourney(d))
    const replay = replayJourney(JSON.parse(text))
    assert.equal(replay.length, out.length)
    let events = 0
    for (let i = 0; i < out.length; i++) {
      assert.equal(replay[i].eventCount, out[i].eventCount, `seed ${seed} phrase ${i}`)
      assert.deepEqual(Array.from(replay[i].events.subarray(0, out[i].eventCount * EVENT_STRIDE)), Array.from(out[i].events.subarray(0, out[i].eventCount * EVENT_STRIDE)))
      assert.deepEqual(replay[i].info, out[i].info)
      events += out[i].eventCount
    }
    assert.ok(events > 1000)
    // The journey went somewhere: travel, intents and recipes all happened.
    assert.ok(new Set(out.map((c) => c.info.family)).size >= 2, 'travelled')
    assert.ok(out.some((c) => c.info.recipe), 'a recipe happened')
  }
})

test('a journey is small and checked before replay', () => {
  const { d } = play(100, 2)
  const j = saveJourney(d)
  assert.ok(JSON.stringify(j).length < 20000, `size ${JSON.stringify(j).length}`)
  assert.equal(journeyError(j), null)
  const broken = [
    { ...j, v: 2 }, { ...j, seed: 1.5 }, { ...j, family: 'nowhere' }, { ...j, atlas: ['bogus'] },
    { ...j, inputs: j.inputs.concat([{ pending: 'shout', travel: null, mood: 0, answer: false, swell: false }]) },
    { ...j, inputs: j.inputs.concat([{ pending: null, travel: null, mood: 5, answer: false, swell: false }]) },
    { ...j, complete: false }, { ...j, movementPhrases: -1 }, null,
  ]
  for (const b of broken) {
    assert.ok(journeyError(b) !== null)
    assert.throws(() => replayJourney(b))
  }
})
