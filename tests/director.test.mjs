import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAMILIES, FAMILY_ORDER, SLOTS } from '../src/music/families.js'
import { createDirector, nextCompiled, setIntent, cancelIntent, requestTravel, INTENTS } from '../src/music/director.js'
import { validatePhrase, contourOf } from '../src/music/validator.js'
import { realize } from '../src/music/arranger.js'
import { createRng } from '../src/music/rng.js'
import { mod } from '../src/music/theory.js'

const MOTIF = (fam) => contourOf(fam.motifs.a).slice(0, 3)

test('every authored phrase of every family realizes into a valid plan with no warnings', () => {
  for (const id of FAMILY_ORDER) {
    const fam = FAMILIES[id]
    for (const slot of SLOTS) {
      const p = fam.phrases[slot]
      const sk = { bars: 4, tonicMidi: fam.tonicMidi, mode: fam.mode, bpm: fam.bpm, chords: p.chords.map((c) => ({ beat: 0, alt: 0, inv: 0, ...c })), lead: p.lead.map((n) => [n[0], n[1], n[2], n[3], n[4] || 0]), transforms: [] }
      const plan = realize(sk, fam, { bass: 2, pad: 2, arp: 2, counter: 1 }, {
        rng: createRng(1), prev: { voicing: null, bassPitch: null, counterPitch: null, lastLeadPitch: null }, startBar: 0, revision: 0,
        formRole: 'question', motifId: `${id}-a`, tension: [0.3, 0.4, 0.5, 0.2], quote: null,
      })
      const r = validatePhrase(plan, { motifContours: [contourOf(fam.motifs.a)] })
      assert.equal(r.ok, true, `${id}.${slot}: ${r.errors.join('; ')}`)
      const musical = r.warnings.filter((w) => !/motif contour/.test(w))
      assert.deepEqual(musical, [], `${id}.${slot}`)
    }
  }
})

test('the families are musically distinct', () => {
  const keys = FAMILY_ORDER.map((id) => `${mod(FAMILIES[id].tonicMidi, 12)}-${FAMILIES[id].mode}`)
  assert.equal(new Set(keys).size, FAMILY_ORDER.length)
  const bpms = FAMILY_ORDER.map((id) => FAMILIES[id].bpm)
  assert.equal(new Set(bpms).size, FAMILY_ORDER.length)
  const motifs = FAMILY_ORDER.map((id) => JSON.stringify(contourOf(FAMILIES[id].motifs.a)))
  // Home is the first theme come back; every other theme is its own.
  assert.equal(new Set(motifs).size, FAMILY_ORDER.length - 1)
  assert.equal(motifs[FAMILY_ORDER.indexOf('home')], motifs[FAMILY_ORDER.indexOf('lumen')])
})

test('the director plays the exposition faithfully, then develops', () => {
  const d = createDirector({ seed: 5, autoTravel: false })
  const slots = []
  for (let i = 0; i < 12; i++) slots.push(nextCompiled(d).info.slot)
  assert.deepEqual(slots.slice(0, 4), ['Aq', 'Aa', 'B', 'R'])
  assert.ok(slots.includes('Dev') && slots.includes('C~'))
  assert.equal(d.diagnostics.length, 0)
})

test('200 phrases with intents and travel: all valid, all families visited, motif recurs', () => {
  const d = createDirector({ seed: 11 })
  const families = new Set()
  let motifHits = 0
  let leadPhrases = 0
  for (let i = 0; i < 200; i++) {
    if (i % 7 === 3) setIntent(d, INTENTS[i % 3])
    const c = nextCompiled(d)
    families.add(c.info.family)
    const lead = c.plan.tracks.find((t) => t.role === 'lead')
    if (lead && lead.notes.length > 3) {
      leadPhrases++
      const contour = contourOf(lead.notes.map((n) => n[2]))
      const m = MOTIF(FAMILIES[c.info.family])
      if (contour.some((_, k) => m.every((x, j) => contour[k + j] === x))) motifHits++
    }
  }
  assert.equal(d.diagnostics.length, 0, JSON.stringify(d.diagnostics.slice(0, 3)))
  assert.equal(families.size, 3)
  assert.ok(motifHits / leadPhrases > 0.5, `motif recurs in ${motifHits}/${leadPhrases} phrases`)
})

test('a pending intent can be replaced or cancelled before it commits', () => {
  const d = createDirector({ seed: 2 })
  setIntent(d, 'texture')
  setIntent(d, 'ornament')
  assert.equal(nextCompiled(d).info.intent, 'ornament')
  setIntent(d, 'foundation')
  cancelIntent(d)
  assert.equal(nextCompiled(d).info.intent, null)
  assert.throws(() => setIntent(d, 'explode'))
})

test('choice causality: each intent changes roles, chords or lead contour versus doing nothing', () => {
  const summarize = (c) => ({
    roles: c.plan.tracks.map((t) => t.role).sort().join(','),
    chords: c.plan.chords.map((x) => x.symbol).join(' '),
    contour: contourOf((c.plan.tracks.find((t) => t.role === 'lead') || { notes: [] }).notes.map((n) => n[2])).join(''),
  })
  for (const seed of [1, 2, 3]) {
    const run = (intent) => {
      const d = createDirector({ seed })
      const out = []
      for (let i = 0; i < 5; i++) {
        if (i === 1 && intent) setIntent(d, intent)
        out.push(summarize(nextCompiled(d)))
      }
      return out.slice(1)
    }
    const none = run(null)
    for (const intent of INTENTS) {
      const path = run(intent)
      const differs = path.some((p, i) => p.roles !== none[i].roles || p.chords !== none[i].chords || p.contour !== none[i].contour)
      assert.ok(differs, `seed ${seed}, ${intent}`)
    }
  }
})

test('requestTravel moves to the requested realm through a transition phrase', () => {
  const d = createDirector({ seed: 4, autoTravel: false })
  nextCompiled(d)
  assert.equal(requestTravel(d, 'vault'), true)
  const t = nextCompiled(d)
  assert.equal(t.info.slot, 'T')
  assert.equal(t.plan.formRole, 'transition')
  assert.ok(t.plan.tracks.some((x) => x.role === 'counter'), 'new motif foreshadowed')
  const next = nextCompiled(d)
  assert.equal(next.info.family, 'vault')
  assert.equal(next.info.slot, 'Aq')
})
