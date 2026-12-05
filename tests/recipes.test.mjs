import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, setAnswer, setSwell } from '../src/music/director.js'
import { RECIPE_IDS, RECIPES, triggeredRecipe, repertoireRecipe, parseAtlas, atlasJson, REPERTOIRE_CHANCE } from '../src/music/recipes.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'

// Discovery recipes (docs/design-cards/discovery-recipes.md), music proof offline.

function same(a, b) {
  if (a.eventCount !== b.eventCount) return false
  for (let k = 0; k < a.eventCount * EVENT_STRIDE; k++) if (a.events[k] !== b.events[k]) return false
  return true
}

// Plays phrases; act(i, d) sets inputs before phrase i is planned.
function journey(n, act, opts = {}) {
  const d = createDirector({ seed: 3, family: 'lumen', ...opts })
  const out = []
  for (let i = 0; i < n; i++) {
    act(i, d)
    out.push(nextCompiled(d))
  }
  return { d, out }
}

test('triggers: each recipe needs its whole combination', () => {
  const L = (f, t, o) => ({ foundation: f, texture: t, ornament: o })
  assert.equal(triggeredRecipe('Aq', 'texture', L(0, 1, 1), false, false), 'counterpoint')
  assert.equal(triggeredRecipe('Aq', 'ornament', L(0, 1, 1), false, false), 'counterpoint')
  assert.equal(triggeredRecipe('Aq', 'texture', L(0, 1, 0), false, false), null)
  assert.equal(triggeredRecipe('Aq', null, L(0, 1, 1), false, false), null, 'only when the combination is completed')
  assert.equal(triggeredRecipe('B', null, L(0, 0, 1), true, false), 'mirror')
  assert.equal(triggeredRecipe('B', null, L(0, 0, 0), true, false), null)
  assert.equal(triggeredRecipe('R', null, L(1, 0, 0), false, true), 'opening')
  assert.equal(triggeredRecipe('Aq', null, L(1, 0, 0), false, true), null, 'only into a reprise')
  assert.equal(triggeredRecipe('R', null, L(1, 0, 0), false, false), null)
  for (const slot of ['T', 'C']) assert.equal(triggeredRecipe(slot, 'texture', L(1, 1, 1), true, true), null)
})

test('counterpoint: strings then star gives a canon, discovered once', () => {
  const { d, out } = journey(8, (i, dd) => {
    if (i === 1) setIntent(dd, 'texture')
    if (i === 2) setIntent(dd, 'ornament')
    if (i === 5) setIntent(dd, 'texture')
  })
  const hits = out.filter((c) => c.info.recipe === 'counterpoint')
  assert.ok(hits.length >= 1, `recipes: ${out.map((c) => c.info.recipe)}`)
  for (const c of hits) assert.ok(c.info.idioms.includes('canon'))
  assert.equal(out.filter((c) => c.info.discovered).length, 1, 'discovered only the first time')
  assert.deepEqual(d.unlocked, ['counterpoint'])
  // Without the second choice there is no canon recipe.
  const plain = journey(8, (i, dd) => { if (i === 1 || i === 5) setIntent(dd, 'texture') })
  assert.ok(plain.out.every((c) => c.info.recipe === null))
  assert.ok(!same(out[2], plain.out[2]), 'the recipe phrase differs')
})

test('mirror: an answer with the star inverts the melody', () => {
  const { out } = journey(6, (i, dd) => {
    if (i === 1) setIntent(dd, 'ornament')
    if (i === 3) setAnswer(dd)
  })
  assert.equal(out[3].info.recipe, 'mirror')
  assert.ok(out[3].info.transforms.includes('inversion'))
  assert.equal(out[4].info.recipe, null, 'the answer is used once')
  const plain = journey(6, (i, dd) => { if (i === 1) setIntent(dd, 'ornament') })
  assert.ok(!same(out[3], plain.out[3]))
  // An answer without the star does nothing.
  const bare = journey(6, (i, dd) => { if (i === 3) setAnswer(dd) })
  assert.ok(bare.out.every((c) => c.info.recipe === null))
})

test('opening: deep ground and a held swell into a reprise bring suspensions', () => {
  let reprise = -1
  const { out } = journey(10, (i, dd) => {
    if (i === 0) setIntent(dd, 'foundation')
    setSwell(dd, i >= 1)
  })
  for (let i = 0; i < out.length; i++) if (out[i].info.slot.startsWith('R')) { reprise = i; break }
  assert.ok(reprise > 0, 'a reprise came')
  assert.equal(out[reprise].info.recipe, 'opening')
  assert.ok(out[reprise].info.idioms.includes('suspension'))
  assert.ok(out.every((c, i) => i === reprise || c.info.recipe !== 'opening' || c.info.slot.startsWith('R')))
})

test('every recipe phrase passes validation, over many seeds', () => {
  const seen = new Set()
  for (let seed = 1; seed <= 12; seed++) {
    const d = createDirector({ seed, family: ['lumen', 'river', 'vault'][seed % 3] })
    for (let i = 0; i < 40; i++) {
      // A busy player: completes every combination again and again.
      if (i % 5 === 1) setIntent(d, 'texture')
      if (i % 5 === 2) setIntent(d, 'ornament')
      if (i % 5 === 3) setIntent(d, 'foundation')
      if (i % 4 === 0) setAnswer(d)
      setSwell(d, i % 3 !== 0)
      const c = nextCompiled(d) // throws if a plan fails validation
      if (c.info.recipe) seen.add(c.info.recipe)
      assert.ok(c.info.warnings.length < 20)
    }
  }
  assert.deepEqual([...seen].sort(), [...RECIPE_IDS].sort())
})

test('repertoire: discovered recipes return in development phrases, never with an empty atlas', () => {
  assert.equal(repertoireRecipe('Dev', [], 0), null)
  assert.equal(repertoireRecipe('Aq', ['mirror'], 0), null)
  assert.equal(repertoireRecipe('Dev', ['mirror'], REPERTOIRE_CHANCE), null)
  assert.equal(repertoireRecipe('Dev', ['mirror', 'opening'], 0.3), 'opening')
  let back = 0
  let elsewhere = 0
  for (let seed = 1; seed <= 10; seed++) {
    const empty = createDirector({ seed })
    const full = createDirector({ seed, atlas: ['counterpoint', 'mirror', 'opening'] })
    for (let i = 0; i < 40; i++) {
      const a = nextCompiled(empty)
      const b = nextCompiled(full)
      assert.equal(a.info.recipe, null)
      assert.equal(b.info.discovered, false, 'nothing is discovered twice')
      if (b.info.recipe) { if (b.info.slot === 'Dev') back++; else elsewhere++ }
      // Phrases without a recipe are untouched by having an atlas.
      if (!b.info.recipe && a.info.slot === b.info.slot && i < 6) assert.ok(same(a, b), `seed ${seed} phrase ${i}`)
    }
  }
  assert.ok(back > 0, 'the repertoire is heard')
  assert.equal(elsewhere, 0)
})

test('atlas: stored as versioned JSON, malformed input reads as empty', () => {
  assert.deepEqual(parseAtlas(atlasJson(['mirror', 'counterpoint'])), ['mirror', 'counterpoint'])
  assert.deepEqual(parseAtlas(atlasJson(['mirror', 'bogus'])), ['mirror'])
  assert.deepEqual(parseAtlas('{"v":1,"found":["mirror","mirror"]}'), ['mirror'])
  for (const bad of [null, '', 'x', '{"v":2,"found":["mirror"]}', '{"v":1}', '{"v":1,"found":"mirror"}', '{"v":1,"found":[' + '"mirror",'.repeat(400) + '"mirror"]}']) assert.deepEqual(parseAtlas(bad), [])
  for (const id of RECIPE_IDS) for (const k of ['name', 'clue', 'how', 'line']) assert.ok(RECIPES[id][k].length > 5)
})

test('restraint: the same recipe never returns within three phrases', () => {
  const { out } = journey(30, (i, dd) => setIntent(dd, i % 2 ? 'texture' : 'ornament'))
  const at = []
  for (let i = 0; i < out.length; i++) if (out[i].info.recipe === 'counterpoint') at.push(i)
  assert.ok(at.length >= 3, `counterpoint at ${at}`)
  for (let k = 1; k < at.length; k++) assert.ok(at[k] - at[k - 1] >= 3, `gap ${at[k] - at[k - 1]}`)
})
