import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, saveJourney, replayJourney, journeyError, setIntent, setAnswer, setSwell, setMood, setPeak, setPulse, setBand, setDialect, requestTravel, INTENTS } from '../src/music/director.js'
import { completedRecipes, chooseRecipe, recipeFits } from '../src/music/recipes.js'
import { applyPlanIdiom, ECHO_TICKS } from '../src/music/idioms.js'
import { TRANSFORMS } from '../src/music/transform.js'
import { chordSpans } from '../src/music/arranger.js'
import { FAMILIES } from '../src/music/families.js'
import { PULSES } from '../src/music/pulse.js'
import { BANDS } from '../src/music/band.js'
import { DIALECTS } from '../src/music/dialect.js'
import { createRng, rngNext } from '../src/music/rng.js'
import { mod, degreeToMidi } from '../src/music/theory.js'
import { encodePiece, decodePiece, scorePrint } from '../src/game/share.js'
import { createScheduler, scheduleUntil, soundingInto } from '../src/music/scheduler.js'
import { createWorld, updateWorld, writeInstances, KIND_TRAIL, RECIPE_ECHOES, RECIPE_UNDERTOW, RECIPE_RETURN } from '../src/game/world.js'
import { EVENT_STRIDE } from '../src/shared/ids.js'

// Echoes, Undertow and Return (docs/design-cards/six-recipes.md).

const BAR = 1920
const L = (foundation, texture, ornament) => ({ foundation, texture, ornament })

function play(seed, phrases, options) {
  const d = createDirector({ seed, build: true, ...options })
  const rng = createRng(seed * 31 + 7)
  const pick = (list) => list[Math.floor(rngNext(rng) * list.length)]
  const out = []
  for (let i = 0; i < phrases; i++) {
    if (rngNext(rng) < 0.5) setIntent(d, pick([...INTENTS, 'release']))
    if (rngNext(rng) < 0.06) requestTravel(d)
    if (rngNext(rng) < 0.1) { setPulse(d, pick(PULSES)); setBand(d, pick(BANDS)); setDialect(d, pick(DIALECTS)) }
    setMood(d, rngNext(rng) * 2 - 1)
    if (rngNext(rng) < 0.35) setAnswer(d)
    setSwell(d, rngNext(rng) < 0.6)
    setPeak(d, rngNext(rng) < 0.3)
    out.push(nextCompiled(d))
  }
  return { d, out }
}

test('triggers: each new recipe needs its whole combination', () => {
  assert.deepEqual(completedRecipes('B', null, L(0, 0, 2), true, false), ['mirror', 'echoes'])
  assert.deepEqual(completedRecipes('B', null, L(0, 0, 1), true, false), ['mirror'], 'one star is not an arpeggio')
  assert.deepEqual(completedRecipes('B', null, L(0, 0, 2), false, false), [])
  assert.deepEqual(completedRecipes('Aq', 'ornament', L(1, 0, 1), false, false), ['undertow'])
  assert.deepEqual(completedRecipes('Aq', 'foundation', L(1, 0, 1), false, false), ['undertow'])
  assert.deepEqual(completedRecipes('Aq', null, L(1, 0, 1), false, false), [], 'only when the pair is completed')
  assert.deepEqual(completedRecipes('R', null, L(0, 1, 0), false, true), ['return'])
  assert.deepEqual(completedRecipes('R', null, L(0, 1, 0), false, false), [])
  assert.deepEqual(completedRecipes('B', null, L(0, 1, 0), false, true), [], 'only into a reprise')
  for (const slot of ['T', 'C']) assert.deepEqual(completedRecipes(slot, 'ornament', L(2, 2, 2), true, true), [])
  assert.equal(recipeFits('undertow', 'drift'), false)
})

test('when acts complete two recipes, the undiscovered one goes first, then they take turns', () => {
  assert.equal(chooseRecipe([], [], {}), null)
  assert.equal(chooseRecipe(['mirror', 'echoes'], ['mirror'], { mirror: 1 }), 'echoes')
  assert.equal(chooseRecipe(['mirror', 'echoes'], ['mirror', 'echoes'], { mirror: 9, echoes: 4 }), 'echoes')
  assert.equal(chooseRecipe(['mirror', 'echoes'], ['mirror', 'echoes'], { mirror: 4, echoes: 9 }), 'mirror')
})

const spans = [{ start: 0, stop: BAR, pcs: [0, 4, 7], bassPc: 0 }, { start: BAR, stop: 2 * BAR, pcs: [7, 11, 2], bassPc: 7 }]
const ctx = { spans, tonicMidi: 60, mode: 'major', end: 2 * BAR }

test('echoes: plucks repeat every dotted eighth, softer each time, and never against the chord', () => {
  const plan = { tracks: [] }
  assert.ok(applyPlanIdiom(plan, 'echoes', ctx))
  const { notes } = plan.tracks[0]
  const at = (t, p) => notes.find((n) => n[0] === t && n[2] === p)
  const first = notes[0]
  for (let k = 1; k <= 3; k++) assert.ok(at(k * ECHO_TICKS, first[2])[3] < at((k - 1) * ECHO_TICKS, first[2])[3], `repeat ${k} is softer`)
  assert.ok(!at(4 * ECHO_TICKS, first[2]) || at(4 * ECHO_TICKS, first[2])[3] > 40, 'the repeats end')
  for (const n of notes) {
    assert.equal(n[0] % 120, 0, 'on the sixteenth grid')
    assert.ok(spans[n[0] < BAR ? 0 : 1].pcs.includes(mod(n[2], 12)), `${n[2]} at ${n[0]}`)
    assert.ok(n[0] + n[1] <= ctx.end)
  }
  const arch = [0, 480, 960, 1440].map((t) => notes.filter((n) => n[0] === t).sort((a, b) => b[3] - a[3])[0][2])
  assert.ok(arch[0] < arch[1] && arch[1] < arch[2] && arch[3] < arch[2], `an arch: ${arch}`)
})

test('undertow: after the first downbeat the bass plays only off the beat, and reaches the next root early', () => {
  const plan = { tracks: [{ role: 'bass', patch: 'felt_bass', notes: [[0, 1800, 36, 60], [BAR, 1800, 43, 60]] }] }
  assert.ok(applyPlanIdiom(plan, 'offbeat', ctx))
  const { notes } = plan.tracks[0]
  assert.equal(notes[0][0], 0)
  for (const n of notes.slice(1)) assert.equal(n[0] % 480, 240)
  assert.equal(mod(notes.find((n) => n[0] === 1680)[2], 12), 7, 'the next chord, an eighth early')
  assert.ok(notes.at(-1)[0] < 2 * BAR - 240, 'it does not lean out of the phrase')
  const held = { tracks: [{ role: 'bass', patch: 'felt_bass', notes: [[0, 1900, 43, 70], [BAR, 1900, 43, 62]] }] }
  applyPlanIdiom(held, 'offbeat', { ...ctx, held: true })
  assert.deepEqual([...new Set(held.tracks[0].notes.map((n) => n[2]))], [43], 'a pedal point keeps its note')
  assert.equal(applyPlanIdiom({ tracks: [] }, 'offbeat', ctx), false)
})

test('return: every note of the theme stays, and every chord but the last tonic is new', () => {
  for (const fam of Object.values(FAMILIES)) {
    const p = fam.phrases.R
    const sk = { bars: 4, tonicMidi: fam.tonicMidi, mode: fam.mode, chords: p.chords.map((c) => ({ beat: 0, alt: 0, inv: 0, ...c })), lead: p.lead.map((n) => [n[0], n[1], n[2], n[3], n[4] || 0]), transforms: [] }
    const lead = structuredClone(sk.lead)
    const before = sk.chords.map((c) => `${c.deg}/${c.alt}`)
    assert.ok(TRANSFORMS.newHarmony(sk), fam.id)
    assert.deepEqual(sk.lead, lead)
    const after = sk.chords.map((c) => `${c.deg}/${c.alt || 0}`)
    for (let i = 0; i < before.length - 1; i++) assert.notEqual(after[i], before[i], `${fam.id} chord ${i}`)
    assert.equal(after.at(-1), before.at(-1))
    const at = chordSpans(sk)
    for (const n of lead) if (n[0] % 960 === 0) assert.ok(at.findLast((s) => s.start <= n[0]).pcs.includes(mod(degreeToMidi(sk.tonicMidi, sk.mode, n[2], n[4]), 12)))
  }
})

test('all six are found by playing, in every pulse that can hold them, without a failed phrase', () => {
  const found = new Set()
  for (let seed = 1; seed <= 12; seed++) {
    const { d, out } = play(seed, 60)
    assert.deepEqual(d.diagnostics, [])
    for (const c of out) {
      const { recipe, transforms, idioms, slot, pulse } = c.info
      if (recipe !== null) found.add(recipe)
      if (recipe === 'echoes') assert.ok(idioms.includes('echoes') && c.plan.tracks.some((t) => t.role === 'arp'))
      if (recipe === 'undertow') assert.ok(idioms.includes('offbeat') && pulse !== 'drift')
      if (recipe === 'return') assert.ok(transforms.includes('newHarmony') && slot.startsWith('R'))
    }
  }
  assert.equal(found.size, 6, [...found].join())
})

test('the repertoire keeps Return for reprises', () => {
  const back = new Set()
  for (let seed = 1; seed <= 20; seed++) {
    const d = createDirector({ seed, atlas: ['return', 'echoes', 'undertow'] })
    for (let i = 0; i < 40; i++) back.add(nextCompiled(d).info.recipe)
  }
  assert.ok(back.has('echoes') && back.has('undertow') && !back.has('return'))
})

test('journeys from before the six recipes replay the same notes', () => {
  // Fingerprints taken from the composer as it was before them (build 2a3d63a).
  const PRINTS = [1404763640, 2113852391, 2985777173, 2923416690, 422523633, 1992195772, 1863435246, 4173735442]
  PRINTS.forEach((print, k) => {
    const seed = k + 1
    const { d, out } = play(seed, 40, { rules: 1, family: Object.keys(FAMILIES)[seed % 3], build: seed % 4 !== 0, atlas: [[], ['mirror', 'opening'], ['counterpoint', 'mirror', 'opening']][seed % 3] })
    assert.equal(scorePrint(out), print, `seed ${seed}`)
    const j = saveJourney(d)
    assert.ok(!('rules' in j))
    assert.equal(scorePrint(replayJourney(j)), print)
    const link = decodePiece(encodePiece({ journey: j, from: 0, to: 39 }, print))
    assert.equal(scorePrint(replayJourney(link.journey)), print)
  })
})

test('a new journey keeps its rules in storage and in a link', () => {
  const { d, out } = play(4, 40)
  const j = JSON.parse(JSON.stringify(saveJourney(d)))
  assert.equal(j.rules, 2)
  const link = decodePiece(encodePiece({ journey: j, from: 0, to: 39 }, 1))
  assert.equal(link.journey.rules, 2)
  assert.equal(scorePrint(replayJourney(link.journey)), scorePrint(out))
  assert.equal(journeyError({ ...j, rules: 3 }), 'rules')
})

test('the world shows each: arches rise one behind another, the path is pulled, the place changes', () => {
  const run = (recipe, watch) => {
    const d = createDirector({ seed: 2, recipe })
    const s = createScheduler(() => nextCompiled(d), 48000, 0)
    const w = createWorld({ seed: 2, sampleRate: 48000 })
    const batch = new Float64Array(256 * EVENT_STRIDE)
    const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
    const seen = { compiled: null, start: 0, fpt: 0 }
    const inst = new Float32Array(512 * 12)
    const pal = new Float32Array(18).fill(0.5)
    for (let ahead = 0; ahead < 45 * 48000; ahead += 800) {
      while (scheduleUntil(s, ahead + 9600, batch, 256) === 256);
      const ok = soundingInto(s, ahead, snd)
      Object.assign(seen, { compiled: ok ? snd.phrase : null, start: snd.start, fpt: snd.fpt })
      const heard = ahead - 2400
      updateWorld(w, heard, ahead, ok ? seen : null, false, { x: 0, y: -0.3, active: false, held: false })
      watch(w, inst, writeInstances(w, heard, inst, 512, pal, heard / 48000))
    }
  }
  const arches = new Set()
  run('echoes', (w, inst, n) => {
    if (w.recipe !== RECIPE_ECHOES) return
    let count = 0
    for (let i = 0; i < n; i++) if (inst[i * 12 + 8] === KIND_TRAIL && Math.abs(inst[i * 12] - 0.95) < 1e-6) count++
    arches.add(count)
  })
  assert.deepEqual([...arches].sort().slice(0, 5), [0, 1, 2, 3, 4])
  let pull = 0
  let step = 0
  let was = 0
  run('undertow', (w) => { assert.ok(w.pull === 0 || w.recipe === RECIPE_UNDERTOW); pull = Math.max(pull, w.pull); step = Math.max(step, was - w.pull); was = w.pull })
  assert.ok(pull > 0.9 && step < 0.3, `pull ${pull}, lets go by ${step} a frame`)
  let back = 0
  let jump = 0
  was = 0
  run('return', (w) => { assert.ok(w.back === 0 || w.recipe === RECIPE_RETURN); back = Math.max(back, w.back); jump = Math.max(jump, Math.abs(w.back - was)); was = w.back })
  assert.ok(back > 0.99 && jump < 0.05, `back ${back}, jump ${jump}`)
})
