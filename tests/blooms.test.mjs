import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, nextFrom, setIntent, setPeak, saveJourney, createReplayDirector } from '../src/music/director.js'
import { BLOOMS, BLOOM_IDS, BLOOM_KINDS, bloomFor, bloomClue, parseBlooms } from '../src/music/blooms.js'
import { fitOffers, CARD_VALUES } from '../src/music/gates.js'
import { makePiece, addPiece, parsePieces, PIECES_MAX } from '../src/game/pieces.js'
import { runOffline } from '../scripts/lib/offline.mjs'
import { turnPlayer } from '../scripts/lib/player.mjs'
import { FAMILY_ORDER } from '../src/music/families.js'
import { PULSES } from '../src/music/pulse.js'
import { BANDS } from '../src/music/band.js'
import { DIALECTS } from '../src/music/dialect.js'

// Blooms, gates that answer, and finished pieces (docs/design-cards/blooms.md).

const PAIRS = BLOOM_KINDS

// Plays one turn doubling two kinds, sets off the peak, and goes on to the rest.
function turn(options, kinds, turns = 1) {
  const d = createDirector({ build: true, autoTravel: false, ...options })
  const out = []
  let ask = null
  let n = 0
  for (let i = 0; i < 16 * turns && out.filter((c) => c.info.gates).length < turns; i++) {
    if (ask && ask.shapes) { const k = kinds.filter((x) => ask.shapes.includes(x)); if (k.length && d.layers.length < 4) setIntent(d, k[n++ % k.length]) } else if (ask && ask.peak && d.layers.length === 4) setPeak(d, true)
    const c = nextCompiled(d)
    ask = c.info.ask
    out.push(c)
  }
  return { d, out }
}

test('two kinds doubled name a bloom; anything else is a plain peak', () => {
  assert.equal(bloomFor({ foundation: 2, texture: 0, ornament: 2 }, 'combo'), 'combo-engine')
  assert.equal(bloomFor({ foundation: 2, texture: 1, ornament: 1 }, 'combo'), null)
  assert.equal(BLOOM_IDS.length, 9)
  assert.equal(new Set(BLOOM_IDS.map((id) => BLOOMS[id].name)).size, 9)
  assert.equal(new Set(BLOOM_IDS.map(bloomClue)).size, 9)
})

test('every bloom can be reached and is valid in every place, pulse and colour', () => {
  for (const family of FAMILY_ORDER) for (const pulse of PULSES) for (const band of BANDS) for (const dialect of DIALECTS) for (const pair of Object.keys(PAIRS)) {
    const { d, out } = turn({ seed: 3, family, pulse, band, dialect }, PAIRS[pair])
    const id = `${band}-${pair}`
    assert.deepEqual(out.map((c) => c.info.bloom).filter(Boolean), [id], `${family} ${pulse} ${dialect} ${id}`)
    assert.deepEqual(d.diagnostics, [], `${family} ${pulse} ${dialect} ${id}`)
    // The player is told before the peak.
    assert.ok(out.some((c) => c.info.ready === id && !c.info.peak))
  }
})

test('one gate answers how the player built, and never offers what already plays', () => {
  const now = { pulse: 'straight', band: 'orchestra', dialect: 'romantic' }
  const offers = [{ kind: 'band', value: 'combo' }, { kind: 'pulse', value: 'half' }]
  const f = fitOffers(offers, now, { foundation: 0, texture: 2, ornament: 1 })
  assert.deepEqual(f, [{ kind: 'band', value: 'combo' }, { kind: 'pulse', value: 'drift', fit: true }])
  assert.deepEqual(offers[1], { kind: 'pulse', value: 'half' })
  for (const pulse of PULSES) for (const band of BANDS) for (const dialect of DIALECTS) for (const mix of [[2, 2, 0], [0, 2, 2], [2, 0, 2], [2, 1, 1], [0, 0, 1]]) {
    const at = { pulse, band, dialect }
    const all = Object.keys(at).map((kind) => ({ kind, value: CARD_VALUES[kind].find((v) => v !== at[kind]) }))
    const got = fitOffers(all, at, { foundation: mix[0], texture: mix[1], ornament: mix[2] })
    assert.ok(got.filter((o) => o.fit).length <= 1)
    for (const o of got) assert.notEqual(o.value, at[o.kind])
  }
})

test('a player who chose nothing gets no answering gate', () => {
  const { out } = turn({ seed: 4 }, [])
  assert.ok(out.at(-1).info.gates.every((g) => !g.fit))
})

test('a finished piece plays again, note for note, and asks for nothing', () => {
  const { d, out } = turn({ seed: 5, band: 'combo' }, PAIRS.bells, 2)
  const j = JSON.parse(JSON.stringify(saveJourney(d)))
  const to = out.length - 1
  const from = out.findIndex((c) => c.info.gates) + 1
  const r = createReplayDirector(j, from, to)
  for (let loop = 0; loop < 2; loop++) for (let i = from; i <= to; i++) {
    const c = nextFrom(r)
    assert.equal(c.info.index, out[i].info.index)
    assert.deepEqual(c.plan.tracks, out[i].plan.tracks)
    assert.deepEqual(c.info.ask, { shapes: null, peak: false })
    assert.equal(c.info.gates, null)
  }
})

test('stored blooms: malformed reads as none, unknown ids are dropped', () => {
  assert.deepEqual(parseBlooms('["combo-choir","x","combo-choir"]'), ['combo-choir'])
  for (const bad of [null, '', '{', '{"a":1}', 'x'.repeat(3000)]) assert.deepEqual(parseBlooms(bad), [])
})

test('a turn is kept as a piece, survives storage, and the oldest makes room', () => {
  const { d, out } = turn({ seed: 8 }, PAIRS.choir)
  const p = makePiece({ journey: saveJourney(d), from: 0, to: out.length - 1, bloom: 'orchestra-choir', peak: 'set', place: 'Lumen', style: 'Symphonic', at: 5 })
  assert.equal(p.title, 'Chorale · Lumen · Symphonic')
  assert.equal(p.journey.inputs.length, out.length)
  let list = []
  for (let i = 0; i < PIECES_MAX + 3; i++) list = addPiece(list, { ...p, id: i })
  const back = parsePieces(JSON.stringify(list))
  assert.equal(back.length, PIECES_MAX)
  assert.equal(back[0].id, PIECES_MAX + 2)
  assert.deepEqual(parsePieces(JSON.stringify([{ ...p, to: 999 }, { ...p, journey: {} }, null, p])).length, 1)
  assert.equal(makePiece({ journey: { ...saveJourney(d), complete: false }, from: 0, to: 3, at: 1 }), null)
})

test('in the world: a complete pair is not broken by a light that rests at home', () => {
  for (const [pair, kinds] of [['engine', [0, 2]], ['choir', [0, 1]], ['bells', [1, 2]]]) for (const seed of [5, 7, 22]) {
    const run = runOffline({ seed, seconds: 175, render: false, turn: true, family: 'river', band: 'combo', pulse: 'swing', dialect: 'extended', steer: turnPlayer((n) => (n < 4 ? kinds[n % 2] : -1)) })
    assert.equal(run.phrases.find((c) => c.info.peak).info.bloom, `combo-${pair}`, `seed ${seed}`)
  }
})
