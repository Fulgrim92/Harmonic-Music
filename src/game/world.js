import { createRng, rngNext } from '../music/rng.js'
import { PATCHES, ROLES, EVENT_STRIDE } from '../shared/ids.js'
import { TICKS_PER_BAR } from '../music/transport.js'

// The playable world (design card docs/design-cards/conducting-the-world.md).
// Pure and deterministic: driven only by audio frames, the compiled score and
// the player's pointer. No DOM, no wall clock, no allocation per update: state
// lives in typed arrays and results go into a preallocated action ring.
//
// Coordinates: the player plane is x, y in [-1, 1]; depth d in [0, 1] where 0 is
// the player and 1 the horizon. project()/unproject() are shared with the renderer.

export const KIND_FOUNDATION = 0
export const KIND_TEXTURE = 1
export const KIND_ORNAMENT = 2
export const KIND_GATE = 3
export const KIND_MOTE = 4
export const KIND_CONDUCTOR = 5
export const KIND_INTENT = ['foundation', 'texture', 'ornament']

export const ACTION_INTENT = 1 // [type, kind]
export const ACTION_CANCEL = 2 // [type, kind]
export const ACTION_TRAVEL = 3 // [type]
export const ACTION_CANCEL_TRAVEL = 4 // [type]
export const ACTION_HARMONY = 5 // [type, frame, melodyPitch]
export const ACTION_PREVIEW = 6 // [type, frame, kind, velocity]
export const ACTION_CHOSEN = 7 // [type, kind] (the being reached the player)
export const ACTION_STRIDE = 4
const ACTION_CAP = 64

const MAX_E = 96
const GROUP_LEAD_BARS = 2
const LOCK_SECONDS = 0.5 // choices lock this long before the phrase boundary
const MOTE_SECONDS = 3.0 // a mote is visible this long before its note
const MOTE_MIN_GAP = 0.2
const PICK_RADIUS = 0.36
const MOTE_RADIUS = 0.24
const ACTIVE_SECONDS = 2.5 // input counts as deliberate this long after the last touch
const BURST_SECONDS = 0.7
const LANES = [-0.64, 0, 0.64]
const KIND_HEIGHT = [-0.55, 0.05, 0.6]
const GATE_POS = [0, -0.92]

export const HORIZON_CLIP_Y = -0.16

export function perspective(d) {
  return 1 / (0.9 + 6 * d)
}

// Player-plane position and depth to clip space; also returns the size scale.
export function project(x, y, d, out) {
  const p = perspective(d)
  out[0] = x * p * 0.85
  out[1] = HORIZON_CLIP_Y + (y * 0.75 - 0.05) * p
  out[2] = p
  return out
}

// Clip-space point at the player's depth back to the player plane.
export function unproject(cx, cy, out) {
  const p = perspective(0)
  out[0] = Math.max(-1, Math.min(1, cx / (p * 0.85)))
  out[1] = Math.max(-1, Math.min(1, ((cy - HORIZON_CLIP_Y) / p + 0.05) / 0.75))
  return out
}

export function createWorld({ seed = 1, sampleRate = 48000 } = {}) {
  return {
    sr: sampleRate,
    rng: createRng(seed ^ 0x51ed),
    kind: new Uint8Array(MAX_E), state: new Uint8Array(MAX_E), decided: new Uint8Array(MAX_E),
    x: new Float32Array(MAX_E), y: new Float32Array(MAX_E), pitch: new Float32Array(MAX_E),
    spawn: new Float64Array(MAX_E), arrive: new Float64Array(MAX_E), span: new Float64Array(MAX_E),
    inGroup: new Uint8Array(MAX_E),
    // The current choice group.
    gBoundary: -1, gArrive: 0, gTarget: -1, gResolved: true, gPreviewFrame: -1, groups: 0,
    lastPhraseStart: -1, lastMoteFrame: -Infinity, moteCount: 0,
    // Conductor (smoothed) and input bookkeeping.
    cx: 0, cy: -0.35, touchedAt: -Infinity, held: false, lastFrame: -1,
    dynamics: 0.5,
    actions: new Float64Array(ACTION_CAP * ACTION_STRIDE), actionCount: 0,
    stats: { chosen: 0, harmonies: 0, motes: 0, groups: 0 },
  }
}

function emit(w, type, a = 0, b = 0, c = 0) {
  if (w.actionCount >= ACTION_CAP) return
  const o = w.actionCount++ * ACTION_STRIDE
  w.actions[o] = type
  w.actions[o + 1] = a
  w.actions[o + 2] = b
  w.actions[o + 3] = c
}

function freeSlot(w) {
  for (let i = 0; i < MAX_E; i++) if (w.state[i] === 0) return i
  return -1
}

function spawnEntity(w, kind, x, y, spawn, arrive, pitch) {
  const i = freeSlot(w)
  if (i < 0) return -1
  w.kind[i] = kind
  w.state[i] = 1
  w.decided[i] = 0
  w.x[i] = x
  w.y[i] = y
  w.pitch[i] = pitch
  w.spawn[i] = spawn
  w.arrive[i] = arrive
  w.span[i] = Math.max(1, arrive - spawn)
  w.inGroup[i] = 0
  return i
}

// One simulation step. `now` is the audible frame (what the player hears and
// sees); `ahead` is the audio clock frame (scheduling must be later than this).
// phrase: { compiled, start, fpt } for the phrase currently sounding or about to.
// input: { x, y, active, held } in player-plane coordinates.
export function updateWorld(w, now, ahead, phrase, offerGate, input) {
  w.actionCount = 0
  const sr = w.sr
  const dt = w.lastFrame < 0 ? 0 : Math.max(0, Math.min(0.1, (now - w.lastFrame) / sr))
  w.lastFrame = now

  // Conductor follows the finger; drifts home when left alone.
  if (input.active) {
    w.touchedAt = now
    const k = 1 - Math.exp(-dt * 14)
    w.cx += (input.x - w.cx) * k
    w.cy += (input.y - w.cy) * k
  } else if (now - w.touchedAt > ACTIVE_SECONDS * sr) {
    const k = 1 - Math.exp(-dt * 0.8)
    w.cx += (0 - w.cx) * k
    w.cy += (-0.35 - w.cy) * k
  }
  w.held = !!input.held
  const deliberate = now - w.touchedAt < ACTIVE_SECONDS * sr
  // Player dynamics: reaching higher opens the orchestra up; holding swells it.
  const targetDyn = Math.max(0, Math.min(1, 0.5 + 0.3 * w.cy + (w.held ? 0.18 : 0)))
  w.dynamics += (targetDyn - w.dynamics) * (1 - Math.exp(-dt * 3))

  if (phrase && phrase.compiled) {
    const c = phrase.compiled
    const S = phrase.start
    const fpt = phrase.fpt
    const boundary = S + c.lengthTicks * fpt
    const barFrames = TICKS_PER_BAR * fpt

    // The melody of each new phrase becomes a ribbon of motes.
    if (S !== w.lastPhraseStart) {
      w.lastPhraseStart = S
      const leadTrack = c.plan.tracks.find((t) => t.role === 'lead')
      const leadPatch = leadTrack ? PATCHES.indexOf(leadTrack.patch) : -1
      const leadRole = ROLES.indexOf('lead')
      for (let e = 0; e < c.eventCount; e++) {
        const o = e * EVENT_STRIDE
        if (c.events[o + 5] !== leadRole || c.events[o + 4] !== leadPatch) continue
        const F = S + c.events[o] * fpt
        if (F - w.lastMoteFrame < MOTE_MIN_GAP * sr) continue
        w.lastMoteFrame = F
        const p = c.events[o + 2]
        const x = 0.38 * Math.sin(w.moteCount * 0.55 + c.startBar * 0.3)
        const y = Math.max(-0.8, Math.min(0.85, (p - 73) / 18))
        spawnEntity(w, KIND_MOTE, x, y, F - MOTE_SECONDS * sr, F, p)
        w.moteCount++
        w.stats.motes++
      }
    }

    // A choice group rises two bars before the boundary.
    if (w.gBoundary !== boundary && now >= boundary - GROUP_LEAD_BARS * barFrames && boundary - now > (LOCK_SECONDS + 0.4) * sr) {
      w.gBoundary = boundary
      w.gArrive = boundary - LOCK_SECONDS * sr
      w.gTarget = -1
      w.gResolved = false
      w.gPreviewFrame = -1
      w.groups++
      w.stats.groups++
      for (let i = 0; i < MAX_E; i++) w.inGroup[i] = 0
      // Shuffle lanes so position is never the cue; height and shape are.
      const order = [0, 1, 2]
      for (let i = 2; i > 0; i--) {
        const j = Math.floor(rngNext(w.rng) * (i + 1)) % (i + 1)
        const t = order[i]
        order[i] = order[j]
        order[j] = t
      }
      for (let k = 0; k < 3; k++) {
        const i = spawnEntity(w, k, LANES[order[k]], KIND_HEIGHT[k], now, w.gArrive, 0)
        if (i >= 0) w.inGroup[i] = 1
      }
      if (offerGate) {
        const i = spawnEntity(w, KIND_GATE, GATE_POS[0], GATE_POS[1], now, w.gArrive, 0)
        if (i >= 0) w.inGroup[i] = 1
      }
    }

    // Previews: each being sounds on every bar line while it approaches.
    if (!w.gResolved) {
      const nextBar = S + Math.ceil((ahead - S) / barFrames) * barFrames
      if (nextBar > ahead && nextBar - ahead < 0.15 * sr && nextBar < w.gArrive && nextBar !== w.gPreviewFrame) {
        w.gPreviewFrame = nextBar
        for (let i = 0; i < MAX_E; i++) {
          if (!w.inGroup[i] || w.state[i] !== 1) continue
          const d = (w.arrive[i] - nextBar) / w.span[i]
          emit(w, ACTION_PREVIEW, nextBar, w.kind[i], Math.round(28 + 52 * (1 - Math.max(0, Math.min(1, d)))))
        }
      }
    }
  }

  // Selection: the being nearest the conductor, while the player is steering.
  if (!w.gResolved) {
    if (deliberate) {
      let best = -1
      let bestD = PICK_RADIUS
      for (let i = 0; i < MAX_E; i++) {
        if (!w.inGroup[i] || w.state[i] !== 1) continue
        const dx = w.cx - w.x[i]
        const dy = w.cy - w.y[i]
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < bestD) { bestD = dist; best = i }
      }
      if (best !== w.gTarget) {
        const prev = w.gTarget
        if (prev >= 0) emit(w, w.kind[prev] === KIND_GATE ? ACTION_CANCEL_TRAVEL : ACTION_CANCEL, w.kind[prev])
        if (best >= 0) emit(w, w.kind[best] === KIND_GATE ? ACTION_TRAVEL : ACTION_INTENT, w.kind[best])
        w.gTarget = best
      }
    }
    if (now >= w.gArrive) {
      w.gResolved = true
      for (let i = 0; i < MAX_E; i++) {
        if (!w.inGroup[i] || w.state[i] !== 1) continue
        if (i === w.gTarget) {
          w.state[i] = 2
          emit(w, ACTION_CHOSEN, w.kind[i])
          w.stats.chosen++
        }
      }
    }
  }

  // Motes: decide just ahead of the audio clock so the harmony lands on the beat.
  for (let i = 0; i < MAX_E; i++) {
    if (w.state[i] === 0) continue
    if (w.kind[i] === KIND_MOTE && w.state[i] === 1 && !w.decided[i]) {
      const lead = w.arrive[i] - ahead
      if (lead > 0 && lead <= 0.15 * sr) {
        w.decided[i] = 1
        const dx = w.cx - w.x[i]
        const dy = w.cy - w.y[i]
        if (deliberate && dx * dx + dy * dy < MOTE_RADIUS * MOTE_RADIUS) {
          w.state[i] = 2
          emit(w, ACTION_HARMONY, w.arrive[i], w.pitch[i])
          w.stats.harmonies++
        }
      } else if (lead <= 0) w.decided[i] = 1
    }
    if (now > w.arrive[i] + BURST_SECONDS * sr) w.state[i] = 0
  }
}

// Fills `out` with sprite instances (12 floats each, see the WGSL layout in
// main.js) and returns the count. Colours come from `palette` (Float32Array 18:
// rgb per kind 0..5).
function putInstance(out, n, max, x, y, d, size, kind, r, g, b, a, highlight, time) {
  if (n >= max) return n
  const o = n * 12
  out[o] = x
  out[o + 1] = y
  out[o + 2] = d
  out[o + 3] = size
  out[o + 4] = r
  out[o + 5] = g
  out[o + 6] = b
  out[o + 7] = a
  out[o + 8] = kind
  out[o + 9] = highlight
  out[o + 10] = time
  out[o + 11] = 0
  return n + 1
}

export function writeInstances(w, now, out, maxInstances, palette, time) {
  const sr = w.sr
  let n = 0
  // Far to near, so nearer sprites draw last.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < MAX_E; i++) {
      const st = w.state[i]
      if (st === 0) continue
      let d = (w.arrive[i] - now) / w.span[i]
      if ((pass === 0) !== d > 0.4) continue
      const k = w.kind[i]
      let size = k === KIND_MOTE ? 0.045 : k === KIND_GATE ? 0.3 : 0.2
      let alpha = Math.min(1, (now - w.spawn[i]) / (0.3 * sr)) * Math.min(1, (1 - d) / 0.15)
      if (d < 0) {
        const t = -d * w.span[i] / (BURST_SECONDS * sr)
        if (st === 2) { size *= 1 + 3 * t; alpha *= Math.max(0, 1 - t) * 1.6 } else alpha *= Math.max(0, 1 - 4 * t)
        d = 0
      }
      if (alpha <= 0.002) continue
      const hl = i === w.gTarget && !w.gResolved ? 1 : 0
      n = putInstance(out, n, maxInstances, w.x[i], w.y[i], d, size, k, palette[k * 3], palette[k * 3 + 1], palette[k * 3 + 2], alpha, hl, time)
    }
  }
  const glow = 0.85 + 0.15 * Math.sin(time * 5)
  return putInstance(out, n, maxInstances, w.cx, w.cy, 0, 0.11 + 0.04 * w.dynamics, KIND_CONDUCTOR, palette[15], palette[16], palette[17], glow, w.held ? 1 : 0, time)
}

