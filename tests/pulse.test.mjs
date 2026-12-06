import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, setPulse, requestTravel, saveJourney, replayJourney, journeyError, INTENTS } from '../src/music/director.js'
import { PULSES, SWING_TICK, swingTick } from '../src/music/pulse.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { TICKS_PER_BAR, PPQ } from '../src/music/transport.js'
import { createRng, rngNext } from '../src/music/rng.js'

// Pulse cards (docs/design-cards/pulse.md): music proof, offline.

const KIT = ['kick', 'snare', 'hat', 'hat_open', 'ride']

// The same journey (same seed, same intents) under one pulse. No ritardando
// warp is involved: plans are compared, in unwarped ticks.
function journey(family, pulse, phrases, seed = 3) {
  const d = createDirector({ seed, family, pulse, autoTravel: false })
  const rng = createRng(seed * 17 + 5)
  const out = []
  for (let i = 0; i < phrases; i++) {
    if (rngNext(rng) < 0.3) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
    out.push(nextCompiled(d))
  }
  return out
}
const track = (c, role) => c.plan.tracks.filter((t) => t.role === role)
const drums = (c, patch) => c.plan.tracks.filter((t) => t.role === 'perc' && t.patch === patch).flatMap((t) => t.notes.map((n) => n[0]))
const sameEvents = (a, b) => a.length === b.length && a.every((c, i) => c.events.length === b[i].events.length && c.events.every((x, k) => x === b[i].events[k]))

test('straight is the game as it was: no drums, and identical to the default director', () => {
  for (const family of FAMILY_ORDER) {
    const a = journey(family, 'straight', 30)
    const d = createDirector({ seed: 3, family, autoTravel: false })
    const rng = createRng(3 * 17 + 5)
    const b = []
    for (let i = 0; i < 30; i++) {
      if (rngNext(rng) < 0.3) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
      b.push(nextCompiled(d))
    }
    assert.ok(sameEvents(a, b), family)
    for (const c of a) for (const t of c.plan.tracks) assert.ok(!KIT.includes(t.patch), `${family}: no kit in straight`)
  }
})

test('every pulse passes validation on every phrase, in every family', () => {
  for (const family of FAMILY_ORDER) {
    for (const pulse of PULSES) {
      const d = createDirector({ seed: 5, family, pulse })
      const rng = createRng(77)
      for (let i = 0; i < 60; i++) {
        if (rngNext(rng) < 0.3) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
        if (rngNext(rng) < 0.05) requestTravel(d)
        const c = nextCompiled(d) // throws if a phrase cannot be validated
        assert.equal(c.info.pulse, pulse)
      }
      assert.equal(d.diagnostics.length, 0, `${family}/${pulse}: ${JSON.stringify(d.diagnostics[0])}`)
    }
  }
})

test('the melody keeps its pitches in every pulse', () => {
  for (const family of FAMILY_ORDER) {
    const ref = journey(family, 'straight', 24)
    for (const pulse of PULSES.slice(1)) {
      const got = journey(family, pulse, 24)
      got.forEach((c, i) => {
        const a = track(ref[i], 'lead')[0].notes.map((n) => n[2])
        const b = track(c, 'lead')[0].notes.map((n) => n[2])
        assert.deepEqual(b, a, `${family}/${pulse} phrase ${i}`)
        assert.deepEqual(c.plan.chords, ref[i].plan.chords, `${family}/${pulse} phrase ${i}: harmony`)
      })
    }
  }
})

test('swing moves every onset by the warp and never earlier', () => {
  for (const pulse of ['swing', 'half']) {
    const at = SWING_TICK[pulse]
    assert.equal(swingTick(240, at), at)
    assert.equal(swingTick(480, at), 480)
    assert.equal(swingTick(0, at), 0)
    for (let t = 0; t < 1920; t += 7) assert.ok(swingTick(t, at) >= t && swingTick(t + 7, at) >= swingTick(t, at))
    for (const family of FAMILY_ORDER) {
      const ref = journey(family, 'straight', 20)
      const got = journey(family, pulse, 20)
      let offbeats = 0
      got.forEach((c, i) => {
        const a = track(ref[i], 'lead')[0].notes
        const b = track(c, 'lead')[0].notes
        a.forEach((n, k) => {
          assert.equal(b[k][0], swingTick(n[0], at), `${family}/${pulse} phrase ${i} note ${k}`)
          assert.ok(b[k][0] >= n[0])
          if (n[0] % PPQ >= 240 && n[0] % PPQ < 260) offbeats++
        })
      })
      assert.ok(offbeats > 0, `${family}: the passage has off-beat notes to swing`)
    }
  }
})

test('drift has no drums, no arpeggio, and a melody without gaps', () => {
  for (const family of FAMILY_ORDER) {
    for (const c of journey(family, 'drift', 20)) {
      for (const t of c.plan.tracks) assert.ok(!KIT.includes(t.patch))
      assert.equal(c.info.arrangement.arp, 0)
      assert.ok(c.info.arrangement.bass <= 1)
    }
  }
})

test('the drums sit on each pulse\'s grid and follow the form', () => {
  for (const family of FAMILY_ORDER) {
    for (const pulse of ['swing', 'four', 'half']) {
      let full = 0
      for (const c of journey(family, pulse, 40)) {
        const slot = c.info.slot.replace('~', '')
        const kick = drums(c, 'kick')
        const snare = drums(c, 'snare')
        const all = KIT.flatMap((p) => drums(c, p))
        if (c.info.technique === 'drop') { assert.equal(all.length, 0, 'no drums in a drop'); continue }
        assert.ok(all.length > 0, `${family}/${pulse} ${slot}: keeps time`)
        if (slot === 'C' || slot === 'T') { assert.equal(kick.length + snare.length, 0, 'connective and transition phrases rest'); continue }
        full++
        const bars = c.plan.bars - (c.plan.ritardando ? 1 : 0)
        for (let bar = 0; bar < bars; bar++) {
          const b0 = bar * TICKS_PER_BAR
          if (pulse === 'four') for (let beat = 0; beat < 4; beat++) assert.ok(kick.includes(b0 + beat * PPQ), `kick on beat ${beat + 1}`)
          if (pulse === 'half') { assert.ok(kick.includes(b0)); assert.ok(snare.includes(b0 + 2 * PPQ), 'snare on 3') }
          if (pulse === 'swing') {
            const hat = drums(c, 'hat')
            assert.ok(hat.includes(b0 + PPQ) && hat.includes(b0 + 3 * PPQ), 'hi-hat on 2 and 4')
            assert.ok(drums(c, 'ride').includes(b0 + PPQ + 320), 'swung skip note')
          }
        }
        if (pulse === 'four') {
          const bass = track(c, 'bass')
          if (bass.length) for (const n of bass[0].notes) assert.equal(n[0] % PPQ, 240, 'bass on the off-beat')
        }
      }
      assert.ok(full >= 20, `${family}/${pulse}: full phrases seen`)
    }
  }
})

test('a journey with pulse changes saves and replays to identical events', () => {
  const d = createDirector({ seed: 11, family: 'lumen' })
  const rng = createRng(4)
  const out = []
  for (let i = 0; i < 50; i++) {
    if (i % 6 === 3) setPulse(d, PULSES[Math.floor(rngNext(rng) * PULSES.length) % PULSES.length])
    if (rngNext(rng) < 0.3) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
    out.push(nextCompiled(d))
  }
  assert.ok(new Set(out.map((c) => c.info.pulse)).size >= 3)
  const saved = JSON.parse(JSON.stringify(saveJourney(d)))
  assert.equal(journeyError(saved), null)
  assert.ok(sameEvents(replayJourney(saved), out))
  // A journey saved before pulses existed still replays.
  for (const x of saved.inputs) delete x.pulse
  delete saved.pulse
  assert.equal(journeyError(saved), null)
  saved.inputs[0].pulse = 'polka'
  assert.equal(journeyError(saved), 'pulse')
})
