import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAMILIES, FAMILY_ORDER, FIRST_WORLDS } from '../src/music/families.js'
import { createDirector, nextCompiled, setRide, saveJourney, replayJourney } from '../src/music/director.js'
import { RECIPE_IDS } from '../src/music/recipes.js'
import { encodePiece, decodePiece, scorePrint } from '../src/game/share.js'
import { REALMS } from '../src/game/scenery.js'
import { LOOKS } from '../src/game/looks.js'
import { REALM_ART } from '../src/gpu/scene.js'
import { WORLD_NAMES, parseWorlds } from '../src/game/worlds.js'

// The seven worlds (docs/design-cards/seven-worlds.md).

test('every world has its music, its place, its colours and its name', () => {
  assert.equal(FAMILY_ORDER.length, 7)
  assert.deepEqual(FAMILY_ORDER.map((id) => FAMILIES[id].realm), REALMS)
  assert.equal(REALM_ART.length, REALMS.length)
  for (const id of FAMILY_ORDER) {
    assert.equal(LOOKS[id].length, 27, id)
    assert.ok(WORLD_NAMES[id], id)
  }
})

test('the journey passes through all seven worlds in order and comes home', () => {
  const d = createDirector({ seed: 4, worlds: FAMILY_ORDER.length })
  const seen = []
  for (let i = 0; i < 130; i++) {
    const { family } = nextCompiled(d).info
    if (seen[seen.length - 1] !== family) seen.push(family)
  }
  assert.deepEqual(seen.slice(0, 8), [...FAMILY_ORDER, 'lumen'])
  assert.equal(d.diagnostics.length, 0)
})

test('a journey from before the new worlds stays inside the first three', () => {
  const d = createDirector({ seed: 4 })
  for (let i = 0; i < 80; i++) assert.ok(FAMILY_ORDER.indexOf(nextCompiled(d).info.family) < FIRST_WORLDS)
  assert.equal('worlds' in saveJourney(d), false)
})

test('the garden\'s question reads the same backwards, and its answer is the question upside down', () => {
  const degrees = (slot) => FAMILIES.knot.phrases[slot].lead.map((n) => n[2])
  const lengths = FAMILIES.knot.phrases.Aq.lead.map((n) => n[1])
  const q = degrees('Aq')
  assert.deepEqual(q, [...q].reverse())
  assert.deepEqual(lengths, [...lengths].reverse())
  const a = degrees('Aa')
  assert.equal(new Set(q.map((x, i) => x + a[i])).size, 1, 'one mirror line for every note')
})

test('Transcendence returns the first theme', () => {
  assert.deepEqual(FAMILIES.home.motifs.a, FAMILIES.lumen.motifs.a)
})

test('a piece from the later worlds is shared note for note', () => {
  const d = createDirector({ seed: 9, family: 'vault', build: true, worlds: FAMILY_ORDER.length })
  const out = Array.from({ length: 40 }, () => nextCompiled(d))
  assert.ok(out.slice(20).some((c) => c.info.family === 'knot'))
  const journey = JSON.parse(JSON.stringify(saveJourney(d)))
  const back = decodePiece(encodePiece({ journey, from: 20, to: 39 }, scorePrint(out.slice(20))))
  assert.equal(back.journey.worlds, 7)
  assert.equal(scorePrint(replayJourney(back.journey).slice(20, 40)), back.print)
})

test('the worlds reached: only known ones, in journey order, and nothing from a damaged save', () => {
  assert.deepEqual(parseWorlds('["knot","lumen","lumen","mars",3]'), ['lumen', 'knot'])
  for (const bad of [null, '', '{', '{"a":1}', '7', 'x'.repeat(500)]) assert.deepEqual(parseWorlds(bad), [])
})

test('worlds, rules and ridden paths travel together in one link', () => {
  const d = createDirector({ seed: 21, family: 'abyss', build: true, worlds: FAMILY_ORDER.length })
  const out = []
  for (let i = 0; i < 24; i++) {
    if (i % 3 === 1) setRide(d, i - 1, 0b10110101)
    out.push(nextCompiled(d))
  }
  const journey = JSON.parse(JSON.stringify(saveJourney(d)))
  assert.ok(journey.rules === 2 && journey.worlds === 7 && journey.inputs.some((x) => x.ride))
  const back = decodePiece(encodePiece({ journey, from: 0, to: 23 }, scorePrint(out)))
  assert.deepEqual(back.journey.inputs.map((x) => x.ride || 0), journey.inputs.map((x) => x.ride || 0))
  assert.equal(scorePrint(replayJourney(back.journey)), back.print)
})

test('every recipe fits every world without a rejected phrase', () => {
  for (const family of FAMILY_ORDER) for (const recipe of RECIPE_IDS) {
    const d = createDirector({ seed: 3, family, recipe, build: true, worlds: FAMILY_ORDER.length })
    for (let i = 0; i < 14; i++) nextCompiled(d)
    assert.deepEqual(d.diagnostics, [], `${family} ${recipe}`)
  }
})
