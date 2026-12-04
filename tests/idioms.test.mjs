import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAMILIES, FAMILY_ORDER, SLOTS } from '../src/music/families.js'
import { realize, chordSpans } from '../src/music/arranger.js'
import { createRng } from '../src/music/rng.js'
import { mod, degreePc, parallelPerfects } from '../src/music/theory.js'
import { applyPlanIdiom, IDIOMS, PLAN_IDIOMS } from '../src/music/idioms.js'
import { applyTransform } from '../src/music/transform.js'
import { createDirector, nextCompiled } from '../src/music/director.js'
import { validatePhrase } from '../src/music/validator.js'

const BAR = 1920

function skeleton(fam, slot) {
  const p = fam.phrases[slot]
  return { bars: 4, tonicMidi: fam.tonicMidi, mode: fam.mode, bpm: fam.bpm, chords: p.chords.map((c) => ({ beat: 0, alt: 0, inv: 0, ...c })), lead: p.lead.map((n) => [n[0], n[1], n[2], n[3], n[4] || 0]), transforms: [] }
}

// Every authored phrase of every family, realized with a full functional arrangement.
function* cases() {
  for (const id of FAMILY_ORDER) {
    const fam = FAMILIES[id]
    for (const slot of SLOTS) {
      const sk = skeleton(fam, slot)
      const plan = realize(sk, fam, { bass: 2, pad: 1, arp: 1, counter: 0 }, {
        rng: createRng(7), prev: { voicing: null, bassPitch: null, counterPitch: null, lastLeadPitch: null }, startBar: 0, revision: 0,
        formRole: 'question', motifId: `${id}-a`, tension: [0.3, 0.4, 0.5, 0.2], quote: null, meta: { family: id, slot, transforms: [], intent: 'none', key: 'k' },
      })
      const ctx = { spans: chordSpans(sk), tonicMidi: sk.tonicMidi, mode: sk.mode, end: 4 * BAR }
      yield { id, slot, fam, sk, plan, ctx }
    }
  }
}
const track = (plan, role) => plan.tracks.find((t) => t.role === role)
const spanAt = (spans, t) => spans.filter((s) => s.start <= t).pop()

test('every idiom is attributed and categorized', () => {
  for (const [name, v] of Object.entries(IDIOMS)) assert.ok(v.after && v.category, name)
})

test('tintinnabuli (Pärt): each T-voice note is a tonic-triad tone next to its melody note, never in unison', () => {
  for (const { plan, ctx, id, slot } of cases()) {
    applyPlanIdiom(plan, 'tintinnabuli', ctx)
    const lead = track(plan, 'lead').notes
    const t = track(plan, 'counter').notes
    const triad = [0, 2, 4].map((d) => degreePc(mod(ctx.tonicMidi, 12), ctx.mode, d))
    assert.equal(t.length, lead.length)
    t.forEach((n, i) => {
      assert.ok(triad.includes(mod(n[2], 12)), `${id}.${slot}: ${n[2]} not in tonic triad`)
      assert.notEqual(n[2], lead[i][2])
      assert.ok(Math.abs(n[2] - lead[i][2]) <= 12, 'adjacent, not distant')
      assert.equal(n[0], lead[i][0], 'same rhythm as the melody')
    })
  }
})

test('canon (Bach): the counter-voice imitates the melody at a fixed delay and one consistent interval', () => {
  for (const { plan, ctx, id, slot } of cases()) {
    if (!applyPlanIdiom(plan, 'canon', ctx)) continue
    const lead = track(plan, 'lead').notes
    const c = track(plan, 'counter').notes
    // The governing interval of imitation (octave, or a diatonic fifth of 6 or 7
    // semitones counted as one interval) must account for at least 70% of entries.
    const delay = [BAR, BAR / 2].find((dl) => c.every((n) => lead.some((x) => x[0] + dl === n[0])))
    assert.ok(delay, `${id}.${slot}: entries follow melody onsets by a fixed delay`)
    const counts = {}
    for (const n of c) {
      const l = lead.find((x) => x[0] + delay === n[0])
      const iv = l ? l[2] - n[2] : null
      const k = iv === 6 || iv === 7 ? 7 : iv
      counts[k] = (counts[k] || 0) + 1
    }
    const top = Math.max(...Object.values(counts))
    assert.ok(top / c.length >= 0.7, `${id}.${slot}: ${JSON.stringify(counts)}`)
  }
})

test('chorale (Bach): no parallel fifths or octaves between any voices, bass included', () => {
  let checked = 0
  for (const { plan, ctx, id, slot } of cases()) {
    applyPlanIdiom(plan, 'chorale', ctx)
    const pad = track(plan, 'pad').notes
    const bass = track(plan, 'bass').notes
    let prev = null
    for (const s of ctx.spans) {
      const upper = pad.filter((n) => n[0] === s.start).map((n) => n[2]).sort((a, b) => a - b)
      const b = bass.filter((n) => n[0] <= s.start + 30).pop()
      const sonority = b ? [b[2], ...upper] : upper
      if (prev && prev.length === sonority.length) {
        assert.equal(parallelPerfects(prev, sonority), 0, `${id}.${slot} at tick ${s.start}: ${prev} -> ${sonority}`)
        checked++
      }
      prev = sonority
    }
  }
  assert.ok(checked > 40)
})

test('suspension: a prepared tone is held over the chord change and resolves down by step', () => {
  let found = 0
  for (const { plan, ctx } of cases()) {
    if (!applyPlanIdiom(plan, 'suspension', ctx)) continue
    const pad = track(plan, 'pad').notes
    for (const s of ctx.spans.slice(1)) {
      for (const n of pad) {
        if (n[0] >= s.start || n[0] + n[1] <= s.start) continue // held across the change
        if (s.pcs.includes(mod(n[2], 12))) continue // must be dissonant against the new chord
        const res = pad.find((r) => r[0] === n[0] + n[1] && (r[2] === n[2] - 1 || r[2] === n[2] - 2))
        assert.ok(res, `suspension at ${s.start} resolves down by step`)
        assert.ok(s.pcs.includes(mod(res[2], 12)), 'resolution is a chord tone')
        found++
      }
    }
  }
  assert.ok(found >= 5, `${found} suspensions`)
})

test('alberti (Mozart): low, high, middle, high in every group of four', () => {
  for (const { plan, ctx } of cases()) {
    applyPlanIdiom(plan, 'alberti', ctx)
    const a = track(plan, 'arp').notes
    for (let i = 0; i + 3 < a.length; i += 4) {
      if (spanAt(ctx.spans, a[i][0]) !== spanAt(ctx.spans, a[i + 3][0])) continue
      const [lo, hi, mid, hi2] = a.slice(i, i + 4).map((n) => n[2])
      assert.ok(lo < mid && mid < hi && hi === hi2, `${lo} ${hi} ${mid} ${hi2}`)
    }
  }
})

test('nocturne (Chopin): each chord opens on its root and spans more than an octave', () => {
  for (const { plan, ctx } of cases()) {
    applyPlanIdiom(plan, 'nocturne', ctx)
    const a = track(plan, 'arp').notes
    for (const s of ctx.spans) {
      const ns = a.filter((n) => n[0] >= s.start && n[0] < s.stop).map((n) => n[2])
      if (ns.length < 5) continue
      assert.equal(mod(ns[0], 12), s.pcs[0], 'starts on the root')
      assert.equal(ns[0], Math.min(...ns), 'root is the lowest note')
      assert.ok(Math.max(...ns) - ns[0] >= 12, 'spans at least an octave')
    }
  }
})

test('planing (Debussy): stacked diatonic fourths glide in parallel under the melody', () => {
  for (const { plan, ctx } of cases()) {
    const lead = track(plan, 'lead').notes.map((n) => n.slice())
    if (!applyPlanIdiom(plan, 'planing', ctx)) continue
    const pad = track(plan, 'pad').notes
    const tonicPc = mod(ctx.tonicMidi, 12)
    const scale = [0, 1, 2, 3, 4, 5, 6].map((d) => degreePc(tonicPc, ctx.mode, d))
    for (const n of lead.filter((x) => x[1] >= 300 && scale.includes(mod(x[2], 12)))) {
      const chord = pad.filter((p) => p[0] === n[0]).map((p) => p[2]).sort((a, b) => b - a)
      assert.ok(chord.length >= 2)
      assert.ok([5, 6].includes(n[2] - chord[0]), 'a fourth below the melody')
      for (let k = 1; k < chord.length; k++) assert.ok([5, 6].includes(chord[k - 1] - chord[k]), 'stacked fourths')
    }
  }
})

test('additive (Glass/Reich): the arpeggio cell grows by one note each bar', () => {
  for (const { plan, ctx } of cases()) {
    applyPlanIdiom(plan, 'additive', ctx)
    const a = track(plan, 'arp').notes
    for (let bar = 0; bar < 4; bar++) {
      const accents = a.filter((n) => n[0] >= bar * BAR && n[0] < (bar + 1) * BAR && n[3] === 56).length
      assert.equal(accents, Math.ceil(8 / (3 + bar)), `bar ${bar}`)
    }
  }
})

test('ground bass (Purcell/Pachelbel): descends stepwise through each bar; beats 1 and 3 are chord tones', () => {
  for (const { plan, ctx, id, slot } of cases()) {
    applyPlanIdiom(plan, 'ground', ctx)
    const b = track(plan, 'bass').notes
    for (let bar = 0; bar < 4; bar++) {
      const ns = b.filter((n) => n[0] >= bar * BAR && n[0] < (bar + 1) * BAR)
      assert.equal(ns.length, 4)
      for (let k = 1; k < 4; k++) {
        const step = ns[k - 1][2] - ns[k][2]
        assert.ok((step >= 1 && step <= 5) || step < -6, `${id}.${slot} bar ${bar}: descending (${ns.map((n) => n[2])})`)
      }
      for (const k of [0, 2]) assert.ok(spanAt(ctx.spans, ns[k][0]).pcs.includes(mod(ns[k][2], 12)), `${id}.${slot} bar ${bar} beat ${k + 1}`)
    }
  }
})

test('circle of fifths (Fortspinnung) and liquidation (Beethoven) reshape the skeleton', () => {
  const fam = FAMILIES.vault
  const sk = skeleton(fam, 'Aq')
  applyTransform(sk, 'circleOfFifths', createRng(1))
  const roots = [0, 1, 2].map((b) => sk.chords.find((c) => c.bar === b).deg)
  assert.equal(mod(roots[1] - roots[0], 7), 3)
  assert.equal(mod(roots[2] - roots[1], 7), 3)
  const sk2 = skeleton(fam, 'Aq')
  applyTransform(sk2, 'liquidation', createRng(1))
  const mid = sk2.lead.filter((n) => n[0] >= BAR && n[0] < 3 * BAR)
  assert.equal(mid.length, 8)
  for (let k = 2; k < 8; k += 2) assert.ok(mid[k][2] >= mid[k - 2][2], 'the head climbs')
})

test('every idiom, forced through the director in every realm, yields valid plans with no fallbacks', () => {
  for (const name of [...PLAN_IDIOMS, 'circleOfFifths', 'liquidation']) {
    for (const family of FAMILY_ORDER) {
      const d = createDirector({ seed: 3, family, autoTravel: false, idioms: [name] })
      let used = 0
      for (let i = 0; i < 12; i++) {
        const c = nextCompiled(d)
        if (c.info.idioms.includes(name)) used++
        assert.equal(validatePhrase(c.plan).ok, true)
      }
      assert.equal(d.diagnostics.length, 0, `${name} in ${family}: ${JSON.stringify(d.diagnostics[0])}`)
      assert.ok(used > 0, `${name} applied in ${family}`)
    }
  }
})

test('realms favour their composers', () => {
  const tally = (family) => {
    const d = createDirector({ seed: 9, family, autoTravel: false })
    const t = {}
    for (let i = 0; i < 40; i++) for (const n of nextCompiled(d).info.idioms) t[n] = (t[n] || 0) + 1
    return t
  }
  const vault = tally('vault')
  const river = tally('river')
  assert.ok((vault.chorale || 0) + (vault.canon || 0) + (vault.suspension || 0) > (vault.planing || 0) + (vault.additive || 0))
  assert.ok((river.additive || 0) + (river.ground || 0) > (river.chorale || 0))
})
