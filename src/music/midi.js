import { PATCHES, ROLES, CONTROL_EXPRESSION } from '../shared/ids.js'
import { TICKS_PER_BAR, PPQ } from './transport.js'

// MIDI output for the same accepted score the built-in synthesizer plays:
//   exportSmf(plans): a Standard MIDI File (type 1) with a tempo map including
//     ritardandi, one track per instrument with a General MIDI program, and
//     dynamics on CC1 (modulation, the dynamics controller most orchestral
//     libraries use) and CC11 (expression);
//   createLiveMidi(): channel assignment and message building for Web MIDI.
// Pure: no DOM, no Web MIDI globals.

export const GM_PROGRAM = {
  glass_piano: 0, harp: 46, warm_pad: 89, felt_bass: 32,
  violins: 40, violas: 41, cellos: 42, contrabasses: 43, strings_pizz: 45,
  flute: 73, oboe: 68, clarinet: 71, horn: 60, trumpet: 56, trombone: 57,
  choir_aah: 52, choir_ooh: 53, timpani: 47, celesta: 8, glockenspiel: 9,
  epiano: 4, vibes: 11, upright: 32, saw_lead: 81, synth_pad: 90, synth_pluck: 84, sub_bass: 38,
  cornet: 56, flugelhorn: 56, euphonium: 58, tuba: 58,
  gather_light: 119, gather_wood: 119, gather_arc: 119, // reverse cymbal
}
export const DRUM_NOTE = { cymbal: 49, bass_drum: 35, kick: 36, snare: 38, hat: 42, hat_open: 46, ride: 51, strike_light: 57, strike_wood: 57, strike_arc: 57 }
const DRUM_CHANNEL = 9
// When more than 15 melodic instruments appear, fold rarer ones into a relative.
const FOLD = { flugelhorn: 'cornet', choir_ooh: 'choir_aah', glockenspiel: 'celesta', warm_pad: 'violas', felt_bass: 'contrabasses', strings_pizz: 'contrabasses', trumpet: 'horn', oboe: 'flute' }
const ROLE_PRIORITY = ['lead', 'counter', 'bass', 'pad', 'arp', 'inner', 'accent', 'perc']

function assignChannels(patches) {
  const melodic = patches.filter((p) => !(p in DRUM_NOTE))
  const map = new Map()
  const folded = new Map()
  let list = melodic.slice()
  for (const [from, to] of Object.entries(FOLD)) {
    if (list.length <= 15) break
    if (list.includes(from)) {
      list = list.filter((p) => p !== from)
      if (!list.includes(to)) list.push(to)
      folded.set(from, to)
    }
  }
  list = list.slice(0, 15)
  let ch = 0
  for (const p of PATCHES) {
    if (!list.includes(p)) continue
    if (ch === DRUM_CHANNEL) ch++
    map.set(p, ch++)
  }
  for (const [from, to] of folded) map.set(from, map.get(to))
  for (const p of melodic) if (!map.has(p)) map.set(p, 15)
  for (const p of patches) if (p in DRUM_NOTE) map.set(p, DRUM_CHANNEL)
  return map
}

function vlq(n, out) {
  const bytes = [n & 0x7f]
  n >>>= 7
  while (n > 0) {
    bytes.unshift((n & 0x7f) | 0x80)
    n >>>= 7
  }
  out.push(...bytes)
}

function trackChunk(events) {
  // events: [tick, priority, bytes[]]; priority orders same-tick events (off < cc < on).
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const data = []
  let last = 0
  for (const [tick, , bytes] of events) {
    vlq(Math.max(0, Math.round(tick) - last), data)
    last = Math.max(last, Math.round(tick))
    data.push(...bytes)
  }
  data.push(0x00, 0xff, 0x2f, 0x00)
  const len = data.length
  return [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...data]
}

function metaText(type, text) {
  const bytes = Array.from(text, (c) => c.charCodeAt(0) & 0x7f)
  const out = [0xff, type]
  vlq(bytes.length, out)
  return out.concat(bytes)
}

function tempoBytes(bpm) {
  const us = Math.round(60000000 / bpm)
  return [0xff, 0x51, 0x03, (us >>> 16) & 255, (us >>> 8) & 255, us & 255]
}

// plans: accepted phrase plans in playback order (each has startBar).
export function exportSmf(plans, { title = 'QUALIA' } = {}) {
  const used = new Set()
  for (const p of plans) for (const t of p.tracks) used.add(t.patch)
  const channels = assignChannels([...used])
  const conductor = [[0, 0, metaText(0x03, title)], [0, 0, [0xff, 0x58, 0x04, 4, 2, 24, 8]]]
  const perChannel = new Map()
  const chEvents = (ch) => {
    if (!perChannel.has(ch)) perChannel.set(ch, [])
    return perChannel.get(ch)
  }

  for (const plan of plans) {
    const base = plan.startBar * TICKS_PER_BAR
    const end = plan.bars * TICKS_PER_BAR
    conductor.push([base, 0, tempoBytes(plan.bpm)])
    if (plan.ritardando) {
      for (let b = 0; b < 4; b++) {
        const x = (b + 0.5) / 4
        conductor.push([base + end - TICKS_PER_BAR + b * PPQ, 1, tempoBytes(plan.bpm * (1 - plan.ritardando * x))])
      }
    }
    // Which role owns each channel's dynamics in this phrase.
    const owner = new Map()
    for (const t of plan.tracks) {
      const ch = channels.get(t.patch)
      const cur = owner.get(ch)
      if (cur === undefined || ROLE_PRIORITY.indexOf(t.role) < ROLE_PRIORITY.indexOf(cur)) owner.set(ch, t.role)
    }
    const curves = new Map()
    for (const t of plan.tracks) if (t.dynamics && !curves.has(t.role)) curves.set(t.role, t.dynamics)
    for (const [ch, role] of owner) {
      const d = curves.get(role)
      if (!d || ch === DRUM_CHANNEL) continue
      const level = (tick) => {
        if (tick <= d[0][0]) return d[0][1]
        for (let i = 1; i < d.length; i++) {
          if (tick <= d[i][0]) return d[i - 1][1] + ((d[i][1] - d[i - 1][1]) * (tick - d[i - 1][0])) / Math.max(1, d[i][0] - d[i - 1][0])
        }
        return d[d.length - 1][1]
      }
      let prev = -1
      for (let tick = 0; tick < end; tick += 120) {
        const v = Math.max(0, Math.min(127, Math.round(level(tick) * 127)))
        if (v === prev) continue
        prev = v
        chEvents(ch).push([base + tick, 1, [0xb0 | ch, 1, v]], [base + tick, 1, [0xb0 | ch, 11, v]])
      }
    }
    for (const t of plan.tracks) {
      const ch = channels.get(t.patch)
      const ev = chEvents(ch)
      if (t.patch in DRUM_NOTE) {
        const note = DRUM_NOTE[t.patch]
        for (const n of t.notes) {
          if (t.articulation === 'tremolo') {
            // A roll: repeated strokes with a crescendo across the written duration.
            const strokes = Math.max(4, Math.round(n[1] / 60))
            for (let k = 0; k < strokes; k++) {
              const tick = base + n[0] + (k * n[1]) / strokes
              const vel = Math.max(1, Math.min(127, Math.round(25 + ((n[3] + 30 - 25) * k) / strokes)))
              ev.push([tick, 2, [0x90 | ch, note, vel]], [tick + 30, 0, [0x80 | ch, note, 0]])
            }
          } else ev.push([base + n[0], 2, [0x90 | ch, note, n[3]]], [base + n[0] + Math.min(n[1], 240), 0, [0x80 | ch, note, 0]])
        }
        continue
      }
      for (const n of t.notes) {
        ev.push([base + n[0], 2, [0x90 | ch, n[2], n[3]]], [base + n[0] + Math.max(1, n[1] - 1), 0, [0x80 | ch, n[2], 0]])
      }
    }
  }

  const chunks = [trackChunk(conductor)]
  const names = new Map()
  for (const [p, ch] of channels) names.set(ch, names.has(ch) ? names.get(ch) + '/' + p : p)
  for (const ch of [...perChannel.keys()].sort((a, b) => a - b)) {
    const head = [[0, 0, metaText(0x03, names.get(ch) || `channel ${ch + 1}`)]]
    if (ch !== DRUM_CHANNEL) {
      const patch = [...channels].find(([, c]) => c === ch)[0]
      head.push([0, 0, [0xc0 | ch, GM_PROGRAM[patch] || 0]])
      head.push([0, 0, [0xb0 | ch, 7, 100]])
    }
    chunks.push(trackChunk(head.concat(perChannel.get(ch))))
  }
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, (chunks.length >>> 8) & 255, chunks.length & 255, (PPQ >>> 8) & 255, PPQ & 255]
  const total = header.length + chunks.reduce((a, c) => a + c.length, 0)
  const out = new Uint8Array(total)
  out.set(header, 0)
  let o = header.length
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

// Live output: assigns channels as instruments first appear and converts the
// scheduler's frame-timed events into timestamped MIDI messages.
export function createLiveMidi() {
  return { channels: new Map(), next: 0, programSent: new Set(), roleOf: new Map(), level: new Map() }
}

// Calls send(bytes, timeMs) for every MIDI message implied by one compiled event.
// frameToMs converts an absolute audio frame to the Web MIDI timestamp clock.
export function liveMidiEvent(live, ev, o, sr, frameToMs, send) {
  const patchId = ev[o + 4]
  const t = frameToMs(ev[o])
  if (patchId === CONTROL_EXPRESSION) {
    const role = ROLES[ev[o + 5]]
    for (const [patch, ch] of live.channels) {
      if (live.roleOf.get(patch) !== role) continue
      const steps = Math.max(1, Math.min(16, Math.round(ev[o + 1] / (0.1 * sr))))
      const from = live.level.get(ch) ?? 0.6
      for (let k = 1; k <= steps; k++) {
        const v = Math.round(Math.max(0, Math.min(1, from + ((ev[o + 2] - from) * k) / steps)) * 127)
        const at = frameToMs(ev[o] + (ev[o + 1] * k) / steps)
        send([0xb0 | ch, 1, v], at)
        send([0xb0 | ch, 11, v], at)
      }
      live.level.set(ch, ev[o + 2])
    }
    return
  }
  if (patchId >= 250 || patchId >= PATCHES.length) return
  const patch = PATCHES[patchId]
  if (!live.roleOf.has(patch)) live.roleOf.set(patch, ROLES[ev[o + 5]])
  let ch
  if (patch in DRUM_NOTE) ch = DRUM_CHANNEL
  else {
    if (!live.channels.has(patch)) {
      if (live.next === DRUM_CHANNEL) live.next++
      live.channels.set(patch, live.next > 15 ? 15 : live.next++)
    }
    ch = live.channels.get(patch)
    if (!live.programSent.has(patch)) {
      live.programSent.add(patch)
      send([0xc0 | ch, GM_PROGRAM[patch] || 0], t)
    }
  }
  const note = patch in DRUM_NOTE ? DRUM_NOTE[patch] : ev[o + 2]
  const vel = Math.max(1, Math.min(127, Math.round(ev[o + 3])))
  send([0x90 | ch, note, vel], t)
  send([0x80 | ch, note, 0], frameToMs(ev[o] + Math.max(1, ev[o + 1] - 1)))
}

