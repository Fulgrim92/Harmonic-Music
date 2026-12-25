import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, setPulse, setBand, setDialect, chooseGate, requestTravel, saveJourney, replayJourney, journeyError, INTENTS } from '../src/music/director.js'
import { PULSES, TEMPO_STEP, PULSE_TEMPO } from '../src/music/pulse.js'
import { CARD_KINDS, CARD_VALUES, leakBeat, LEAK_MAX, styleTitle, arrivalLine } from '../src/music/gates.js'
import { RANGES } from '../src/music/orchestrator.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { isDiatonic, mod } from '../src/music/theory.js'
import { createRng, rngNext } from '../src/music/rng.js'
import { PATCHES, EVENT_STRIDE, SEAT_SHIFT } from '../src/shared/ids.js'
import { createEngine, enqueueEvents, renderBlock } from '../src/audio/engine.js'
import { STYLE_GATES, KIND_STYLE } from '../src/game/world.js'
import { runOffline } from '../scripts/lib/offline.mjs'

// Gates and turns (docs/design-cards/gates.md).

const sameEvents = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
const drums = ['kick', 'snare', 'hat', 'hat_open', 'ride']

test('a turn ends in a rest with a fork, also after early travel', () => {
  for (const family of FAMILY_ORDER) {
    const d = createDirector({ seed: 2, family })
    let since = 0
    const turns = []
    for (let i = 0; i < 120; i++) {
      const { info } = nextCompiled(d)
      since++
      if (!info.gates) continue
      assert.equal(info.slot, 'C~')
      assert.equal(info.gates.length, turns.length ? 3 : 2)
      turns.push(since)
      since = 0
    }
    assert.ok(turns.length >= 7 && turns.every((n) => n >= 10 && n <= 16), `${family}: ${turns}`)
  }
  // A player who leaves every realm as early as the travel ring allows.
  const d = createDirector({ seed: 4 })
  let since = 0
  let forks = 0
  for (let i = 0; i < 150; i++) {
    if (d.phrasesInFamily >= 6 && !d.offers) requestTravel(d)
    since++
    assert.ok(since <= 20, `no fork for ${since} phrases`)
    if (nextCompiled(d).info.gates) { forks++; since = 0 }
  }
  assert.ok(forks >= 7)
})

test('gates offer other cards, one per kind, and a long journey offers them all', () => {
  const seen = new Set()
  const d = createDirector({ seed: 6 })
  for (let i = 0; i < 400; i++) {
    const { info } = nextCompiled(d)
    if (!info.gates) continue
    assert.equal(new Set(info.gates.map((g) => g.kind)).size, info.gates.length)
    for (const g of info.gates) {
      assert.ok(CARD_VALUES[g.kind].includes(g.value))
      assert.notEqual(g.value, info[g.kind])
      seen.add(g.value)
    }
    chooseGate(d, i % info.gates.length)
  }
  assert.equal(seen.size, 11)
  assert.equal(d.diagnostics.length, 0)
})

test('a gate swaps only its card; passing between changes nothing', () => {
  const play = (pick) => {
    const d = createDirector({ seed: 3, family: 'river' })
    const out = []
    for (let i = 0; i < 30; i++) {
      out.push(nextCompiled(d))
      if (out[i].info.gates) pick(d, out[i].info.gates)
    }
    return out
  }
  const none = play(() => {})
  const changedMind = play((d) => { chooseGate(d, 1); chooseGate(d, -1) })
  none.forEach((c, i) => assert.ok(sameEvents(c.events, changedMind[i].events), `phrase ${i}`))
  for (const k of [0, 1]) {
    let offer = null
    const one = play((d, gates) => { if (!offer) { offer = gates[k]; chooseGate(d, k) } })
    const at = one.findIndex((c) => c.info.gates)
    for (let i = 0; i <= at; i++) assert.ok(sameEvents(one[i].events, none[i].events))
    assert.equal(one[at + 1].info.arrive, offer.kind)
    for (let i = at + 1; i < one.length; i++) {
      for (const kind of CARD_KINDS) assert.equal(one[i].info[kind], kind === offer.kind ? offer.value : none[i].info[kind])
      assert.equal(one[i].info.slot, none[i].info.slot)
      assert.ok(!sameEvents(one[i].events, none[i].events), `phrase ${i} sounds the same`)
    }
  }
  // A choice made when there is no fork is ignored.
  const d = createDirector({ seed: 3 })
  nextCompiled(d)
  chooseGate(d, 0)
  assert.equal(d.gate, -1)
})

test('every card can follow every other in every realm, and the tempo never jumps', () => {
  for (const family of FAMILY_ORDER) for (const [kind, set] of [['pulse', setPulse], ['band', setBand], ['dialect', setDialect]]) {
    for (const from of CARD_VALUES[kind]) for (const to of CARD_VALUES[kind]) {
      if (from === to) continue
      const d = createDirector({ seed: 7, family, autoTravel: false, [kind]: from })
      // Emotions move the tempo a little on their own: the pulse's share is the ratio to the same journey in 'straight'.
      const plain = createDirector({ seed: 7, family, autoTravel: false })
      let feel = nextCompiled(d).bpm / nextCompiled(plain).bpm
      set(d, to)
      for (let i = 0; i < 6; i++) {
        const c = nextCompiled(d)
        const now = c.bpm / nextCompiled(plain).bpm
        assert.ok(Math.abs(now / feel - 1) <= TEMPO_STEP + 0.003, `${from} to ${to}: ${feel} to ${now}`)
        feel = now
        assert.equal(c.info.arrive, i === 0 ? kind : null)
      }
      if (kind === 'pulse') assert.ok(Math.abs(feel - PULSE_TEMPO[to]) < 0.002)
      assert.equal(d.diagnostics.length, 0, `${family} ${from} to ${to}: ${JSON.stringify(d.diagnostics[0])}`)
    }
  }
})

test('the transition bar: the old band holds under the new one, new drums keep time, then fill', () => {
  const d = createDirector({ seed: 7, family: 'lumen', autoTravel: false })
  nextCompiled(d)
  setBand(d, 'machine')
  let plan = nextCompiled(d).plan
  const held = plan.tracks.find((t) => t.role === 'inner' && t.patch === 'violas')
  assert.ok(held && held.notes.length && held.notes.every((n) => n[0] + n[1] <= 1920))
  assert.ok(!nextCompiled(d).plan.tracks.some((t) => t.patch === 'violas'))
  setPulse(d, 'four')
  plan = nextCompiled(d).plan
  const kick = plan.tracks.find((t) => t.patch === 'kick').notes
  assert.ok(kick.every((n) => n[0] >= 1920), 'no kick in the transition bar')
  assert.ok(plan.tracks.find((t) => t.patch === 'snare').notes.some((n) => n[0] >= 1440 && n[0] < 1920), 'a fill into bar 2')
})

test('a journey through gates replays exactly', () => {
  const d = createDirector({ seed: 12, family: 'vault' })
  const rng = createRng(5)
  const out = []
  let passed = 0
  for (let i = 0; i < 90; i++) {
    if (rngNext(rng) < 0.3) setIntent(d, INTENTS[Math.floor(rngNext(rng) * 3) % 3])
    if (rngNext(rng) < 0.04) requestTravel(d)
    out.push(nextCompiled(d))
    if (out[i].info.gates && rngNext(rng) < 0.8) { chooseGate(d, Math.floor(rngNext(rng) * out[i].info.gates.length)); passed++ }
  }
  assert.ok(passed >= 4)
  const saved = JSON.parse(JSON.stringify(saveJourney(d)))
  assert.equal(journeyError(saved), null)
  replayJourney(saved).forEach((c, i) => {
    assert.ok(sameEvents(c.events, out[i].events), `phrase ${i}`)
    assert.equal(c.bpm, out[i].bpm)
    assert.deepEqual(c.info, out[i].info)
  })
})

test('the leak plays tones of the chord or the key, in range, on the pulse it announces', () => {
  const out = new Float64Array(LEAK_MAX * EVENT_STRIDE)
  const FPT = 50
  for (const family of FAMILY_ORDER) {
    const d = createDirector({ seed: 1, family, autoTravel: false })
    for (let i = 0; i < 10; i++) {
      const c = nextCompiled(d)
      const key = c.plan
      for (const ch of c.chordTimeline) for (const kind of CARD_KINDS) for (const value of CARD_VALUES[kind]) for (const band of CARD_VALUES.band) {
        let total = 0
        for (let beat = 0; beat < 4; beat++) {
          const n = leakBeat(out, { kind, value }, beat, 1000, FPT, 1, 0.5, ch, key, band)
          assert.ok(n <= LEAK_MAX)
          total += n
          for (let k = 0; k < n; k++) {
            const [start, dur, pitch, vel, patch, , art] = out.subarray(k * EVENT_STRIDE, (k + 1) * EVENT_STRIDE)
            const name = PATCHES[patch]
            assert.ok(start >= 1000 && start < 1000 + 480 * FPT && dur > 0 && vel > 0 && vel <= 127 && art >> SEAT_SHIFT === 1)
            assert.ok(pitch >= RANGES[name][0] && pitch <= RANGES[name][1], `${value}: ${name} ${pitch}`)
            if (!drums.includes(name)) assert.ok(ch.pcs.includes(mod(pitch, 12)) || isDiatonic(mod(pitch, 12), mod(key.tonicMidi, 12), key.mode), `${value} on ${ch.symbol}: ${pitch}`)
          }
        }
        assert.ok(total > 0, value)
      }
    }
  }
  // Strokes of a drum gate are strokes that pulse really plays.
  for (const pulse of PULSES.filter((p) => !['straight', 'drift'].includes(p))) {
    const real = new Set()
    const d = createDirector({ seed: 1, family: 'river', autoTravel: false, pulse })
    for (let i = 0; i < 12; i++) for (const t of nextCompiled(d).plan.tracks) if (drums.includes(t.patch)) for (const n of t.notes) real.add(`${t.patch}@${n[0] % 1920}`)
    for (let beat = 0; beat < 4; beat++) {
      const n = leakBeat(out, { kind: 'pulse', value: pulse }, beat, 0, 1, 2, 1, { pcs: [0, 4, 7], root: 0 }, { tonicMidi: 60, mode: 'major' }, 'orchestra')
      for (let k = 0; k < n; k++) assert.ok(real.has(`${PATCHES[out[k * EVENT_STRIDE + 4]]}@${beat * 480 + out[k * EVENT_STRIDE]}`), `${pulse} beat ${beat}`)
    }
  }
})

test('a leak is heard from its own side', () => {
  const SR = 48000
  const level = (kind, value, seat) => {
    const eng = createEngine(SR)
    const out = new Float64Array(LEAK_MAX * EVENT_STRIDE)
    const n = leakBeat(out, { kind, value }, 0, 100, 60, seat, 1, { pcs: [0, 4, 7], root: 0 }, { tonicMidi: 60, mode: 'major' }, 'orchestra')
    enqueueEvents(eng, out, n)
    const L = new Float32Array(128)
    const R = new Float32Array(128)
    let l = 0
    let r = 0
    for (let f = 0; f < SR / 2; f += 128) {
      renderBlock(eng, f, L, R, 128)
      for (let i = 0; i < 128; i++) { l += L[i] * L[i]; r += R[i] * R[i] }
    }
    return 10 * Math.log10(l / r)
  }
  for (const kind of CARD_KINDS) for (const value of CARD_VALUES[kind]) {
    assert.ok(level(kind, value, 1) > 3, `${value} left: ${level(kind, value, 1)} dB`)
    assert.ok(level(kind, value, 3) < -3, `${value} right: ${level(kind, value, 3)} dB`)
    assert.ok(Math.abs(level(kind, value, 2)) < 3, `${value} middle: ${level(kind, value, 2)} dB`)
  }
})

// The whole chain, as in the browser: director, scheduler, world and a player.
const forkWorld = (steer, extra = {}) => {
  const during = { kinds: new Set(), sections: 0, responses: 0 }
  const r = runOffline({
    seed: 1, seconds: 150, render: false, autoTravel: false, steer: (t, w) => {
      if (w.gates) {
        for (let i = 0; i < w.kind.length; i++) if (w.state[i] === 1 && w.spawn[i] >= w.gateStart) during.kinds.add(w.kind[i])
        if (w.secIdx >= 0) during.sections++
        if (w.respStart >= w.gateStart) during.responses++
      }
      return steer(t, w)
    }, ...extra,
  })
  const at = r.phrases.findIndex((c) => c.info.gates)
  return { r, during, fork: r.phrases[at], next: r.phrases[at + 1] }
}
const home = { x: 0, y: -0.35, active: false, held: false }
const stay = { x: 0, y: -0.35, active: true, held: false }

test('in the world: steer through a gate, change your mind, or pass between', () => {
  const loud = [] // loud[gate steered to][gate heard]
  for (const k of [0, 1]) {
    const { fork, next, during, r } = forkWorld((t, w) => (w.gates ? { x: STYLE_GATES[0][k][0], y: STYLE_GATES[0][k][1], active: true, held: false } : stay))
    const g = fork.info.gates[k]
    assert.equal(next.info[g.kind], g.value)
    assert.deepEqual([...during.kinds], [KIND_STYLE], 'nothing else is asked')
    assert.equal(during.sections, 0)
    assert.equal(during.responses, 0)
    // Each gate was heard in both bars before it could be reached.
    const heard = r.leaked.filter((x) => x.gate === fork.info.gates[0] || x.gate === fork.info.gates[1])
    const starts = heard.map((x) => x.event[0])
    const bar = (48000 * 240) / fork.bpm
    const first = Math.min(...starts)
    const beats = new Set(heard.map((x) => Math.floor((x.event[0] - first + 2) / (bar / 4))))
    assert.equal(beats.size, 8, 'all eight beats of the two bars sound')
    for (const o of [0, 1]) for (const b of [0, 1]) assert.ok(heard.some((x) => x.offer === o && x.event[0] >= first + b * bar - 2 && x.event[0] < first + (b + 1) * bar - 2), `gate ${o} bar ${b}`)
    // The one the light is at is clearer than the other.
    const vel = (o) => Math.max(...heard.filter((x) => x.offer === o && x.event[0] > first + bar).map((x) => x.event[3]))
    loud.push([vel(0), vel(1)])
  }
  assert.ok(loud[0][0] > 1.5 * loud[1][0] && loud[1][1] > 1.5 * loud[0][1], 'steering toward a gate brings it out')
  // In at first, then away again before the end: nothing changes.
  const back = forkWorld((t, w) => (w.gates && w.lastFrame < w.gateStart + 2.5 * w.gateBar ? { x: STYLE_GATES[0][1][0], y: STYLE_GATES[0][1][1], active: true, held: false } : stay))
  assert.ok(back.r.picks.length >= 2)
  assert.equal(back.next.info.arrive, null)
  for (const who of [home, stay]) {
    const idle = forkWorld(() => who)
    assert.equal(idle.next.info.arrive, null)
    assert.equal(idle.r.picks.length, 0)
    assert.ok(idle.r.leaked.length > 0, 'an idle listener still hears the gates')
  }
})

test('styles are named, fusions by their cards', () => {
  assert.equal(styleTitle({ pulse: 'straight', band: 'orchestra', dialect: 'romantic' }), 'Symphonic')
  assert.equal(styleTitle({ pulse: 'swing', band: 'combo', dialect: 'extended' }), 'Jazz')
  assert.equal(styleTitle({ pulse: 'swing', band: 'orchestra', dialect: 'romantic' }), 'Swing')
  assert.equal(styleTitle({ pulse: 'four', band: 'combo', dialect: 'romantic' }), 'Four on the floor + Combo')
  for (const kind of CARD_KINDS) for (const value of CARD_VALUES[kind]) assert.ok(!arrivalLine({ pulse: 'half', band: 'combo', dialect: 'modal', [kind]: value }, kind).includes('undefined'))
})
