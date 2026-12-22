import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, setPulse, setBand, setDialect, requestTravel, saveJourney, replayJourney, journeyError, INTENTS } from '../src/music/director.js'
import { PULSES } from '../src/music/pulse.js'
import { BANDS, PLAYER_VOICES } from '../src/music/band.js'
import { DIALECTS } from '../src/music/dialect.js'
import { RANGES } from '../src/music/orchestrator.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { isDiatonic, mod } from '../src/music/theory.js'
import { createRng, rngNext } from '../src/music/rng.js'
import { PATCHES } from '../src/shared/ids.js'

// Band and Colour cards (docs/design-cards/bands-and-colours.md): music proof, offline.

function journey(family, style, phrases, seed = 3) {
  const d = createDirector({ seed, family, autoTravel: false, ...style })
  const rng = createRng(seed * 17 + 5)
  const out = []
  for (let i = 0; i < phrases; i++) {
    if (rngNext(rng) < 0.3) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
    out.push(nextCompiled(d))
  }
  return out
}
const lead = (c) => c.plan.tracks.find((t) => t.role === 'lead').notes
const sameEvents = (a, b) => a.length === b.length && a.every((c, i) => c.events.length === b[i].events.length && c.events.every((x, k) => x === b[i].events[k]))
const chordsAt = (c, tick) => { let cur = c.plan.chords[0]; for (const ch of c.plan.chords) if (ch.bar * 1920 + (ch.beat || 0) * 480 <= tick) cur = ch; return cur.pitches.map((p) => mod(p, 12)) }

test('orchestra and romantic are the game as it was', () => {
  for (const family of FAMILY_ORDER) assert.ok(sameEvents(journey(family, {}, 30), journey(family, { pulse: 'straight', band: 'orchestra', dialect: 'romantic' }, 30)), family)
})

test('all 45 styles validate on every phrase, in every family', () => {
  for (const family of FAMILY_ORDER) for (const pulse of PULSES) for (const band of BANDS) for (const dialect of DIALECTS) {
    const d = createDirector({ seed: 5, family, pulse, band, dialect })
    const rng = createRng(77)
    for (let i = 0; i < 40; i++) {
      if (rngNext(rng) < 0.3) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
      if (rngNext(rng) < 0.05) requestTravel(d)
      nextCompiled(d)
    }
    assert.equal(d.diagnostics.length, 0, `${family}/${pulse}/${band}/${dialect}: ${JSON.stringify(d.diagnostics[0])}`)
  }
})

test('the melody keeps its pitches and its timing in every band and colour', () => {
  for (const family of FAMILY_ORDER) {
    const ref = journey(family, {}, 24)
    for (const band of BANDS) for (const dialect of DIALECTS) {
      journey(family, { band, dialect }, 24).forEach((c, i) => {
        // An instrument may sing the line whole octaves away, never a different line.
        const a = lead(ref[i]).map((n) => [n[0], n[2]])
        const b = lead(c).map((n) => [n[0], n[2]])
        const shift = b[0][1] - a[0][1]
        assert.equal(mod(shift, 12), 0)
        assert.deepEqual(b, a.map(([t, p]) => [t, p + shift]), `${family}/${band}/${dialect} phrase ${i}`)
      })
    }
  }
})

test('a colour respells most chords, stays in the key and keeps the melody on its chord tones', () => {
  for (const family of FAMILY_ORDER) {
    const ref = journey(family, {}, 24)
    for (const dialect of ['extended', 'modal']) {
      let changed = 0
      journey(family, { dialect }, 24).forEach((c, i) => {
        if (JSON.stringify(c.plan.chords.map((x) => x.symbol)) !== JSON.stringify(ref[i].plan.chords.map((x) => x.symbol))) changed++
        for (const ch of c.plan.chords) for (const p of ch.pitches) {
          const old = chordsAt(ref[i], ch.bar * 1920 + (ch.beat || 0) * 480)
          assert.ok(old.includes(mod(p, 12)) || isDiatonic(mod(p, 12), mod(c.plan.tonicMidi, 12), c.plan.mode), `${family}/${dialect} ${ch.symbol}: foreign tone`)
        }
        for (const n of lead(ref[i])) {
          const pc = mod(n[2], 12)
          if (chordsAt(ref[i], n[0]).includes(pc)) assert.ok(chordsAt(c, n[0]).includes(pc), `${family}/${dialect} phrase ${i}: melody note at ${n[0]} lost its chord`)
        }
      })
      assert.ok(changed >= 18, `${family}/${dialect}: ${changed} of 24 phrases changed`)
    }
  }
})

test('each band plays its own instruments, inside their ranges', () => {
  const own = {
    combo: ['vibes', 'flugelhorn', 'clarinet', 'epiano', 'glass_piano', 'upright', 'cymbal', 'strike_wood', 'gather_wood'],
    machine: ['saw_lead', 'synth_pluck', 'synth_pad', 'sub_bass', 'cymbal', 'strike_arc', 'gather_arc'],
  }
  for (const family of FAMILY_ORDER) for (const band of ['combo', 'machine']) for (const pulse of PULSES) {
    for (const c of journey(family, { band, pulse }, 24)) for (const t of c.plan.tracks) {
      assert.ok(own[band].includes(t.patch) || ['kick', 'snare', 'hat', 'hat_open', 'ride'].includes(t.patch), `${band}: ${t.patch}`)
      const [lo, hi] = RANGES[t.patch]
      for (const n of t.notes) assert.ok(n[2] >= lo && n[2] <= hi, `${t.patch} ${n[2]}`)
    }
  }
  for (const b of BANDS) for (const p of [...PLAYER_VOICES[b].glide, PLAYER_VOICES[b].answer, PLAYER_VOICES[b].echo]) assert.ok(PATCHES.includes(p), p)
})

test('a journey that changes cards saves and replays to identical events', () => {
  const d = createDirector({ seed: 8, family: 'vault', band: 'combo' })
  const rng = createRng(9)
  const pick = (a) => a[Math.floor(rngNext(rng) * a.length) % a.length]
  const out = []
  for (let i = 0; i < 50; i++) {
    if (i % 4 === 1) setPulse(d, pick(PULSES))
    if (i % 5 === 2) setBand(d, pick(BANDS))
    if (i % 6 === 3) setDialect(d, pick(DIALECTS))
    if (rngNext(rng) < 0.3) setIntent(d, pick(INTENTS))
    out.push(nextCompiled(d))
  }
  const saved = JSON.parse(JSON.stringify(saveJourney(d)))
  assert.equal(journeyError(saved), null)
  assert.ok(sameEvents(replayJourney(saved), out))
  saved.inputs[2].band = 'kazoo'
  assert.equal(journeyError(saved), 'band')
})
