import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, setMood, setSwell, setAnswer, setPeak, setPulse, setBand, setDialect, requestTravel, saveJourney, replayJourney, createReplayDirector, INTENTS } from '../src/music/director.js'
import { createRng, rngNext } from '../src/music/rng.js'
import { encodePiece, decodePiece, scorePrint } from '../src/game/share.js'
import { addPiece, parsePieces, collection, PIECES_MAX } from '../src/game/pieces.js'
import { BLOOM_IDS, BLOOMS } from '../src/music/blooms.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { PULSES } from '../src/music/pulse.js'
import { BANDS } from '../src/music/band.js'
import { DIALECTS } from '../src/music/dialect.js'
import { RECIPE_IDS } from '../src/music/recipes.js'

// Sharing and the collection (docs/design-cards/collection-and-sharing.md).

function play(seed, phrases, options = {}) {
  const d = createDirector({ seed, build: true, ...options })
  const rng = createRng(seed * 17 + 3)
  const pick = (list) => list[Math.floor(rngNext(rng) * list.length)]
  const out = []
  for (let i = 0; i < phrases; i++) {
    if (rngNext(rng) < 0.5) setIntent(d, pick([...INTENTS, 'release']))
    if (rngNext(rng) < 0.1) requestTravel(d)
    if (rngNext(rng) < 0.15) { setPulse(d, pick(PULSES)); setBand(d, pick(BANDS)); setDialect(d, pick(DIALECTS)) }
    setMood(d, rngNext(rng) * 2 - 1)
    if (rngNext(rng) < 0.2) setAnswer(d)
    setSwell(d, rngNext(rng) < 0.5)
    setPeak(d, rngNext(rng) < 0.2)
    out.push(nextCompiled(d))
  }
  return { d, out }
}

test('a link gives back the same journey and the same notes', () => {
  for (const [seed, options] of [[1, {}], [7, { family: 'river', atlas: ['opening', 'counterpoint', 'mirror'] }], [4000000000, { family: 'vault', band: 'combo', pulse: 'swing', dialect: 'extended' }], [3, { build: false, ensemble: 'brass' }]]) {
    const { d, out } = play(seed, 40, options)
    const piece = { journey: JSON.parse(JSON.stringify(saveJourney(d))), from: 25, to: 38 }
    const text = encodePiece(piece, scorePrint(out.slice(25, 39)))
    assert.match(text, /^[\w-]+$/)
    assert.ok(text.length < 300, `${text.length} characters`)
    const back = decodePiece(text)
    assert.deepEqual(back.journey, { ...piece.journey, inputs: piece.journey.inputs.slice(0, 39) })
    assert.equal(scorePrint(replayJourney(back.journey).slice(back.from, back.to + 1)), back.print)
  }
})

test('pieces kept before moods were rounded are shared exactly', () => {
  const { d } = play(5, 12)
  const journey = saveJourney(d)
  journey.inputs.forEach((x, i) => { x.mood = Math.sin(i) })
  const back = decodePiece(encodePiece({ journey, from: 0, to: 11 }, 1))
  assert.deepEqual(back.journey.inputs, journey.inputs)
})

test('what the format cannot hold is refused, not changed', () => {
  const { d } = play(5, 6)
  const j = saveJourney(d)
  for (const bad of [{ atlas: Array(9).fill('mirror') }, { seed: -3 }, { seed: 2 ** 60 }, { idioms: [] }, { recipe: 'mirror' }, { family: 'nowhere' }]) assert.equal(encodePiece({ journey: { ...j, ...bad }, from: 0, to: 5 }, 1), null)
})

test('a damaged link never throws, and what it still opens can be replayed', () => {
  const { d } = play(2, 20)
  const text = encodePiece({ journey: saveJourney(d), from: 5, to: 19 }, 123)
  for (let n = 0; n < text.length; n++) assert.equal(decodePiece(text.slice(0, n)), null, `cut at ${n}`)
  for (const bad of [null, '', '%', 'A', `${text}AAAA`, 'x'.repeat(20000), '<b>']) assert.equal(decodePiece(bad), null)
  const rng = createRng(9)
  for (let k = 0; k < 300; k++) {
    const i = Math.floor(rngNext(rng) * text.length)
    const got = decodePiece(text.slice(0, i) + 'AZaz09-_'[k % 8] + text.slice(i + 1))
    if (got !== null && k % 10 === 0) replayJourney(got.journey)
  }
})

test('links already sent keep their meaning', () => {
  // A fixed link. If this fails, the format changed: give it a new version and keep reading this one.
  const cards = { pulse: 'swing', band: 'combo', dialect: 'extended' }
  assert.deepEqual(decodePiece('AawCBQEKAgkCAgEAAe--rd4Cfeh9AhEC'), {
    from: 0, to: 1, print: 0xdeadbeef,
    journey: {
      v: 1, seed: 300, family: 'river', autoTravel: true, movementPhrases: 10, idioms: null, ensemble: 'orchestra', recipe: null, ...cards, build: true, atlas: ['opening', 'mirror'], complete: true,
      inputs: [
        { pending: 'texture', travel: null, mood: 0.25, answer: false, swell: false, ...cards, peak: false },
        { pending: null, travel: 'vault', mood: 0.25, answer: true, swell: false, ...cards, band: 'machine', peak: true },
      ],
    },
  })
})

test('listening to a piece someone sent discovers nothing', () => {
  let seen = 0
  for (let seed = 1; seed < 12; seed++) {
    const { d, out } = play(seed, 40)
    if (!out.some((c) => c.info.discovered)) continue
    seen++
    assert.ok(createReplayDirector(saveJourney(d), 0, 39).replay.every((c) => !c.info.discovered))
  }
  assert.ok(seen > 0)
})

test('every card, place and recipe of the game has a place in the format', () => {
  const base = { v: 1, seed: 1, family: 'lumen', autoTravel: true, movementPhrases: 10, idioms: null, ensemble: 'orchestra', recipe: null, pulse: 'straight', band: 'orchestra', dialect: 'romantic', build: true, atlas: RECIPE_IDS.slice(), complete: true }
  const inputs = []
  for (const travel of [null, ...FAMILY_ORDER]) for (const pulse of PULSES) for (const band of BANDS) for (const dialect of DIALECTS) inputs.push({ pending: null, travel, mood: 0, answer: false, swell: false, pulse, band, dialect, peak: false })
  assert.deepEqual(decodePiece(encodePiece({ journey: { ...base, inputs }, from: inputs.length - 50, to: inputs.length - 1 }, 0)).journey.inputs, inputs)
})

test('the newest piece of each peak stays; the oldest of the rest makes room', () => {
  let list = []
  let id = 0
  for (const bloom of BLOOM_IDS) list = addPiece(list, { id: id++, bloom })
  for (let i = 0; i < 30; i++) list = addPiece(list, { id: id++, bloom: i % 3 ? null : BLOOM_IDS[0] })
  assert.equal(list.length, PIECES_MAX)
  assert.equal(list[0].id, id - 1)
  for (const bloom of BLOOM_IDS) assert.ok(list.some((p) => p.bloom === bloom), bloom)
  assert.deepEqual(list.map((p) => p.id), list.map((p) => p.id).sort((a, b) => b - a))
})

test('the collection: found, a clue, or a gate; older pieces are recognised by their title', () => {
  const { d } = play(5, 6)
  const [old] = parsePieces(JSON.stringify([{ id: 1, title: `${BLOOMS['combo-bells'].name} · Lumen · Jazz`, from: 0, to: 5, journey: saveJourney(d) }]))
  assert.equal(old.bloom, 'combo-bells')
  const cells = collection(['combo-bells'], [old], 'orchestra')
  assert.deepEqual(cells.map((c) => c.id).sort(), BLOOM_IDS.slice().sort())
  const at = (id) => cells.find((c) => c.id === id)
  assert.equal(at('combo-bells').piece, old)
  assert.deepEqual([at('combo-bells').state, at('combo-choir').state, at('orchestra-choir').state, at('machine-choir').state], ['found', 'clue', 'clue', 'gate'])
})
