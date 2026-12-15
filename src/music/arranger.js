import { degreeToMidi, voiceChord, nearestPcPitch, pcAtOrAbove, mod } from './theory.js'
import { rngNext } from './rng.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'
import { chordTick, resolved, pcsAt } from './transform.js'

// Realizes a degree-space skeleton into a phrase plan (score contract §6):
// lead, voice-led pad, bass pattern, harp arpeggio and counter-line, each
// only when its arrangement level asks for it. Deterministic for a given rng.
//
// arr: { bass: 0..3 (off, pedal, pulse, walk), pad: 0..2, arp: 0..2, counter: 0..1 }
// ctx: { rng, prev: { voicing, bassPitch, counterPitch }, startBar, revision,
//        formRole, motifId, tension[], quote (degrees) | null, meta }

const BASS_LO = 33
const BASS_HI = 52
const ARR_ARP_LO = 62
const ARR_ARP_HI = 86

// Seeded, bounded humanization. Onsets only ever lag (never anticipate a beat or a
// chord change); velocities and durations vary both ways.
function jitter(rng, amount) {
  return Math.round((rngNext(rng) * 2 - 1) * amount)
}

function lag(rng, amount) {
  return Math.round(rngNext(rng) * amount)
}

function clampVel(v) {
  return Math.max(1, Math.min(127, Math.round(v)))
}

function fitRange(pitch, lo, hi) {
  while (pitch < lo) pitch += 12
  while (pitch > hi) pitch -= 12
  return pitch
}

// Resolved harmony per chord: tick span, pitch classes (root first), bass pitch class, symbol.
export function chordSpans(sk) {
  const end = sk.bars * TICKS_PER_BAR
  return sk.chords.map((c, i) => {
    const r = resolved(sk, c)
    const start = chordTick(c)
    const stop = i + 1 < sk.chords.length ? chordTick(sk.chords[i + 1]) : end
    return { start, stop, pcs: r.pcs, bassPc: r.bassPc, symbol: r.symbol }
  })
}

export function realize(sk, family, arr, ctx) {
  const rng = ctx.rng
  const end = sk.bars * TICKS_PER_BAR
  const tension = ctx.tension
  const tensionAt = (tick) => tension[Math.min(tension.length - 1, Math.floor(tick / TICKS_PER_BAR))]
  const prev = ctx.prev

  // Harmony: resolve and voice every chord.
  const spans = chordSpans(sk)
  let voicing = prev.voicing
  for (const s of spans) {
    voicing = voiceChord(s.pcs, voicing, { lo: 50, hi: 77, maxVoices: arr.pad >= 2 ? 5 : 4, omitPc: sk.rootless && arr.bass >= 1 && s.pcs.length >= 4 ? s.pcs[0] : -1 })
    s.voicing = voicing
  }

  const tracks = []

  // Lead.
  const lead = []
  for (const n of sk.lead) {
    const pitch = degreeToMidi(sk.tonicMidi, sk.mode, n[2], n[4] || 0)
    const start = n[0] === 0 ? 0 : n[0] + lag(rng, 8)
    const vel = n[3] * (0.86 + 0.28 * tensionAt(n[0])) + jitter(rng, 4)
    lead.push([start, Math.max(60, n[1] + jitter(rng, 10)), pitch, clampVel(vel)])
  }
  if (lead.length) tracks.push({ role: 'lead', patch: family.patches.lead, notes: lead })

  // Pad.
  if (arr.pad >= 1) {
    const notes = []
    for (const s of spans) {
      const vel = 34 + 16 * tensionAt(s.start) + (arr.pad >= 2 ? 6 : 0)
      // Exact chord length: the pad patch's release supplies the legato overlap.
      for (const p of s.voicing) notes.push([s.start, s.stop - s.start, p, clampVel(vel + jitter(rng, 3))])
    }
    tracks.push({ role: 'pad', patch: family.patches.pad, notes })
  }

  // Bass.
  let bassPitch = prev.bassPitch == null ? 40 : prev.bassPitch
  if (arr.bass >= 1) {
    const notes = []
    spans.forEach((s, i) => {
      const root = fitRange(nearestPcPitch(bassPitch, [s.bassPc]), BASS_LO, BASS_HI)
      bassPitch = root
      const dur = s.stop - s.start
      const vel = 60 + 10 * tensionAt(s.start)
      if (arr.bass === 1 || dur < PPQ * 2) {
        notes.push([s.start, Math.max(240, dur - 30), root, clampVel(vel)])
        return
      }
      if (arr.bass === 2) {
        const fifth = fitRange(nearestPcPitch(root + 7, [s.pcs.length > 2 ? s.pcs[2] : s.pcs[0]]), BASS_LO, BASS_HI + 5)
        for (let t = s.start; t < s.stop; t += PPQ * 2) {
          const onDown = (t - s.start) % TICKS_PER_BAR === 0
          notes.push([t, Math.min(840, s.stop - t - 30), onDown ? root : fifth, clampVel(onDown ? vel + 4 : vel - 6)])
        }
        return
      }
      // Walk: root, chord tones, then an approach note into the next root.
      const next = spans[i + 1]
      const nextRoot = next ? fitRange(nearestPcPitch(root, [next.bassPc]), BASS_LO, BASS_HI) : root
      const tones = s.pcs.map((pc) => fitRange(nearestPcPitch(root + 4, [pc]), root, root + 12)).sort((a, b) => a - b)
      const beats = Math.floor(dur / PPQ)
      for (let b = 0; b < beats; b++) {
        const t = s.start + b * PPQ
        let p
        if (b === 0) p = root
        else if (b === beats - 1 && next) p = nextRoot + (nextRoot >= root ? -1 : 1)
        else p = tones[(b - 1) % tones.length] || root
        notes.push([t, 420, fitRange(p, BASS_LO, BASS_HI + 5), clampVel(b === 0 ? vel + 4 : vel - 8 + jitter(rng, 3))])
      }
    })
    tracks.push({ role: 'bass', patch: family.patches.bass, notes })
  }

  // Arpeggio (harp): 3+3+2 pulse at level 1, running eighths at level 2.
  const leadAt = (tick) => {
    let p = -1
    for (const n of lead) if (n[0] <= tick && n[0] + n[1] > tick) p = n[2]
    return p
  }
  if (arr.arp >= 1) {
    const notes = []
    const grid = arr.arp >= 2 ? [0, 240, 480, 720, 960, 1200, 1440, 1680] : [0, 720, 1440]
    let idx = 0
    let dir = 1
    for (let bar = 0; bar < sk.bars; bar++) {
      for (const g of grid) {
        const t = bar * TICKS_PER_BAR + g
        if (t >= end) break
        const s = spans.find((x) => x.start <= t && x.stop > t)
        const pool = []
        for (const pc of s.pcs) for (let p = ARR_ARP_LO + mod(pc - ARR_ARP_LO, 12); p <= ARR_ARP_HI; p += 12) pool.push(p)
        pool.sort((a, b) => a - b)
        idx = Math.max(0, Math.min(pool.length - 1, idx))
        let p = pool[idx]
        if (p === leadAt(t)) p = pool[Math.max(0, idx - 1)]
        const accent = g === 0 || g === 720 || g === 1440
        notes.push([t === 0 ? 0 : t + lag(rng, 6), 360, p, clampVel((accent ? 56 : 44) + 10 * tensionAt(t) + jitter(rng, 3))])
        if (idx + dir >= pool.length || idx + dir < 0) dir = -dir
        idx += dir
      }
    }
    tracks.push({ role: 'arp', patch: family.patches.arp, notes })
  }

  // Counter-line: fills the lead's gaps with consonant, smoothly moving notes,
  // or quotes a remembered motif.
  if (arr.counter >= 1 || ctx.quote) {
    const notes = []
    let cp = prev.counterPitch == null ? 67 : prev.counterPitch
    const quoteFrom = ctx.quote ? 2 * TICKS_PER_BAR : end
    for (let w = 0; w < quoteFrom; w += TICKS_PER_BAR / 2) {
      if (arr.counter < 1) break
      const onset = lead.some((n) => Math.abs(n[0] - w) < 120)
      const busy = lead.some((n) => n[0] > w + 120 && n[0] < w + 840)
      if (onset && busy) continue
      const t = onset ? w + 240 : w
      const pcs = pcsAt(sk, t)
      const lp = leadAt(t)
      let target = lp > 0 ? lp - 4 : cp
      target = Math.max(55, Math.min(76, target))
      let p = nearestPcPitch(Math.round((target + cp) / 2), pcs)
      if (lp > 0 && Math.abs(p - lp) < 3) p = nearestPcPitch(p - 3, pcs)
      p = fitRange(p, 55, 79)
      cp = p
      notes.push([t, onset ? 600 : 720, p, clampVel(48 + 8 * tensionAt(t) + jitter(rng, 3))])
    }
    if (ctx.quote) {
      ctx.quote.slice(0, 6).forEach((deg, i) => {
        const t = quoteFrom + i * PPQ
        if (t >= end) return
        let p = degreeToMidi(sk.tonicMidi, sk.mode, deg)
        p = fitRange(p, 60, 79)
        if ((t % (TICKS_PER_BAR / 2)) === 0) p = nearestPcPitch(p, pcsAt(sk, t))
        cp = p
        notes.push([t, i === Math.min(5, ctx.quote.length - 1) ? 900 : 440, p, clampVel(54 + jitter(rng, 3))])
      })
    }
    if (notes.length) tracks.push({ role: 'counter', patch: family.patches.counter, notes })
    prev.counterPitch = cp
  }

  prev.voicing = voicing
  prev.bassPitch = bassPitch
  prev.lastLeadPitch = lead.length ? lead[lead.length - 1][2] : prev.lastLeadPitch

  const plan = {
    version: 1,
    stateRevision: ctx.revision,
    startBar: ctx.startBar,
    bars: sk.bars,
    ppq: PPQ,
    meter: [4, 4],
    bpm: sk.bpm,
    tonicMidi: sk.tonicMidi,
    mode: sk.mode,
    motifId: ctx.motifId,
    formRole: ctx.formRole,
    tension: tension.map((t) => Math.round(t * 100) / 100),
    chords: spans.map((s) => {
      const bar = Math.floor(s.start / TICKS_PER_BAR)
      // Chord pitches carry every chord tone (the pad may omit some), one octave from C4.
      const c = { bar, symbol: s.symbol.slice(0, 16), pitches: s.pcs.map((pc) => pcAtOrAbove(pc, 60)).sort((a, b) => a - b) }
      const beat = (s.start % TICKS_PER_BAR) / PPQ
      if (beat) c.beat = beat
      return c
    }),
    tracks,
  }
  if (ctx.transition) plan.transition = ctx.transition
  if (ctx.meta) plan.meta = ctx.meta
  return plan
}
