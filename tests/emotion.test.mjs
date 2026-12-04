import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAMILIES } from '../src/music/families.js'
import { createDirector, nextCompiled, setIntent } from '../src/music/director.js'
import { EMOTIONS, techniqueFor, applyEmotionToSkeleton } from '../src/music/emotion.js'
import { validatePhrase } from '../src/music/validator.js'
import { createRng } from '../src/music/rng.js'
import { degreePc, mod } from '../src/music/theory.js'

const BAR = 1920

function skeleton(fam, slot) {
  const p = fam.phrases[slot]
  return { bars: 4, tonicMidi: fam.tonicMidi, mode: fam.mode, bpm: fam.bpm, chords: p.chords.map((c) => ({ beat: 0, alt: 0, inv: 0, ...c })), lead: p.lead.map((n) => [n[0], n[1], n[2], n[3], n[4] || 0]), transforms: [] }
}

// A long run with intents, collecting every phrase.
function run(seed, family, count = 140) {
  const d = createDirector({ seed, family })
  const out = []
  for (let i = 0; i < count; i++) {
    if (i % 7 === 3) setIntent(d, ['foundation', 'texture', 'ornament'][(i / 7) % 3 | 0])
    out.push(nextCompiled(d))
  }
  return { d, out }
}
const RUNS = [run(1, 'lumen'), run(2, 'vault'), run(3, 'river')]
const ALL = RUNS.flatMap((r) => r.out)
const withTechnique = (t) => ALL.filter((c) => c.info.technique === t)

test('leitmotif transformation: a theme changes mode but keeps its degrees and rhythm', () => {
  const fam = FAMILIES.lumen
  const orig = skeleton(fam, 'Aq')
  const sk = skeleton(fam, 'Aq')
  applyEmotionToSkeleton(sk, 'melancholy', null, fam.mode, createRng(1))
  assert.equal(sk.mode, 'minor')
  assert.deepEqual(sk.lead.map((n) => n[0]), orig.lead.map((n) => n[0]), 'rhythm unchanged')
  const same = sk.lead.filter((n, i) => n[2] === orig.lead[i][2]).length
  assert.ok(same / sk.lead.length >= 0.8, `${same}/${sk.lead.length} scale degrees unchanged`)
  assert.ok(sk.bpm < fam.bpm, 'melancholy is slower')
  const tri = skeleton(FAMILIES.vault, 'R')
  applyEmotionToSkeleton(tri, 'triumph', null, 'minor', createRng(1))
  assert.equal(tri.mode, 'major', 'the minor theme turns major in triumph')
})

test('technique table bridges distant emotions', () => {
  const rng = createRng(1)
  assert.equal(techniqueFor('serene', 'tension', 'triumph', rng), 'riser')
  assert.equal(techniqueFor('tension', 'triumph', 'triumph', rng), 'hit')
  assert.equal(techniqueFor('triumph', 'serene', 'serene', rng), 'amen')
  assert.equal(techniqueFor('triumph', 'melancholy', 'melancholy', rng), 'drop')
  assert.equal(techniqueFor('serene', 'tension', 'tension', rng), 'pedal')
  assert.equal(techniqueFor('wonder', 'wonder', 'wonder', rng), null)
})

test('every jump of more than half the energy range is bridged by a technique', () => {
  for (const { out } of RUNS) {
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1].info.emotion
      const b = out[i].info.emotion
      if (!a || !b || out[i].info.slot === 'T') continue
      if (Math.abs(EMOTIONS[a].energy - EMOTIONS[b].energy) > 0.5) {
        assert.ok(out[i].info.technique || out[i - 1].info.technique === 'riser', `${a} -> ${b} at phrase ${i} has no bridge`)
      }
    }
  }
})

test('long runs tell a story: several emotions and several techniques appear', () => {
  const emotions = new Set(ALL.map((c) => c.info.emotion))
  const techniques = new Set(ALL.map((c) => c.info.technique).filter(Boolean))
  assert.ok(emotions.size >= 5, `${[...emotions]}`)
  assert.ok(techniques.size >= 5, `${[...techniques]}`)
  for (const { d } of RUNS) assert.equal(d.diagnostics.length, 0)
  for (const c of ALL) assert.equal(validatePhrase(c.plan).ok, true)
})

test('riser: tension climbs to the end, timpani roll grows, cymbal swells into the bar line', () => {
  const rs = withTechnique('riser')
  assert.ok(rs.length > 0)
  for (const c of rs) {
    const t = c.plan.tension
    assert.ok(t[3] >= 0.9 && t[3] >= t[0])
    const timp = c.plan.tracks.find((x) => x.patch === 'timpani')
    const roll = timp.notes.filter((n) => n[0] >= 3 * BAR)
    assert.ok(roll.length >= 8)
    assert.ok(roll[roll.length - 1][3] > roll[0][3], 'roll crescendo')
    assert.ok(c.plan.tracks.some((x) => x.patch === 'cymbal' && x.articulation === 'tremolo'))
  }
})

test('hit: the arrival opens with crash, bass drum and timpani together', () => {
  const hs = withTechnique('hit')
  assert.ok(hs.length > 0)
  for (const c of hs) {
    for (const p of ['cymbal', 'bass_drum', 'timpani']) assert.ok(c.plan.tracks.some((x) => x.patch === p && x.notes.some((n) => n[0] === 0)), p)
    assert.equal(c.info.emotion, 'triumph')
  }
})

test('drop: the orchestra falls away to the melody over a quiet bed', () => {
  const ds = withTechnique('drop')
  assert.ok(ds.length > 0)
  for (const c of ds) {
    assert.ok(!c.plan.tracks.some((x) => ['arp', 'perc', 'counter'].includes(x.role)))
    assert.equal(c.plan.tracks.filter((x) => x.role === 'lead').length, 1)
    assert.ok(c.plan.tension[0] <= 0.1)
  }
})

test('lift: a chromatic-mediant phrase a major third away, then home again', () => {
  for (const { out } of RUNS) {
    out.forEach((c, i) => {
      if (c.info.technique !== 'lift') return
      const home = FAMILIES[c.info.family].tonicMidi
      assert.equal(Math.abs(c.plan.tonicMidi - home), 4)
      const next = out[i + 1]
      if (next && next.info.technique !== 'lift' && next.info.family === c.info.family) assert.equal(next.plan.tonicMidi, home, 'returns home')
    })
  }
  assert.ok(withTechnique('lift').length > 0)
})

test('pedal: the bass holds the dominant under the phrase', () => {
  for (const c of withTechnique('pedal')) {
    const bass = c.plan.tracks.filter((x) => x.role === 'bass')
    const dom = degreePc(mod(c.plan.tonicMidi, 12), c.plan.mode, 4)
    const first = bass[0].notes
    assert.ok(first.every((n) => mod(n[2], 12) === dom), `bass on the dominant (${first.map((n) => n[2])})`)
  }
  assert.ok(withTechnique('pedal').length > 0)
})

test('amen: the phrase closes plagally, IV (or iv) to I', () => {
  for (const c of withTechnique('amen')) {
    const last = c.plan.chords.filter((x) => x.bar === 3)
    assert.equal(last.length, 2)
    const tonic = mod(c.plan.tonicMidi, 12)
    assert.ok(last[1].pitches.map((p) => mod(p, 12)).includes(tonic))
    assert.ok(last[0].pitches.map((p) => mod(p, 12)).includes(mod(tonic + 5, 12)), 'the subdominant root')
  }
  assert.ok(withTechnique('amen').length > 0)
})
