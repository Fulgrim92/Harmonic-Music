import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDirector, nextCompiled, setIntent, setManner, setRide, chooseGate, saveJourney, replayJourney, journeyError, INTENTS } from '../src/music/director.js'
import { CARD_KINDS, CARD_VALUES, MANNERS, NAMED_STYLES, gateOffers, leanOffers, leakBeat, LEAK_MAX } from '../src/music/gates.js'
import { ridden } from '../src/music/echo.js'
import { chordAt } from '../src/music/score.js'
import { symbolRoot, mod } from '../src/music/theory.js'
import { createRng } from '../src/music/rng.js'
import { FAMILY_ORDER } from '../src/music/families.js'
import { encodePiece, decodePiece, scorePrint } from '../src/game/share.js'
import { createManner } from '../src/game/manner.js'
import { EVENT_STRIDE, SEAT_SHIFT } from '../src/shared/ids.js'
import { runOffline } from '../scripts/lib/offline.mjs'
import { turnPlayer } from '../scripts/lib/player.mjs'

// Leaning, echoes and the gates' root (docs/design-cards/leaning.md).

const only = (k) => Object.fromEntries(MANNERS.map((m) => [m, m === k ? 1 : 0]))
const PLAIN = { pulse: 'straight', band: 'orchestra', dialect: 'romantic' }
const sameEvents = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])

test('one gate is what the playing leaned toward, one its neighbour, one a surprise', () => {
  const styles = { arcs: ['drift', 'modal'], weave: ['swing', 'four', 'combo', 'machine'], low: ['half', 'drift'], high: ['extended'] }
  for (const k of MANNERS) {
    const base = gateOffers(PLAIN, {}, 3, createRng(4))
    const got = leanOffers(base, PLAIN, {}, only(k), null)
    const fit = got.filter((o) => o.fit)
    assert.equal(fit.length, 1)
    assert.ok(styles[k].includes(fit[0].value), `${k}: ${fit[0].value}`)
    assert.ok(got.some((o) => o !== fit[0] && NAMED_STYLES.some((s) => s[fit[0].kind] === fit[0].value && s[o.kind] === o.value)), `${k}: a neighbour`)
    assert.ok(got.some((o, i) => o === base[i]), `${k}: a surprise, as drawn`)
  }
  // From any style, any way of playing: other cards, one per kind.
  for (const pulse of CARD_VALUES.pulse) for (const band of CARD_VALUES.band) for (const dialect of CARD_VALUES.dialect) for (const k of MANNERS) for (const n of [2, 3]) {
    const now = { pulse, band, dialect }
    const got = leanOffers(gateOffers(now, {}, n, createRng(1)), now, {}, only(k), { foundation: 2, texture: 0, ornament: 2 })
    assert.equal(new Set(got.map((o) => o.kind)).size, n)
    assert.equal(got.filter((o) => o.fit).length, 1)
    for (const o of got) assert.notEqual(o.value, now[o.kind])
  }
})

test('whoever plays only one way and always follows it still travels', () => {
  for (const k of MANNERS) {
    const d = createDirector({ seed: 3, build: true, autoTravel: false })
    const heard = new Set()
    const offered = new Set()
    for (let i = 0; i < 260; i++) {
      setManner(d, only(k))
      const { info } = nextCompiled(d)
      for (const kind of CARD_KINDS) heard.add(info[kind])
      if (!info.gates) continue
      for (const g of info.gates) offered.add(g.value)
      chooseGate(d, info.gates.findIndex((g) => g.fit))
    }
    assert.ok(heard.size >= 6, `${k} heard ${[...heard]}`)
    assert.ok(offered.size >= 9, `${k} was offered ${[...offered]}`)
  }
})

const base = { active: true, held: false }
const ways = {
  arcs: turnPlayer((n) => n % 3),
  weave: (t) => ({ ...base, x: 0.3 * Math.sin((Math.PI * t) / 0.75), y: -0.3 }),
  low: (t) => ({ ...base, x: 0.15 * Math.sin(t * 0.25), y: -0.55 }),
  high: (t) => ({ ...base, x: 0.25 * Math.sin(t * 0.8), y: 0.55 + 0.15 * Math.sin(t * 1.1) }),
}
const played = (steer) => runOffline({ seed: 2, seconds: 190, render: false, turn: true, autoTravel: false, steer: (t, w) => (w.gates ? { x: 0, y: -0.35, active: false, held: false } : steer(t, w)) })

test('in the world: each way of playing is recognised, and an idle listener is left alone', () => {
  for (const [k, steer] of Object.entries(ways)) {
    const fork = played(steer).phrases.find((c) => c.info.gates)
    const gates = fork.info.gates
    const want = { arcs: ['drift', 'four', 'combo', 'machine'], weave: ['swing', 'four', 'combo', 'machine'], low: ['half', 'drift'], high: ['swing', 'four'] }[k]
    assert.ok(want.includes(gates.find((g) => g.fit).value), `${k}: ${JSON.stringify(gates)}`)
  }
  const idle = played(() => ({ x: 0, y: -0.35, active: false, held: false }))
  assert.equal(idle.director.manner, null)
  assert.ok(idle.phrases.find((c) => c.info.gates).info.gates.every((g) => !g.fit))
  assert.equal(createManner().ready, false)
})

test('the path ridden in the world returns a turn later', () => {
  const r = runOffline({ seed: 2, seconds: 420, render: false, turn: true, autoTravel: false, steer: ways.arcs })
  const echoes = r.phrases.filter((c) => c.info.echo !== null)
  assert.ok(echoes.length >= 2)
  const turnOf = (i) => r.phrases.filter((c) => c.info.gates && c.info.index < i).length
  for (const c of echoes) assert.equal(turnOf(c.info.index) - turnOf(c.info.echo), 1)
  assert.equal(new Set(echoes.map((c) => c.info.echo)).size, echoes.length, 'each line returns once')
})

// A journey of the director alone, with a ride in every phrase that has one.
function journey(options, rides, phrases = 60) {
  const d = createDirector({ build: true, ...options })
  const out = []
  let ask = null
  for (let i = 0; i < phrases; i++) {
    if (rides) setRide(d, i - 1, [255, 15, 60, 0, 240][i % 5])
    if (ask && ask.shapes) setIntent(d, INTENTS.filter((k) => ask.shapes.includes(k))[i % ask.shapes.length])
    out.push(nextCompiled(d))
    ask = out[i].info.ask
  }
  return { d, out }
}

test('an echo is a faint line off to one side that never grates, and changes nothing else', () => {
  let n = 0
  for (const family of FAMILY_ORDER) for (const band of CARD_VALUES.band) CARD_VALUES.pulse.forEach((pulse, s) => {
    const options = { seed: 20 + s, family, band, pulse, dialect: CARD_VALUES.dialect[s % 3] }
    const { d, out } = journey(options, true)
    const { d: without, out: plain } = journey(options, false)
    assert.deepEqual(d.diagnostics, without.diagnostics, 'an echo never makes a phrase fail')
    out.forEach((c, i) => {
      const echo = c.plan.tracks.filter((t) => t.seat)
      assert.equal(echo.length, c.info.echo === null ? 0 : 1)
      assert.deepEqual(c.plan.tracks.filter((t) => !t.seat), plain[i].plan.tracks, `phrase ${i} differs beside the echo`)
      if (!echo.length) return
      n++
      assert.equal(c.info.slot, 'Dev')
      const seated = []
      for (let e = 0; e < c.eventCount; e++) if (c.events[e * EVENT_STRIDE + 4] < 250 && c.events[e * EVENT_STRIDE + 6] >> SEAT_SHIFT) seated.push(e)
      assert.equal(seated.length, echo[0].notes.length)
      const lead = c.plan.tracks.find((t) => t.role === 'lead').notes
      let end = 0
      for (const x of echo[0].notes) {
        assert.ok(x[0] >= end - 2, 'one voice')
        end = x[0] + x[1]
        for (const l of lead) if (l[0] < end - 30 && l[0] + l[1] > x[0] + 30) assert.ok(![1, 11].includes(mod(l[2] - x[2], 12)), `phrase ${i}`)
      }
    })
  })
  assert.ok(n >= 90, `${n} echoes`)
})

test('too short a ride does not return, and a late report counts for its own phrase only', () => {
  const line = { index: 0, tonicMidi: 60, mode: 'major', notes: [[0, 480, 72], [480, 480, 74], [960, 480, 76], [1920, 480, 77]] }
  assert.equal(ridden(line, 1), null)
  assert.deepEqual(ridden(line, 3).notes.length, 3)
  const d = createDirector({ seed: 1, build: true })
  nextCompiled(d)
  setRide(d, 0, 255)
  nextCompiled(d)
  nextCompiled(d) // nobody reported since: the old report is not counted again
  assert.deepEqual(d.inputs.map((x) => x.ride), [undefined, 255, undefined])
})

test('a journey with ridden paths is kept, sent and replayed note for note', () => {
  const { d, out } = journey({ seed: 9, family: 'river' }, true)
  const saved = JSON.parse(JSON.stringify(saveJourney(d)))
  assert.equal(journeyError(saved), null)
  replayJourney(saved).forEach((c, i) => assert.ok(sameEvents(c.events, out[i].events), `phrase ${i}`))
  const back = decodePiece(encodePiece({ journey: saved, from: 20, to: 59 }, scorePrint(out.slice(20))))
  assert.deepEqual(back.journey, saved)
  assert.equal(scorePrint(replayJourney(back.journey).slice(20)), back.print)
  for (const ride of [-1, 0, 256, 1.5, 'x']) assert.equal(journeyError({ ...saved, inputs: [{ ...saved.inputs[0], ride }] }), 'ride')
})

test('a piece sent before the echoes plays the same notes', () => {
  // Made on 2a3d63a, before leaning. If the print changes, old links no longer replay.
  const old = decodePiece(OLD_LINK)
  assert.equal(scorePrint(replayJourney(old.journey).slice(old.from, old.to + 1)), old.print)
})
const OLD_LINK = 'AQUFAgoAAAAAOzL1HEQDnQIGAJcgQwDCADMDpyGwARwBAwN9ICxAoQAII04iugJxIzAAZQBcAIgBLSBSAL0CLQM_AThAOQAKAUwhBQK2IbQBmgAiACsBBQBjII4BEUGFABICMwOfAF0gYSAHI38CViE2ApUDWSG9IHNAbgACASoAcgBGADMAGwKVAKICCw'

test('a gate spells the chord from its root', () => {
  const buf = new Float64Array(LEAK_MAX * EVENT_STRIDE)
  let wrong = 0
  for (const family of FAMILY_ORDER) for (let seed = 1; seed <= 4; seed++) {
    const d = createDirector({ seed, family, build: true })
    for (let i = 0; i < 40; i++) {
      const c = nextCompiled(d)
      for (let tick = 0; tick < 7680; tick += 960) {
        const ch = chordAt(c, tick)
        const root = symbolRoot(ch.symbol)
        if (ch.pcs[0] !== root) wrong++
        const first = (offer) => { assert.ok(leakBeat(buf, offer, 0, 0, 1, 2, 1, ch, c.plan, 'orchestra') > 0); return mod(buf[2], 12) }
        for (const offer of [{ kind: 'pulse', value: 'straight' }, { kind: 'pulse', value: 'drift' }, ...CARD_VALUES.dialect.map((value) => ({ kind: 'dialect', value }))]) assert.equal(first(offer), root, `${offer.value} on ${ch.symbol}`)
        // Its third, fifth and seventh are the ones that sound.
        const n = leakBeat(buf, { kind: 'dialect', value: 'romantic' }, 0, 0, 1, 2, 1, ch, c.plan, 'orchestra')
        for (let k = 0; k < n; k++) {
          const p = buf[k * EVENT_STRIDE + 2]
          assert.ok(ch.pcs.includes(mod(p, 12)) || !(ch.pcs.includes(mod(p + 1, 12)) && mod(p + 1, 12) !== root) , `${ch.symbol}: ${p}`)
        }
      }
    }
  }
  assert.ok(wrong > 100, 'the first pitch class was often not the root')
})
