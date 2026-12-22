import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, INTENTS } from '../src/music/director.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { symbolRoot } from '../src/music/theory.js'
import { PPQ, TICKS_PER_BAR } from '../src/music/transport.js'
import { RANGES, tierFor } from '../src/music/orchestrator.js'
import { compilePhrase, tickWarp } from '../src/music/score.js'
import { exportSmf } from '../src/music/midi.js'
import { validatePhrase } from '../src/music/validator.js'
import { EVENT_STRIDE, CONTROL_EXPRESSION, CONTROL_SPACE } from '../src/shared/ids.js'

function plans(seed, count, intents = {}) {
  const d = createDirector({ seed })
  const out = []
  for (let i = 0; i < count; i++) {
    if (intents[i]) setIntent(d, intents[i])
    out.push(nextCompiled(d))
  }
  return { out, d }
}

test('every orchestrated note is inside its instrument range', () => {
  const { out, d } = plans(21, 80, { 2: 'texture', 6: 'ornament', 10: 'foundation', 30: 'texture', 40: 'ornament' })
  assert.equal(d.diagnostics.length, 0)
  for (const c of out) {
    for (const t of c.plan.tracks) {
      const [lo, hi] = RANGES[t.patch]
      for (const n of t.notes) assert.ok(n[2] >= lo && n[2] <= hi, `${t.patch} ${n[2]} in phrase ${c.info.index}`)
    }
  }
})

test('realms sound different: each has its own instruments and hall', () => {
  const { out } = plans(3, 60)
  const by = {}
  for (const c of out) {
    const f = c.info.family
    by[f] = by[f] || { patches: new Set(), space: new Set() }
    for (const t of c.plan.tracks) by[f].patches.add(t.patch)
    by[f].space.add(c.plan.space)
  }
  assert.ok(by.vault.patches.has('choir_aah'), 'cathedral has choir')
  assert.ok(!by.river.patches.has('choir_aah'))
  assert.ok([...by.vault.space][0] > [...by.river.space][0], 'cathedral hall is larger')
  assert.ok(by.lumen.patches.has('glass_piano'))
})

test('intensity tiers: quiet passages stay chamber-sized, climaxes add sections', () => {
  assert.equal(tierFor([0.1, 0.1, 0.1, 0.15], 'C'), 0)
  assert.equal(tierFor([0.5, 0.6, 0.7, 0.75], 'Dev'), 2)
  const { out } = plans(5, 30, { 1: 'foundation', 2: 'texture', 3: 'ornament' })
  const sizes = out.map((c) => new Set(c.plan.tracks.map((t) => t.patch)).size)
  assert.ok(Math.max(...sizes) - Math.min(...sizes) >= 4, `orchestration varies in size (${Math.min(...sizes)}..${Math.max(...sizes)} instruments)`)
})

test('percussion appears only at structural moments', () => {
  const { out } = plans(8, 60)
  for (const c of out) {
    const perc = c.plan.tracks.filter((t) => t.role === 'perc')
    // Cadences, climaxes, crossings, and the film techniques that build into or land an arrival.
    if (perc.length) assert.ok(['R', 'R~', 'Aa', 'Aa~', 'Dev', 'T'].includes(c.info.slot) || ['riser', 'hit'].includes(c.info.technique), `percussion in ${c.info.slot}`)
  }
})

test('compile: dynamics become expression ramps, space a hall control, ritardando stretches the last bar', () => {
  const { out } = plans(1, 4)
  const r = out[3] // R: reprise with cadence
  assert.equal(r.info.slot, 'R')
  assert.ok(r.plan.ritardando > 0)
  assert.ok(r.lengthTicks > r.plan.bars * 1920)
  let expr = 0
  let space = 0
  for (let i = 0; i < r.eventCount; i++) {
    const kind = r.events[i * EVENT_STRIDE + 4]
    if (kind === CONTROL_EXPRESSION) expr++
    if (kind === CONTROL_SPACE) space++
  }
  assert.ok(expr >= 8)
  assert.equal(space, 1)
  const w = tickWarp({ bars: 4, ritardando: 0.2 })
  assert.equal(w(1000), 1000)
  assert.ok(w(7680) > 7680 && w(7000) - w(6000) > 1000, 'slower near the end')
})

test('orchestrated plans still pass the score contract', () => {
  const { out } = plans(9, 40, { 3: 'texture', 9: 'ornament' })
  for (const c of out) {
    const r = validatePhrase(c.plan)
    assert.equal(r.ok, true, r.errors.join('; '))
  }
  assert.ok(compilePhrase(out[0].plan).eventCount > 0)
})

function readVlq(b, i) {
  let v = 0
  for (;;) {
    const x = b[i++]
    v = (v << 7) | (x & 0x7f)
    if (!(x & 0x80)) return [v, i]
  }
}

test('MIDI export is a well-formed type 1 file with every note, tempo and dynamics', () => {
  const { out } = plans(2, 12, { 2: 'texture', 4: 'foundation' })
  const ps = out.map((c) => c.plan)
  const bytes = exportSmf(ps)
  const s = (o, n) => String.fromCharCode(...bytes.slice(o, o + n))
  assert.equal(s(0, 4), 'MThd')
  assert.equal(bytes[9], 1, 'format 1')
  const ntrks = (bytes[10] << 8) | bytes[11]
  assert.equal((bytes[12] << 8) | bytes[13], 480)
  let o = 14
  let noteOns = 0
  let tempos = 0
  let cc1 = 0
  for (let t = 0; t < ntrks; t++) {
    assert.equal(s(o, 4), 'MTrk')
    const len = (bytes[o + 4] << 24) | (bytes[o + 5] << 16) | (bytes[o + 6] << 8) | bytes[o + 7]
    let i = o + 8
    const end = i + len
    let ended = false
    while (i < end) {
      ;[, i] = readVlq(bytes, i)
      const st = bytes[i]
      if (st === 0xff) {
        const type = bytes[i + 1]
        const [l, j] = readVlq(bytes, i + 2)
        if (type === 0x51) tempos++
        if (type === 0x2f) ended = true
        i = j + l
      } else {
        const hi = st & 0xf0
        if (hi === 0x90 && bytes[i + 2] > 0) noteOns++
        if (hi === 0xb0 && bytes[i + 1] === 1) cc1++
        i += hi === 0xc0 || hi === 0xd0 ? 2 : 3
      }
    }
    assert.equal(i, end, 'track length matches its events')
    assert.ok(ended, 'end-of-track present')
    o = end
  }
  assert.equal(o, bytes.length)
  let expected = 0
  for (const p of ps) {
    for (const t of p.tracks) {
      if (t.patch === 'cymbal' && t.articulation === 'tremolo') expected += t.notes.reduce((a, n) => a + Math.max(4, Math.round(n[1] / 60)), 0)
      else expected += t.notes.length
    }
  }
  assert.equal(noteOns, expected)
  assert.ok(tempos >= ps.length)
  assert.ok(cc1 > 20)
})

test('brass band: only band instruments and percussion play, every note in range, plans valid', () => {
  const BAND = new Set(['cornet', 'flugelhorn', 'horn', 'euphonium', 'trombone', 'tuba', 'timpani', 'glockenspiel', 'cymbal', 'bass_drum'])
  for (const family of ['lumen', 'river', 'vault']) {
    const d = createDirector({ seed: 6, family, ensemble: 'brass' })
    const used = new Set()
    for (let i = 0; i < 30; i++) {
      if (i % 5 === 2) setIntent(d, ['texture', 'ornament', 'foundation'][i % 3])
      const c = nextCompiled(d)
      assert.equal(validatePhrase(c.plan).ok, true)
      for (const t of c.plan.tracks) {
        used.add(t.patch)
        assert.ok(BAND.has(t.patch), `${family}: ${t.patch} is not in a brass band`)
        const [lo, hi] = RANGES[t.patch]
        for (const n of t.notes) assert.ok(n[2] >= lo && n[2] <= hi, `${t.patch} ${n[2]}`)
      }
    }
    assert.equal(d.diagnostics.length, 0)
    for (const p of ['tuba', 'euphonium']) assert.ok(used.has(p), `${family} uses ${p}`)
    assert.ok(used.has('cornet') || used.has('flugelhorn'))
  }
})

test('the same score can be played by either ensemble', () => {
  const notes = (ensemble) => {
    const d = createDirector({ seed: 2, ensemble })
    const c = nextCompiled(d)
    return c.plan.tracks.filter((t) => t.role === 'lead').slice(0, 1).map((t) => t.notes.map((n) => [n[0], n[2]]))
  }
  assert.deepEqual(notes('brass'), notes('orchestra'), 'composition identical; only instrumentation differs')
})

test('brass colour inside the orchestra: rare, spaced, structural, in range and valid', () => {
  const BAND = ['cornet', 'flugelhorn', 'euphonium', 'tuba']
  for (const seed of [1, 4, 9]) {
    const d = createDirector({ seed })
    let coloured = 0
    let last = -99
    for (let i = 0; i < 120; i++) {
      if (i % 9 === 4) setIntent(d, ['texture', 'ornament', 'foundation'][i % 3])
      const c = nextCompiled(d)
      const band = c.plan.tracks.filter((t) => BAND.includes(t.patch))
      if (c.info.colour) {
        coloured++
        assert.ok(i - last >= 3, `colours at least three phrases apart (${last} -> ${i})`)
        last = i
        assert.ok(band.length > 0, `${c.info.colour} brings band instruments`)
        for (const t of band) {
          const [lo, hi] = RANGES[t.patch]
          for (const n of t.notes) assert.ok(n[2] >= lo && n[2] <= hi, `${t.patch} ${n[2]}`)
        }
      } else assert.equal(band.length, 0, 'no band instruments outside colour moments')
      assert.equal(validatePhrase(c.plan).ok, true)
    }
    assert.ok(coloured >= 8 && coloured <= 40, `seed ${seed}: ${coloured}/120 phrases coloured`)
    assert.equal(d.diagnostics.length, 0)
  }
})

test('the timpani plays the root of the chord it sounds in, through every roll', () => {
  let strokes = 0
  let changes = 0
  for (const family of FAMILY_ORDER) for (const ensemble of ['orchestra', 'brass']) {
    const d = createDirector({ seed: 3, family, ensemble })
    for (let i = 0; i < 80; i++) {
      if (i % 5 === 0) setIntent(d, INTENTS[(i / 5) % 3])
      const c = nextCompiled(d)
      for (const t of c.plan.tracks) if (t.patch === 'timpani') {
        let last = -1
        for (const [tick, , pitch] of t.notes) {
          let chord = c.plan.chords[0]
          for (const ch of c.plan.chords) if (ch.bar * TICKS_PER_BAR + (ch.beat || 0) * PPQ <= tick) chord = ch
          assert.equal(pitch % 12, symbolRoot(chord.symbol), `${family}/${ensemble} phrase ${i}, tick ${tick}: ${pitch} in ${chord.symbol}`)
          assert.ok(pitch >= RANGES.timpani[0] && pitch <= RANGES.timpani[1])
          if (last >= 0 && last !== pitch) changes++
          last = pitch
          strokes++
        }
      }
      // What the taps, cues and previews read.
      c.chordTimeline.forEach((e) => { assert.equal(e.root, symbolRoot(e.symbol)); assert.ok(e.pcs.includes(e.root), e.symbol) })
    }
  }
  assert.ok(strokes > 100 && changes > 0, `${strokes} strokes, ${changes} changes`)
})
