import { createRng, rngNext } from '../music/rng.js'
import { PATCHES, ROLES, EVENT_STRIDE } from '../shared/ids.js'
import { TICKS_PER_BAR } from '../music/transport.js'
import { easeFlow, moodAfterCatch, moodAfterMiss, moodIdle, PERFECT_ACC, stepChallenge, moteGap, moteSpread, COUNTER_CHALLENGE } from './flow.js'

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
// Effect sprites (drawn by the same sprite shader).
export const KIND_SPARK = 6
export const KIND_RIPPLE = 7
export const KIND_TRAIL = 8
export const KIND_SECTION = 10 // a waiting orchestra section (cue it)
export const KIND_INTENT = ['foundation', 'texture', 'ornament']

export const ACTION_INTENT = 1 // [type, kind]
export const ACTION_CANCEL = 2 // [type, kind]
export const ACTION_TRAVEL = 3 // [type]
export const ACTION_CANCEL_TRAVEL = 4 // [type]
export const ACTION_HARMONY = 5 // [type, frame, melodyPitch, accuracy + 2 if met from below]
export const ACTION_PREVIEW = 6 // [type, frame, kind, velocity]
export const ACTION_CHOSEN = 7 // [type, kind] (the being reached the player)
// Conducting play (docs/design-cards/conducting-play.md)
export const ACTION_SECTION = 8 // [type, frame, role, presence]: set a section's presence
export const ACTION_CUE = 9 // [type, frame, role, accuracy or -1 for the soft self-entry]
export const ACTION_RESPONSE = 10 // [type, frame, height, frames]: a note the player plays
export const ACTION_ECHO = 11 // [type, frame, height]: the orchestra answers
export const ACTION_MILESTONE = 12 // [type, frame, streak, flourish (0..2, or 3 for a new best)]
export const ACTION_STRIDE = 4
export const RECIPE_COUNTERPOINT = 0
export const RECIPE_MIRROR = 1
export const RECIPE_OPENING = 2
const RECIPE_KEYS = ['counterpoint', 'mirror', 'opening']
const BRAID_BEADS = 12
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
const TRAIL_N = 10
const TRAIL_STEP = 0.035 // seconds between trail samples
const SPARK_N = 48
const SPARKS_PER_CHOICE = 12
const SPARK_SECONDS = 0.9
const RIPPLE_N = 8
const RIPPLE_SECONDS = 0.6
// Flow (docs/design-cards/flow-and-tunnel.md): approach rings close on each
// melody light in its last APPROACH_SECONDS; notes closer than LINK_SECONDS
// are joined by a ribbon; a centred catch bursts into PERFECT_SPARKS sparks.
const APPROACH_SECONDS = 0.9
const LINK_SECONDS = 0.45
const PERFECT_SPARKS = 6
// Sections waiting for a cue, by role, at the corners of the player plane.
export const CUE_ROLES = ['counter', 'arp', 'pad', 'perc']
// Kept further than PICK_RADIUS from every being lane, so a cue never chooses a being.
export const SECTION_POS = [[-0.95, 0.9], [0.95, 0.9], [-0.95, -0.8], [0.95, -0.8]]
const CUE_RADIUS = 0.32
const DECIDE_SECONDS = 0.12
const RESP_EVERY = 3 // phrases between responses, at least
const RESP_CAP = 16
const RESP_MOVE = 0.05 // a new response note needs this much movement
const MILESTONES = [8, 16, 32, 64]
const NEAR_MISS = 1.6 // radii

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
    // Discovery recipe of the sounding phrase (docs/design-cards/discovery-recipes.md):
    // RECIPE_* or -1, its frames, and the opening's 0..1 (read by the sky).
    recipe: -1, recipeStart: 0, recipeEnd: 0, recipeBar: 0, open: 0,
    // Conductor (smoothed) and input bookkeeping.
    cx: 0, cy: -0.35, touchedAt: -Infinity, held: false, lastFrame: -1,
    dynamics: 0.5,
    actions: new Float64Array(ACTION_CAP * ACTION_STRIDE), actionCount: 0,
    stats: { chosen: 0, harmonies: 0, motes: 0, groups: 0 },
    // Tutorial emphasis: bit k rings every sprite of kind k (5 = the conductor).
    emphasis: 0,
    // Effects: the conductor's trail, sparks of a chosen being, ripples of touched notes.
    trailX: new Float32Array(TRAIL_N), trailY: new Float32Array(TRAIL_N), trailT: new Float64Array(TRAIL_N).fill(-Infinity), trailHead: 0,
    spX: new Float32Array(SPARK_N), spY: new Float32Array(SPARK_N), spVX: new Float32Array(SPARK_N), spVY: new Float32Array(SPARK_N),
    spBorn: new Float64Array(SPARK_N).fill(-Infinity), spKind: new Uint8Array(SPARK_N), spHead: 0,
    rpX: new Float32Array(RIPPLE_N), rpY: new Float32Array(RIPPLE_N), rpStart: new Float64Array(RIPPLE_N).fill(-Infinity), rpHead: 0,
    // Flow: ribbon links between melody notes, the streak, its eased pace, and
    // the mood (rate of success, -1 .. 1) that the composer reads.
    link: new Int16Array(MAX_E).fill(-1), lastMote: -1, lastMoteArrive: -Infinity,
    combo: 0, bestCombo: 0, flow: 0, mood: 0, lastAcc: 0,
    flowStats: { perfect: 0, caught: 0, missed: 0, above: 0, below: 0 },
    // Conducting play: challenge, the waiting section and its two cue bar
    // lines, the response bar and its notes, the echo, and engagement state.
    challenge: 0.35, phrases: 0, alt: new Uint8Array(MAX_E), lastCounterFrame: -Infinity,
    secIdx: -1, secStart: 0, secW0: 0, secW1: 0, secDone: 0, secCued: 0, secLast: -1,
    respStart: -1, respEnd: -1, respGrid: 0, respNext: 0, respCount: 0, respLastY: 9, lastRespPhrase: -99,
    respOff: new Float64Array(RESP_CAP), respY: new Float32Array(RESP_CAP),
    echoBase: -1, echoCount: 0, echoNext: 0,
    record: false, milestoneAt: -Infinity, rpGrey: new Uint8Array(RIPPLE_N),
    playStats: { cued: 0, selfEntries: 0, responses: 0, responseNotes: 0, milestones: 0, nearMisses: 0 },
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
  if (now - w.trailT[(w.trailHead + TRAIL_N - 1) % TRAIL_N] >= TRAIL_STEP * sr) {
    w.trailX[w.trailHead] = w.cx
    w.trailY[w.trailHead] = w.cy
    w.trailT[w.trailHead] = now
    w.trailHead = (w.trailHead + 1) % TRAIL_N
  }
  const deliberate = now - w.touchedAt < ACTIVE_SECONDS * sr
  // Opening: over the reprise's last bar the tunnel opens onto the place and closes.
  if (w.recipe === RECIPE_OPENING && w.recipeBar > 0) {
    const x = (now - (w.recipeEnd - w.recipeBar)) / w.recipeBar
    w.open = x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0
  } else w.open = 0
  w.flow = easeFlow(w.flow, w.combo, dt)
  if (!deliberate) w.mood = moodIdle(w.mood, dt)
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
      w.phrases++
      w.recipe = c.info ? RECIPE_KEYS.indexOf(c.info.recipe) : -1
      w.recipeStart = S
      w.recipeEnd = boundary
      w.recipeBar = barFrames
      // A challenge that fits: once per phrase, density follows the mood.
      w.challenge = stepChallenge(w.challenge, w.mood)
      const gap = Math.max(MOTE_MIN_GAP, moteGap(w.challenge))
      const spread = moteSpread(w.challenge)
      const bars = Math.floor(c.lengthTicks / TICKS_PER_BAR + 1e-6)
      const leadTrack = c.plan.tracks.find((t) => t.role === 'lead')
      const leadPatch = leadTrack ? PATCHES.indexOf(leadTrack.patch) : -1
      const leadRole = ROLES.indexOf('lead')
      // The second stream: the counter-melody, or the arpeggios where there is none.
      let counterRole = ROLES.indexOf('counter')
      let hasCounter = false
      for (let e = 0; e < c.eventCount && !hasCounter; e++) if (c.events[e * EVENT_STRIDE + 5] === counterRole && c.events[e * EVENT_STRIDE + 4] < PATCHES.length) hasCounter = true
      if (!hasCounter) counterRole = ROLES.indexOf('arp')
      const altGap = Math.max(0.45, gap * 2.5)
      const respFrom = startResponse(w, S, boundary, barFrames, bars, deliberate)
      for (let e = 0; e < c.eventCount; e++) {
        const o = e * EVENT_STRIDE
        const role = c.events[o + 5]
        const F = S + c.events[o] * fpt
        if (role === counterRole && c.events[o + 4] < PATCHES.length && w.challenge >= COUNTER_CHALLENGE) {
          // At high flow the counter-melody joins as a second stream of lights.
          if (F - w.lastCounterFrame < altGap * sr || Math.abs(F - w.lastMoteFrame) < 0.2 * sr || F >= respFrom) continue
          w.lastCounterFrame = F
          const p = c.events[o + 2]
          const ci = spawnEntity(w, KIND_MOTE, (w.recipe === RECIPE_MIRROR ? spread : -spread) * Math.sin(w.moteCount * 0.55 + c.startBar * 0.3 + 1.3), Math.max(-0.8, Math.min(0.85, (p - 66) / 18)), F - MOTE_SECONDS * sr, F, p)
          if (ci >= 0) { w.link[ci] = -1; w.alt[ci] = 1; w.stats.motes++; w.moteCount++ }
          continue
        }
        if (role !== leadRole || c.events[o + 4] !== leadPatch) continue
        if (F - w.lastMoteFrame < gap * sr || F >= respFrom) continue
        w.lastMoteFrame = F
        const p = c.events[o + 2]
        // Mirror: the melody comes from the mirrored side.
        const x = (w.recipe === RECIPE_MIRROR ? -spread : spread) * Math.sin(w.moteCount * 0.55 + c.startBar * 0.3)
        const y = Math.max(-0.8, Math.min(0.85, (p - 73) / 18))
        const mi = spawnEntity(w, KIND_MOTE, x, y, F - MOTE_SECONDS * sr, F, p)
        if (mi >= 0) {
          w.alt[mi] = 0
          w.link[mi] = -1
          const prev = w.lastMote
          if (prev >= 0 && w.state[prev] === 1 && w.kind[prev] === KIND_MOTE && F - w.lastMoteArrive < LINK_SECONDS * sr) w.link[prev] = mi
          w.lastMote = mi
          w.lastMoteArrive = F
        }
        w.moteCount++
        w.stats.motes++
      }
      startSection(w, c, S, barFrames, bars, fpt)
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
          for (let k = 0; k < SPARKS_PER_CHOICE; k++) {
            const j = w.spHead
            w.spHead = (w.spHead + 1) % SPARK_N
            const a = (k / SPARKS_PER_CHOICE + 0.3 * rngNext(w.rng)) * Math.PI * 2
            const v = 0.5 + 0.6 * rngNext(w.rng)
            w.spX[j] = w.x[i]
            w.spY[j] = w.y[i]
            w.spVX[j] = Math.cos(a) * v
            w.spVY[j] = Math.sin(a) * v
            w.spBorn[j] = now
            w.spKind[j] = w.kind[i]
          }
        }
      }
    }
  }

  decideConducting(w, now, ahead, deliberate)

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
          // How centred (accuracy) and from which side: two decisions the player hears.
          const acc = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / MOTE_RADIUS)
          const below = w.cy < w.y[i] - 0.02
          emit(w, ACTION_HARMONY, w.arrive[i], w.pitch[i], acc + (below ? 2 : 0))
          w.stats.harmonies++
          w.combo++
          if (w.combo > w.bestCombo) {
            // Passing the session's best streak (from 8 up): a chime and a golden trail.
            if (w.combo >= MILESTONES[0] && !w.record && w.bestCombo >= MILESTONES[0] - 1) {
              w.record = true
              emit(w, ACTION_MILESTONE, w.arrive[i], w.combo, 3)
            }
            w.bestCombo = w.combo
          }
          if (MILESTONES.includes(w.combo)) {
            w.milestoneAt = w.arrive[i]
            w.playStats.milestones++
            emit(w, ACTION_MILESTONE, w.arrive[i] + 0.05 * sr, w.combo, Math.floor(rngNext(w.rng) * 3))
          }
          w.mood = moodAfterCatch(w.mood, acc)
          w.lastAcc = acc
          w.flowStats.caught++
          if (below) w.flowStats.below++
          else w.flowStats.above++
          // The ring starts on the note itself, not when it is decided; a centred
          // catch rings twice and bursts into sparks.
          addRipple(w, w.x[i], w.y[i], w.arrive[i])
          if (acc >= PERFECT_ACC) {
            w.flowStats.perfect++
            addRipple(w, w.x[i], w.y[i], w.arrive[i] + 0.09 * sr)
            for (let k = 0; k < PERFECT_SPARKS; k++) {
              const j = w.spHead
              w.spHead = (w.spHead + 1) % SPARK_N
              const a = (k / PERFECT_SPARKS + 0.2 * rngNext(w.rng)) * Math.PI * 2
              const v = 0.35 + 0.3 * rngNext(w.rng)
              w.spX[j] = w.x[i]
              w.spY[j] = w.y[i]
              w.spVX[j] = Math.cos(a) * v
              w.spVY[j] = Math.sin(a) * v
              w.spBorn[j] = w.arrive[i]
              w.spKind[j] = KIND_MOTE
            }
          }
        } else {
          // Almost: a near miss leaves a faint grey ring where the light was.
          if (deliberate && dx * dx + dy * dy < (NEAR_MISS * MOTE_RADIUS) ** 2) {
            addRipple(w, w.x[i], w.y[i], w.arrive[i])
            w.rpGrey[(w.rpHead + RIPPLE_N - 1) % RIPPLE_N] = 1
            w.playStats.nearMisses++
          }
          missMote(w, deliberate)
        }
      } else if (lead <= 0) {
        w.decided[i] = 1
        missMote(w, deliberate)
      }
    }
    if (now > w.arrive[i] + BURST_SECONDS * sr) w.state[i] = 0
  }
}

function addRipple(w, x, y, start) {
  w.rpGrey[w.rpHead] = 0
  w.rpX[w.rpHead] = x
  w.rpY[w.rpHead] = y
  w.rpStart[w.rpHead] = start
  w.rpHead = (w.rpHead + 1) % RIPPLE_N
}

// Call and response: at most every third phrase, while the player is playing,
// the last bar of a phrase of 3+ bars is theirs. The lead is hushed for it and
// returns on the next downbeat. Returns the frame from which no melody lights
// spawn (the response bar), or Infinity.
function startResponse(w, S, boundary, barFrames, bars, deliberate) {
  if (bars < 3 || !deliberate || w.phrases - w.lastRespPhrase < RESP_EVERY || w.phrases < 3) return Infinity
  w.lastRespPhrase = w.phrases
  // The last full bar on the phrase's own bar grid (phrases may carry a short tail).
  w.respStart = S + (bars - 1) * barFrames
  w.respEnd = boundary
  w.respGrid = barFrames / 8
  w.respNext = 0
  w.respCount = 0
  w.respLastY = 9
  const lead = ROLES.indexOf('lead')
  emit(w, ACTION_SECTION, w.respStart - 0.15 * w.sr, lead, 0.1)
  emit(w, ACTION_SECTION, w.respEnd, lead, 1)
  return w.respStart - 0.25 * w.sr
}

// One section waits per phrase, in rotation, if it plays after bar 1. The
// previous one is restored on the downbeat.
function startSection(w, c, S, barFrames, bars, fpt) {
  const prevIdx = w.secIdx
  w.secIdx = -1
  pickSection(w, c, S, barFrames, bars)
  // Restore the previous one, unless it waits again (one event per role and frame).
  if (prevIdx >= 0 && prevIdx !== w.secIdx) emit(w, ACTION_SECTION, S, ROLES.indexOf(CUE_ROLES[prevIdx]), 1)
}

function pickSection(w, c, S, barFrames, bars) {
  if (bars < 3) return
  for (let k = 0; k < CUE_ROLES.length; k++) {
    const idx = (w.phrases + k) % CUE_ROLES.length
    const role = ROLES.indexOf(CUE_ROLES[idx])
    let plays = false
    for (let e = 0; e < c.eventCount && !plays; e++) {
      const o = e * EVENT_STRIDE
      if (c.events[o + 5] === role && c.events[o + 4] < PATCHES.length && c.events[o] >= TICKS_PER_BAR) plays = true
    }
    if (!plays) continue
    w.secIdx = idx
    w.secStart = S
    w.secW0 = S + barFrames
    w.secW1 = S + 2 * barFrames
    w.secDone = 0
    w.secCued = 0
    emit(w, ACTION_SECTION, S, role, 0.25)
    return
  }
}

function decideConducting(w, now, ahead, deliberate) {
  const sr = w.sr
  // Section cue: the player's light at the waiting section on bar 2 or 3.
  if (w.secIdx >= 0 && w.secDone < 2) {
    const W = w.secDone === 0 ? w.secW0 : w.secW1
    if (W - ahead <= DECIDE_SECONDS * sr) {
      const pos = SECTION_POS[w.secIdx]
      const dx = w.cx - pos[0]
      const dy = w.cy - pos[1]
      const dist = Math.sqrt(dx * dx + dy * dy)
      const role = ROLES.indexOf(CUE_ROLES[w.secIdx])
      if (deliberate && dist < CUE_RADIUS) {
        const acc = 1 - dist / CUE_RADIUS
        emit(w, ACTION_CUE, W, role, acc)
        w.secDone = 2
        w.secCued = 1
        w.playStats.cued++
        w.mood = moodAfterCatch(w.mood, 0.5 + 0.5 * acc)
        addRipple(w, pos[0], pos[1], W)
        for (let k = 0; k < SPARKS_PER_CHOICE; k++) {
          const j = w.spHead
          w.spHead = (w.spHead + 1) % SPARK_N
          const a = (k / SPARKS_PER_CHOICE) * Math.PI * 2
          w.spX[j] = pos[0]
          w.spY[j] = pos[1]
          w.spVX[j] = Math.cos(a) * 0.6
          w.spVY[j] = Math.sin(a) * 0.6
          w.spBorn[j] = W
          w.spKind[j] = KIND_ORNAMENT
        }
      } else if (w.secDone === 1) {
        // Not cued: the section comes in softly on its own. The music never waits.
        emit(w, ACTION_CUE, W, role, -1)
        w.secDone = 2
        w.playStats.selfEntries++
      } else w.secDone = 1
    }
  }
  // Response: each eighth note of the response bar, a note where the light is.
  if (w.respStart >= 0 && w.respNext < 8) {
    const G = w.respStart + w.respNext * w.respGrid
    if (G - ahead <= DECIDE_SECONDS * sr) {
      w.respNext++
      if (deliberate && Math.abs(w.cy - w.respLastY) > RESP_MOVE && w.respCount < RESP_CAP) {
        emit(w, ACTION_RESPONSE, G, w.cy, w.respGrid)
        w.respOff[w.respCount] = G - w.respStart
        w.respY[w.respCount] = w.cy
        w.respCount++
        w.respLastY = w.cy
        w.playStats.responseNotes++
        addRipple(w, w.cx, w.cy, G)
      }
      if (w.respNext === 8) {
        // The orchestra answers in the next phrase; a real answer counts as success.
        if (w.respCount >= 3) {
          w.playStats.responses++
          w.mood = moodAfterCatch(w.mood, 0.8)
        }
        w.echoBase = w.respCount > 0 ? w.respEnd : -1
        w.echoCount = w.respCount
        w.echoNext = 0
        w.respStart = -1
      }
    }
  }
  if (w.echoBase >= 0 && w.echoNext < w.echoCount) {
    const F = w.echoBase + w.respOff[w.echoNext]
    if (F - ahead <= DECIDE_SECONDS * sr) {
      emit(w, ACTION_ECHO, F, w.recipe === RECIPE_MIRROR ? -w.respY[w.echoNext] : w.respY[w.echoNext])
      w.echoNext++
      if (w.echoNext === w.echoCount) w.echoBase = -1
    }
  }
}

// A melody note passed without the player's light: the streak ends. It lowers
// the mood only while the player is playing (an idle listener is not failing).
function missMote(w, deliberate) {
  w.combo = 0
  w.record = false
  if (!deliberate) return
  w.mood = moodAfterMiss(w.mood)
  w.flowStats.missed++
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
      let y = w.y[i]
      let grey = 0
      if (d < 0) {
        const t = -d * w.span[i] / (BURST_SECONDS * sr)
        if (st === 2) { size *= 1 + 3 * t; alpha *= Math.max(0, 1 - t) * 1.6 } else if (k === KIND_MOTE) {
          // A missed note greys and sinks away: the miss is seen, not punished.
          y -= 0.35 * t * t
          grey = Math.min(1, 3 * t)
          alpha *= Math.max(0, 1 - 1.5 * t)
        } else alpha *= Math.max(0, 1 - 4 * t)
        d = 0
      }
      if (alpha <= 0.002) continue
      const hl = i === w.gTarget && !w.gResolved ? 1 : (w.emphasis >> k) & 1 ? 0.6 : 0
      // Counter-melody lights take the ornament colour.
      const pk = k === KIND_MOTE && w.alt[i] ? KIND_ORNAMENT : k
      const r = palette[pk * 3]
      const g = palette[pk * 3 + 1]
      const b = palette[pk * 3 + 2]
      const lum = 0.3 * r + 0.59 * g + 0.11 * b
      n = putInstance(out, n, maxInstances, w.x[i], y, d, size, k, r + (lum * 0.6 - r) * grey, g + (lum * 0.6 - g) * grey, b + (lum * 0.6 - b) * grey, alpha, hl, time)
      if (k !== KIND_MOTE || st !== 1) continue
      // Approach ring: closes onto the light exactly on its note.
      const lead = (w.arrive[i] - now) / sr
      if (lead > 0 && lead < APPROACH_SECONDS) {
        const f = lead / APPROACH_SECONDS
        n = putInstance(out, n, maxInstances, w.x[i], y, d, 0.05 + 0.22 * f, KIND_RIPPLE, r, g, b, 0.9 * (1 - f) * Math.min(1, alpha), 0, time)
      }
      // Ribbon to the next close note: two beads along the path between them.
      const j = w.link[i]
      if (j >= 0 && w.state[j] === 1 && w.kind[j] === KIND_MOTE && w.arrive[j] > w.arrive[i] && d < 0.6) {
        for (let s = 1; s <= 2; s++) {
          const fr = s / 3
          const db = (w.arrive[i] + (w.arrive[j] - w.arrive[i]) * fr - now) / w.span[i]
          if (db <= 0) continue
          n = putInstance(out, n, maxInstances, w.x[i] + (w.x[j] - w.x[i]) * fr, y + (w.y[j] - y) * fr, db, 0.02, KIND_TRAIL, r, g, b, 0.4 * alpha, 0, time)
        }
      }
    }
  }
  // Ripples of touched notes, on their own note frames.
  for (let j = 0; j < RIPPLE_N; j++) {
    const age = (now - w.rpStart[j]) / sr
    if (age < 0 || age > RIPPLE_SECONDS) continue
    const f = age / RIPPLE_SECONDS
    const gr = w.rpGrey[j] ? 0.45 : 1
    n = putInstance(out, n, maxInstances, w.rpX[j], w.rpY[j], 0, 0.06 + 0.22 * f, KIND_RIPPLE, palette[12] * gr + 0.2 * (1 - gr), palette[13] * gr + 0.2 * (1 - gr), palette[14] * gr + 0.2 * (1 - gr), (1 - f) * (w.rpGrey[j] ? 0.5 : 1), 0, time)
  }
  // Sparks of a chosen being, flying out and fading.
  for (let j = 0; j < SPARK_N; j++) {
    const age = (now - w.spBorn[j]) / sr
    if (age < 0 || age > SPARK_SECONDS) continue
    const f = age / SPARK_SECONDS
    const travel = age * (1 - 0.5 * f)
    const k = w.spKind[j]
    n = putInstance(out, n, maxInstances, w.spX[j] + w.spVX[j] * travel, w.spY[j] + w.spVY[j] * travel, 0, 0.035 * (1 - 0.5 * f), KIND_SPARK, palette[k * 3], palette[k * 3 + 1], palette[k * 3 + 2], 1 - f * f, 0, time)
  }
  // The conductor's trail, oldest first.
  for (let j = 0; j < TRAIL_N; j++) {
    const idx = (w.trailHead + j) % TRAIL_N
    const age = (now - w.trailT[idx]) / sr
    if (!(age >= 0) || age > TRAIL_N * TRAIL_STEP * 1.5) continue
    const f = Math.min(1, age / (TRAIL_N * TRAIL_STEP * 1.5))
    const moved = Math.abs(w.trailX[idx] - w.cx) + Math.abs(w.trailY[idx] - w.cy)
    if (moved < 0.01) continue
    // The streak shows in the trail: longer-lived and brighter as the flow grows,
    // and golden while the player is beating their best streak.
    const tr = w.record ? 1 : palette[15]
    const tg = w.record ? 0.78 : palette[16]
    const tb = w.record ? 0.3 : palette[17]
    n = putInstance(out, n, maxInstances, w.trailX[idx], w.trailY[idx], 0, 0.06 * (1 - 0.6 * f) * (1 + 0.7 * w.flow), KIND_TRAIL, tr, tg, tb, (0.5 + 0.4 * w.flow) * (1 - f), 0, time)
  }
  // Counterpoint: two strands of light weave down the tunnel, crossing as the voices cross.
  if (w.recipe === RECIPE_COUNTERPOINT && now >= w.recipeStart && now < w.recipeEnd) {
    const fade = Math.min(1, (now - w.recipeStart) / sr, (w.recipeEnd - now) / sr)
    const travel = (time * 0.35) % 1
    for (let k = 0; k < BRAID_BEADS; k++) {
      // Depth spread toward the player (the perspective crowds far depths at the horizon).
      const u = (k / BRAID_BEADS + 1 - travel) % 1
      const d = 0.02 + 0.6 * u * u
      const th = Math.PI * 2 * 1.3 * u + time * 0.9
      const a = 0.85 * fade * (1 - 0.6 * d)
      for (let st = 0; st < 2; st++) {
        const sg = st === 0 ? 1 : -1
        const pk = st === 0 ? KIND_MOTE : KIND_ORNAMENT
        n = putInstance(out, n, maxInstances, sg * 0.5 * Math.sin(th), 0.1 + sg * 0.18 * Math.cos(th), d, 0.075 * (1 - 0.4 * d), KIND_TRAIL, palette[pk * 3], palette[pk * 3 + 1], palette[pk * 3 + 2], a, 0, time)
      }
    }
  }
  // The waiting section breathes, faster and brighter as its cue nears.
  if (w.secIdx >= 0 && w.secDone < 2 && now >= w.secStart) {
    const W = w.secDone === 0 ? w.secW0 : w.secW1
    const near = Math.max(0, Math.min(1, 1 - (W - now) / (W - w.secStart + 1)))
    const pos = SECTION_POS[w.secIdx]
    const breath = 0.5 + 0.5 * Math.sin(time * (2 + 5 * near))
    // Rung by the cue lesson: larger and brighter, so the corner is found.
    const rung = (w.emphasis >> KIND_SECTION) & 1
    n = putInstance(out, n, maxInstances, pos[0], pos[1], 0, (0.1 + 0.05 * breath) * (1 + 0.4 * rung), KIND_SECTION, palette[6], palette[7], palette[8], Math.min(1, 0.35 + 0.55 * near * breath + 0.1 + 0.3 * rung), near, time)
  }
  // The response bar: a halo around the player's light while it is theirs.
  const respOn = w.respStart >= 0 && now >= w.respStart - 0.15 * sr
  if (respOn) n = putInstance(out, n, maxInstances, w.cx, w.cy, 0, 0.26 + 0.03 * Math.sin(time * 6), KIND_RIPPLE, palette[15], palette[16], palette[17], 0.7, 0, time)
  const glow = 0.85 + 0.15 * Math.sin(time * 5)
  return putInstance(out, n, maxInstances, w.cx, w.cy, 0, 0.11 + 0.04 * w.dynamics, KIND_CONDUCTOR, palette[15], palette[16], palette[17], glow, w.held || respOn ? 1 : (w.emphasis >> KIND_CONDUCTOR) & 1 ? 0.6 : 0, time)
}

