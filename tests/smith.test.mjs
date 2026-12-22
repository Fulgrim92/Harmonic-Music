import { test } from 'node:test'
import assert from 'node:assert/strict'
import { smithRender, smithSample, smithInstall, SMITH_NAMES, SMITH_RATE } from '../src/audio/smith.js'
import { smithJudge } from '../scripts/lib/smith-measure.mjs'
import { STRIKE_MATERIAL, symbolRoot } from '../src/music/strikes.js'
import { exportSmf } from '../src/music/midi.js'
import { createDirector, nextCompiled, setIntent, setBand, INTENTS } from '../src/music/director.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { BANDS } from '../src/music/band.js'
import { mod, resolveChord, MODES } from '../src/music/theory.js'
import { createRng, rngNext } from '../src/music/rng.js'
import { createEngine, enqueueEvents, renderBlock, setSamples } from '../src/audio/engine.js'
import { PATCHES, ROLES, ARTICULATIONS, EVENT_STRIDE, SMITH_ROOT, SMITH_GATHER } from '../src/shared/ids.js'

// Smithed turning points (docs/design-cards/sound-smith.md).

test('every smithed sound keeps the Sound Smith\'s rules', () => {
  for (const name of SMITH_NAMES) assert.deepEqual(smithJudge(name, smithRender(name), SMITH_RATE).bad, [], name)
})

test('a sound renders the same every time', () => {
  assert.deepEqual(smithRender('strike_arc'), smithRender('strike_arc'))
})

test('a gather is gone on the downbeat', () => {
  for (const name of SMITH_NAMES.filter((n) => n.startsWith('gather'))) {
    const x = smithRender(name)
    const tail = x.subarray(Math.round(SMITH_GATHER * SMITH_RATE)).reduce((a, v) => Math.max(a, Math.abs(v)), 0)
    assert.ok(tail < 0.05, `${name}: ${tail.toFixed(3)}`)
  }
})

test('the browser installer hands over every sound, one at a time', () => {
  const sent = []
  const queue = []
  smithInstall({ postMessage: (m, transfer) => sent.push([m, transfer]) }, (f) => queue.push(f))
  while (queue.length) { assert.equal(queue.length, 1); queue.shift()() }
  assert.deepEqual(sent.map(([m]) => PATCHES[m.patch]), SMITH_NAMES)
  for (const [m, transfer] of sent) assert.ok(m.type === 'samples' && transfer[0] === m.data.buffer && transfer[1] === m.zones.buffer)
})

test('through the engine a strike is sharp, on time and leaves no voice behind', () => {
  const sr = 48000
  for (const name of SMITH_NAMES.filter((n) => n.startsWith('strike'))) {
    const eng = createEngine(sr)
    const s = smithSample(name)
    setSamples(eng, s.patch, s.data, s.zones, s.rate)
    enqueueEvents(eng, new Float64Array([4800, 2 * sr, SMITH_ROOT, 100, s.patch, ROLES.indexOf('perc'), ARTICULATIONS.indexOf('marcato')]), 1)
    const L = new Float32Array(4 * sr)
    renderBlock(eng, 0, L, null, L.length)
    const top = L.reduce((a, v) => Math.max(a, Math.abs(v)), 0)
    const at = L.findIndex((v) => Math.abs(v) > top / 2) - 4800
    assert.ok(at >= 0 && at < 0.012 * sr, `${name}: ${((at / sr) * 1000).toFixed(1)} ms`)
    assert.ok(eng.vState.every((v) => v === 0) && eng.stats.nonFinite === 0, name)
  }
})

const smithNotes = (c) => c.plan.tracks.filter((t) => /^(strike|gather)_/.test(t.patch))
const rootAt = (c, tick) => { let r = null; for (const ch of c.plan.chords) if (ch.bar * 1920 + (ch.beat || 0) * 480 <= tick) r = symbolRoot(ch.symbol); return r }

test('a chord symbol gives its root, whatever the key, spelling or inversion', () => {
  for (const mode of Object.keys(MODES)) for (let tonic = 0; tonic < 12; tonic++) for (let deg = 0; deg < 7; deg++) for (const alt of [-1, 0, 1]) for (const inv of [0, 1]) {
    const r = resolveChord({ deg, alt, q: 'min7', inv }, tonic, mode)
    assert.equal(symbolRoot(r.symbol), r.rootPc, r.symbol)
  }
})

test('in MIDI the smithed sounds take no instrument\'s channel', () => {
  const d = createDirector({ seed: 1, family: 'lumen' })
  const plans = []
  for (let i = 0; i < 48; i++) { if (i % 5 === 0) setIntent(d, INTENTS[(i / 5) % 3]); plans.push(nextCompiled(d).plan) }
  const programs = (ps) => { const b = exportSmf(ps); const out = []; for (let i = 0; i + 1 < b.length; i++) if (b[i] >= 0xc0 && b[i] < 0xd0 && b[i - 1] === 0) out.push(b[i] * 256 + b[i + 1]); return out }
  const without = plans.map((p) => ({ ...p, tracks: p.tracks.filter((t) => !/^(strike|gather)_/.test(t.patch)) }))
  assert.ok(plans.some((p) => p.tracks.some((t) => /^gather_/.test(t.patch))))
  assert.ok(programs(plans).length > 5)
  assert.deepEqual(programs(plans), programs(without))
})

test('strikes mark arrivals and new cards, gathers end on the bar line, both on the chord\'s root', () => {
  let strikes = 0
  let gathers = 0
  for (const family of FAMILY_ORDER) for (const band of BANDS) {
    const d = createDirector({ seed: 4, family, band })
    const rng = createRng(31)
    for (let i = 0; i < 60; i++) {
      if (rngNext(rng) < 0.4) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
      if (i === 20) setBand(d, BANDS[(BANDS.indexOf(band) + 1) % 3])
      const c = nextCompiled(d)
      const { technique, slot, arrive } = c.info
      const wants = technique === 'drop' ? [] : [technique === 'hit' || arrive ? 'strike' : null, technique === 'riser' || slot === 'T' ? 'gather' : null].filter(Boolean)
      assert.deepEqual(smithNotes(c).map((t) => t.patch), wants.map((w) => `${w}_${STRIKE_MATERIAL[c.info.band]}`), `${family}/${band} phrase ${i}`)
      for (let e = 0; e < c.eventCount; e++) {
        const [t, dur, pitch, , patch] = c.events.subarray(e * EVENT_STRIDE, (e + 1) * EVENT_STRIDE)
        const name = PATCHES[patch] || ''
        if (name.startsWith('strike')) { strikes++; assert.equal(t, 0); assert.equal(mod(pitch, 12), rootAt(c, 0)) }
        if (!name.startsWith('gather')) continue
        gathers++
        assert.equal(mod(pitch, 12), rootAt(c, 4 * 1920 - 1))
        assert.ok(Math.abs(t + dur - c.lengthTicks) < 1e-6)
        // At its own speed the sound reaches its end exactly there.
        const seconds = (dur * 60) / (c.bpm * 480)
        assert.ok(Math.abs(seconds * 2 ** ((pitch - SMITH_ROOT) / 12) - SMITH_GATHER) < 0.005, `${seconds}`)
      }
    }
    assert.equal(d.diagnostics.length, 0)
  }
  assert.ok(strikes >= 9 && gathers >= 9, `${strikes} strikes, ${gathers} gathers`)
})
