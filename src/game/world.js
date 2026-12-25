import { createRng, rngNext } from '../music/rng.js'
import { PATCHES, ROLES, EVENT_STRIDE } from '../shared/ids.js'
import { TICKS_PER_BAR } from '../music/transport.js'
import { CARD_KINDS, CARD_VALUES } from '../music/gates.js'
import { ROOM, PEAK_SET } from '../music/build.js'
import { ECHO_TICKS, ECHO_REPEATS, ECHO_FEEDBACK } from '../music/idioms.js'
import { canSway, runStep, SWEEP_N, DIAL_MARKS } from '../music/plays.js'
import { easeFlow, moodAfterCatch, moodAfterMiss, moodIdle, stepChallenge, moteGap, moteSpread, COUNTER_CHALLENGE } from './flow.js'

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
export const KIND_STYLE = 11 // a style gate at the end of a turn
export const KIND_RING = 12 // a ring of a sweep
export const KIND_DIM = 13 // the being that takes a layer away
export const KIND_LIGHT = 14 // the light of a full ring: steer into it to set off the peak
export const KIND_BEAD = 15 // one light of the ring; its last sprite value is its angle, not the time
export const KIND_INTENT = ['foundation', 'texture', 'ornament']

export const ACTION_INTENT = 1 // [type, kind]
export const ACTION_CANCEL = 2 // [type, kind]
export const ACTION_TRAVEL = 3 // [type]
export const ACTION_CANCEL_TRAVEL = 4 // [type]
export const ACTION_HARMONY = 5 // [type, frame, melodyPitch, accuracy + 2 if met from below, seconds to hold]
export const ACTION_PREVIEW = 6 // [type, frame, kind, velocity]
export const ACTION_CHOSEN = 7 // [type, kind, offer] (the being reached the player)
// Conducting play (docs/design-cards/conducting-play.md)
export const ACTION_SECTION = 8 // [type, frame, role, presence]: set a section's presence
export const ACTION_CUE = 9 // [type, frame, role, accuracy or -1 for the soft self-entry]
export const ACTION_RESPONSE = 10 // [type, frame, height, frames]: a note the player plays
export const ACTION_ECHO = 11 // [type, frame, height]: the orchestra answers
export const ACTION_MILESTONE = 12 // [type, frame, streak, flourish (0..2, or 3 for a new best)]
// Gates (docs/design-cards/gates.md)
export const ACTION_PICK = 13 // [type, offer or -1]: the gate the light is steering through
export const ACTION_LEAK = 14 // [type, frame, offer, level, beat]: one beat of a gate's card, from its side
// Sway, Sweep and Stillness (docs/design-cards/sway-sweep-stillness.md)
export const ACTION_SWAY = 15 // [type, frame, beat of the phrase, layers]: one beat of the drum layers
export const ACTION_SWEEP = 16 // [type, frame, beat of the phrase, rings touched, their ranks in order (three bits each)]
export const ACTION_STILL = 17 // [type, frame]: the breakdown starts
export const ACTION_RETURN = 18 // [type, frame, bar line's tick]: the band comes back, after a pickup
// The turn (docs/design-cards/the-turn.md)
export const ACTION_PEAK = 19 // [type, 1 or 0, frame of the boundary]: the light is being steered into, or left again
// The dial (docs/design-cards/dial.md)
export const ACTION_DIAL = 20 // [type, frame, mark, grade 1..3, beat]: the phone stood at the mark on the bar line
export const ACTION_STRIDE = 5
export const RECIPE_COUNTERPOINT = 0
export const RECIPE_MIRROR = 1
export const RECIPE_OPENING = 2
export const RECIPE_ECHOES = 3
export const RECIPE_UNDERTOW = 4
export const RECIPE_RETURN = 5
const RECIPE_KEYS = ['counterpoint', 'mirror', 'opening', 'echoes', 'undertow', 'return']
const ARCHES = 1 + ECHO_REPEATS // the pluck and its repeats
const ARCH_BEADS = 11
const PULLS = 24 // bass notes of an undertow phrase, at most
const PULL_SECONDS = 0.45
const ACTION_CAP = 64

const MAX_E = 96
const GROUP_LEAD_BARS = 2
const LOCK_SECONDS = 0.5 // choices lock this long before the phrase boundary
const MOTE_SECONDS = 3.0 // a mote is visible this long before its note
const MOTE_MIN_GAP = 0.2
const PICK_RADIUS = 0.36
// Gliding play (docs/design-cards/gliding-play.md): the melody is a path. A
// note counts if the light came within the ride radius of it at any moment in
// its last RIDE_WINDOW seconds; near the path the light is drawn onto it.
const RIDE_RADIUS = 0.26
const RIDE_FLOW = 0.1 // extra radius at full flow
const RIDE_WINDOW = 0.35
const MAGNET = 2.2
const PATH_GAP = 2.5 // seconds: notes closer than this are one path
const PATH_BEADS = 44
const MEANDER_SECONDS = 7
const PATH_REST_BARS = 1.5 // the path ends this long before the beings arrive
const ACTIVE_SECONDS = 2.5 // input counts as deliberate this long after the last touch
const BURST_SECONDS = 0.7
const LANES = [-0.64, 0, 0.64]
const KIND_HEIGHT = [-0.55, 0.05, 0.6]
const GATE_POS = [0, -0.92]
// Style gates: where two or three of them stand (x, y), left to right, clear of
// the light's home so an idle player passes between them. They rise on bar 2
// and are heard for GATE_LEAK_BARS bars.
export const STYLE_GATES = [[[-0.55, 0.1], [0.55, 0.1]], [[-0.66, 0], [0, 0.5], [0.66, 0]]]
const GATE_LEAK_BARS = 2
const TRAIL_N = 10
const TRAIL_STEP = 0.035 // seconds between trail samples
const SPARK_N = 48
const SPARKS_PER_CHOICE = 12
const SPARK_SECONDS = 0.9
const RIPPLE_N = 8
const RIPPLE_SECONDS = 0.6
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
// Sway: a turn of the light counts when it crossed SWAY_WIDTH and came between
// SWAY_FAST and SWAY_SLOW beats after the last one. Never whether it hit a beat.
const SWAY_WIDTH = 0.2
const SWAY_BACK = 0.07
const SWAY_FAST = 0.4
const SWAY_SLOW = 2.6
export const SWAY_MAX = 3
// Sweep: every third phrase at most; the rings hang at the player's plane for the second bar.
const SWEEP_EVERY = 3
// The dial: marks this far from level (radians), how close counts as perfect,
// good and near, and how long before the bar line the phone is looked at.
const DIAL_NEAR = 0.23
const DIAL_FAR = 0.52
const DIAL_GRADES = [0.24, 0.15, 0.08]
const DIAL_Y = 0.1 // the middle of the dial
const DIAL_LOOK = 0.45 // seconds
const DIAL_EVERY = 4
const DIAL_RARE = 12 // phrases, for someone who let two dials pass
const SWEEP_REACH = 0.15
const SWEEP_PAUSE = 0.35 // seconds without a new ring end the sweep, once there are two
// Stillness: two bars without steering, only after STILL_PLAYED of steering; ends by itself.
const STILL_BARS = 2
const STILL_MAX_BARS = 4
const STILL_PLAYED = 1.2
const STILL_STEP = 0.05 // a resting finger trembles less than this

// The light of the peak stands alone and high, clear of the light's home and of a sway.
export const LIGHT_POS = [0, 0.55]
// What fills the ring, as shares of it. Nothing drains it before the rest.
const FILL_SHAPE = 0.1
const FILL_NOTE = 0.01
const FILL_CUE = 0.05
const FILL_ANSWER = 0.08
const FILL_SWEEP = 0.06
const FILL_DIAL = 0.01 // per grade
const RING_BEADS = 24
// A player's first turn (docs/design-cards/first-two-minutes.md): each deed fills
// this many times its share of what is missing to the level of the phrase, which
// passes full in the seventh, just before the light may come.
const FIRST_FILL = 8
const firstLevel = (phrase) => Math.min(1.5, (phrase + 1) / 7.2)
// What fills the ring flies to it: one light per bead.
const FLIGHT_N = 24
const FLIGHT_SECONDS = 1.1
const FLIGHT_APART = 0.07
const HAIL_SECONDS = 1.6 // the ring glows this long when a shape's lights set off for it
// The guide: a pale hand of light that shows a gesture (moved by tutorial.js).
export const GUIDE_TRAIL = 8
const PHONE_BEADS = 14
const GUIDE_COLOUR = [0.42, 1, 0.86] // nothing else is this green: it is not the player's light
const RING_BURST = 2.5 // seconds the ring takes to fly apart at the peak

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
    dur: new Float64Array(MAX_E), best: new Float32Array(MAX_E),
    spawn: new Float64Array(MAX_E), arrive: new Float64Array(MAX_E), span: new Float64Array(MAX_E),
    inGroup: new Uint8Array(MAX_E),
    // The current choice group.
    gBoundary: -1, gArrive: 0, gTarget: -1, gResolved: true, gPreviewFrame: -1, groups: 0,
    // The fork of the sounding phrase: how many style gates (0 = none), the sign
    // each shows (card kind * 8 + card), and the bar clock their signs turn with.
    // The dial: whether a sensor answers, the phone's roll, the marks (radians,
    // frames of their bar lines), the closest it came and the grade of each.
    tilt: false, roll: 0, dialSoon: false, dial: 0, dialAt: new Float64Array(DIAL_MARKS), dialTo: new Float32Array(DIAL_MARKS), dialErr: new Float32Array(DIAL_MARKS), dialGrade: new Int8Array(DIAL_MARKS), dialLast: -99, dialMissed: 0,
    ready: false, // these layers would make the peak something new
    gateFit: -1, // the gate that answers how the player just built, or -1
    gates: 0, gateSign: new Uint8Array(3), gateStart: 0, gateBar: 1,
    lastPhraseStart: -1, phraseBar: 1, lastMoteFrame: -Infinity, moteCount: 0,
    // Discovery recipe of the sounding phrase (docs/design-cards/discovery-recipes.md):
    // RECIPE_* or -1, its frames, and the opening's 0..1 (read by the sky).
    recipe: -1, recipeStart: 0, recipeEnd: 0, recipeBar: 0, open: 0,
    // Return: 0..1 while the theme sounds over new harmony (read by the sky).
    // Undertow: the frames of the bass notes that pull, and the pull now, 0..1.
    // Echoes: frames between a pluck and its repeat.
    back: 0, pullAt: new Float64Array(PULLS), pulls: 0, pull: 0, echoGap: 1,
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
    // The path: each note links to the next of its stream (0 melody, 1 counter);
    // the path point at the player's depth, and whether the light rides it.
    link: new Int16Array(MAX_E).fill(-1), lastMote: new Int16Array(2).fill(-1),
    pathOn: false, pathX: 0, pathY: 0, riding: 0,
    ride: 0, rideAt: -1, // half bars of the melody ridden in phrase rideAt, a bit each (the echo of the next turn)
    combo: 0, bestCombo: 0, flow: 0, mood: 0, lastAcc: 0,
    flowStats: { perfect: 0, caught: 0, missed: 0, above: 0, below: 0 },
    // Conducting play: challenge, the waiting section and its two cue bar
    // lines, the response bar and its notes, the echo, and engagement state.
    challenge: 0.35, phrases: 0, alt: new Uint8Array(MAX_E), lastCounterFrame: -Infinity,
    secIdx: -1, secStart: 0, secW0: 0, secW1: 0, secDone: 0, secCued: 0, secLast: -1,
    respStart: -1, respEnd: -1, respGrid: 0, respNext: 0, respCount: 0, respLastY: 9, lastRespPhrase: -99,
    respOff: new Float64Array(RESP_CAP), respY: new Float32Array(RESP_CAP),
    echoBase: -1, echoCount: 0, echoNext: 0,
    record: false, milestoneAt: -Infinity,
    playStats: { cued: 0, selfEntries: 0, responses: 0, responseNotes: 0, milestones: 0, sways: 0, sweeps: 0, stills: 0, dials: 0 },
    // Sway: the last turn (place and frame), the furthest point since, the way
    // the light is going, the energy 0..1 and the drum layers playing.
    swX: 0, swT: -Infinity, swFar: 0, swFarT: 0, swDir: 0, sway: 0, swayLayers: 0, swayFrame: -1,
    // Sweep: the rings of this phrase (0 = none), the bar they hang in, and the touched ones in order.
    rings: 0, ringX: new Float32Array(SWEEP_N), ringY: new Float32Array(SWEEP_N), ringRank: new Uint8Array(SWEEP_N), ringLit: new Uint8Array(SWEEP_N),
    ringOrder: new Uint8Array(SWEEP_N), ringCount: 0, ringW0: 0, ringW1: 0, ringLast: 0, ringFire: -1, ringStep: 0, lastSweepPhrase: 0, oldX: 0, oldY: -0.35,
    // Stillness: where the finger last moved, how much it has steered, the breakdown and its start.
    restX: 0, restY: -0.35, restT: 0, played: 0, still: false, stillFrom: 0, returnAt: -1, hush: 0,
    // The layer the dim being would take (0..2, set by the caller), or -1: it does not come.
    release: -1,
    teaching: false, // a lesson is on screen: reading it is not stillness
    // The turn: the ring (0..1), the layers it shows (kind per quarter, -1 empty),
    // whether this phrase ends with the light, whether it is the peak, when the
    // ring flew apart, the picture's width over its height, and the last answer.
    ring: 0, layers: new Int8Array(ROOM).fill(-1), turn: false, light: false, peak: false, burstAt: -Infinity, aspect: 0.5,
    ansCount: 0, ansOff: new Float64Array(RESP_CAP), ansY: new Float32Array(RESP_CAP), shapes: 7,
    gRise: 0, // when the beings of the current group rose
    // A player's first turn: one thing at a time. turnPhrase counts from the rest;
    // ripe: the player knows enough for a dial.
    first: false, turnPhrase: 0, ripe: false, hailAt: -Infinity,
    // Lights on their way to the ring (bead >= 0) or out of it.
    flA: new Float32Array(FLIGHT_N * 3), flB: new Float32Array(FLIGHT_N * 3), flAt: new Float64Array(FLIGHT_N).fill(-Infinity), flBead: new Int8Array(FLIGHT_N).fill(-1), flKind: new Uint8Array(FLIGHT_N), flHead: 0,
    guide: { alpha: 0, press: 0, x: 0, y: 0, tx: new Float32Array(GUIDE_TRAIL), ty: new Float32Array(GUIDE_TRAIL), n: 0, phone: 0, turn: 0 },
    beatOn: false, // this phrase has a beat to sway to
  }
}

function emit(w, type, a = 0, b = 0, c = 0, e = 0) {
  if (w.actionCount >= ACTION_CAP) return
  const o = w.actionCount++ * ACTION_STRIDE
  w.actions[o] = type
  w.actions[o + 1] = a
  w.actions[o + 2] = b
  w.actions[o + 3] = c
  w.actions[o + 4] = e
}

// A deed at (x, y), heard at frame `at`, fills the ring; each bead it lights gets a light from there.
function fillRing(w, amount, x, y, at, kind) {
  const before = Math.floor(w.ring * RING_BEADS + 1e-6)
  if (w.first && w.turn) w.ring = Math.max(w.ring, Math.min(1, w.ring + Math.min(1, FIRST_FILL * amount) * (firstLevel(w.turnPhrase) - w.ring)))
  else w.ring = Math.min(1, w.ring + amount)
  if (!w.turn || w.peak || w.gates) return // no ring to be seen
  const after = Math.floor(w.ring * RING_BEADS + 1e-6)
  for (let i = before; i < after; i++) {
    const a = ((i + 0.5) / RING_BEADS) * Math.PI * 2
    addFlight(w, x, y, 0, (Math.sin(a) * 1.15) / w.aspect, 0.9 + Math.cos(a) * 1.3, 0.95, at + (i - before) * FLIGHT_APART * w.sr, i, kind)
  }
  if (kind < 3 || after === RING_BEADS) w.hailAt = at
}

function addFlight(w, x, y, d, tx, ty, td, at, bead, kind) {
  const j = w.flHead
  w.flHead = (j + 1) % FLIGHT_N
  w.flA[j * 3] = x
  w.flA[j * 3 + 1] = y
  w.flA[j * 3 + 2] = d
  w.flB[j * 3] = tx
  w.flB[j * 3 + 1] = ty
  w.flB[j * 3 + 2] = td
  w.flAt[j] = at
  w.flBead[j] = bead
  w.flKind[j] = kind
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
  w.link[i] = -1
  w.alt[i] = 0
  w.best[i] = 9
  w.dur[i] = 0
  return i
}

// A path note: x meanders slowly with time (never zig-zags note to note);
// stream 1 (the counter path) runs on the other side; links to the previous
// note of its stream when close enough to be one path.
function spawnPathNote(w, stream, F, p, y, durF, spread, phase) {
  const sr = w.sr
  const side = (stream ? -0.8 : 1) * (w.recipe === RECIPE_MIRROR ? -1 : 1)
  const x = side * spread * Math.sin((2 * Math.PI * F) / (MEANDER_SECONDS * sr) + phase)
  const i = spawnEntity(w, KIND_MOTE, x, y, F - MOTE_SECONDS * sr, F, p)
  if (i < 0) return
  w.alt[i] = stream
  w.dur[i] = durF
  const prev = w.lastMote[stream]
  if (prev >= 0 && w.state[prev] !== 0 && w.kind[prev] === KIND_MOTE && w.alt[prev] === stream && F > w.arrive[prev] && F - w.arrive[prev] < PATH_GAP * sr) w.link[prev] = i
  w.lastMote[stream] = i
  w.stats.motes++
  w.moteCount++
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
  w.oldX = w.cx
  w.oldY = w.cy
  w.tilt = !!input.tilt
  w.roll = input.roll || 0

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
  w.hush += ((w.still && now >= w.stillFrom ? 1 : 0) - w.hush) * (1 - Math.exp(-dt * 2.5))
  // Opening: over the reprise's last bar the tunnel opens onto the place and closes.
  if (w.recipe === RECIPE_OPENING && w.recipeBar > 0) {
    const x = (now - (w.recipeEnd - w.recipeBar)) / w.recipeBar
    w.open = x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0
  } else w.open = 0
  // Return: the changed place comes within a bar and leaves over the last one.
  w.back = w.recipe === RECIPE_RETURN && w.recipeBar > 0 ? easeInOut(Math.min(now - w.recipeStart, w.recipeEnd - now) / w.recipeBar) : 0
  // Undertow: each off-beat bass note pulls at the path, and lets go.
  w.pull = 0
  if (w.recipe === RECIPE_UNDERTOW) for (let k = 0; k < w.pulls; k++) {
    const age = (now - w.pullAt[k]) / (PULL_SECONDS * sr)
    if (age >= 0 && age < 1) w.pull = Math.max(w.pull, pullShape(age))
  }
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
      w.phraseBar = barFrames
      w.phrases++
      w.ride = 0
      w.rideAt = c.info ? c.info.index : -1
      w.recipe = c.info ? RECIPE_KEYS.indexOf(c.info.recipe) : -1
      w.recipeStart = S
      w.recipeEnd = boundary
      w.recipeBar = barFrames
      w.echoGap = ECHO_TICKS * fpt
      w.pulls = 0
      if (w.recipe === RECIPE_UNDERTOW) for (let e = 0; e < c.eventCount && w.pulls < PULLS; e++) {
        const F = S + c.events[e * EVENT_STRIDE] * fpt
        if (c.events[e * EVENT_STRIDE + 5] !== ROLES.indexOf('bass') || c.events[e * EVENT_STRIDE + 4] >= PATCHES.length) continue
        // The off-beat notes only: a deep voice may hold the downbeats.
        const beat = ((F - S) / fpt / 480) % 1
        if (beat > 0.25 && beat < 0.9 && (w.pulls === 0 || F - w.pullAt[w.pulls - 1] > 0.1 * sr)) w.pullAt[w.pulls++] = F
      }
      // A challenge that fits: once per phrase, density follows the mood.
      w.challenge = stepChallenge(w.challenge, w.mood)
      w.beatOn = canSway(c)
      startTurnPhrase(w, c, S, barFrames)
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
      // At a fork nothing else is asked: no section waits and no bar is given away.
      w.gates = c.info && c.info.gates ? c.info.gates.length : 0
      w.gateStart = S
      w.gateBar = barFrames
      w.gateFit = -1
      for (let k = 0; k < w.gates; k++) {
        const g = c.info.gates[k]
        if (g.fit) w.gateFit = k
        w.gateSign[k] = CARD_KINDS.indexOf(g.kind) * 8 + CARD_VALUES[g.kind].indexOf(g.value)
      }
      const respFrom = w.gates || w.still || w.peak ? Infinity : startResponse(w, S, boundary, barFrames, bars, deliberate)
      // Breathing form: connective and transition phrases rest (no path); a
      // contrast carries a path only in its first half; the path always ends
      // before the beings arrive, so choosing never competes with gliding.
      const slotBase = c.info ? String(c.info.slot).replace('~', '') : ''
      const pathEnd = slotBase === 'C' || slotBase === 'T' ? S : Math.min(respFrom, boundary - (w.shapes || w.light ? PATH_REST_BARS : 0) * barFrames, slotBase === 'B' ? S + (boundary - S) / 2 : Infinity)
      startDial(w, S, barFrames, bars, slotBase, respFrom)
      if (w.dial) w.rings = 0
      else startSweep(w, c, S, barFrames, bars, slotBase, respFrom, deliberate)
      const counterOn = w.challenge >= COUNTER_CHALLENGE || w.recipe === RECIPE_COUNTERPOINT
      const phase = c.startBar * 0.7
      for (let e = 0; e < c.eventCount; e++) {
        const o = e * EVENT_STRIDE
        const role = c.events[o + 5]
        const F = S + c.events[o] * fpt
        if (F >= pathEnd) break
        // The bar of a sweep is its own: the path pauses.
        if (w.rings && F >= w.ringW0 - 0.1 * sr && F < w.ringW1) continue
        // Turning the phone takes both hands' attention: the path waits.
        if (w.dial && F >= w.dialAt[0] - barFrames && F <= w.dialAt[DIAL_MARKS - 1]) continue
        const p = c.events[o + 2]
        if (role === counterRole && c.events[o + 4] < PATCHES.length && counterOn) {
          if (F - w.lastCounterFrame < altGap * sr || Math.abs(F - w.lastMoteFrame) < 0.2 * sr) continue
          w.lastCounterFrame = F
          spawnPathNote(w, 1, F, p, Math.max(-0.8, Math.min(0.85, (p - 66) / 18)), c.events[o + 1] * fpt, spread, phase)
          continue
        }
        if (role !== leadRole || c.events[o + 4] !== leadPatch) continue
        if (F - w.lastMoteFrame < gap * sr) continue
        w.lastMoteFrame = F
        spawnPathNote(w, 0, F, p, Math.max(-0.8, Math.min(0.85, (p - 73) / 18)), c.events[o + 1] * fpt, spread, phase)
      }
      if (!w.dial) startSection(w, c, S, barFrames, bars, fpt)
    }

    playGestures(w, c, S, boundary, barFrames, now, ahead, dt, deliberate, input)

    // The fork: style gates rise just before bar 2 (so its first beat is heard) and stand in for the beings.
    if (w.gates && w.gBoundary !== boundary && now >= S + barFrames - 0.25 * sr && boundary - now > (LOCK_SECONDS + 0.4) * sr) {
      w.gBoundary = boundary
      w.gArrive = boundary - LOCK_SECONDS * sr
      w.gTarget = -1
      w.gResolved = false
      w.gPreviewFrame = -1
      w.groups++
      for (let i = 0; i < MAX_E; i++) w.inGroup[i] = 0
      const at = STYLE_GATES[w.gates - 2]
      for (let k = 0; k < w.gates; k++) {
        const i = spawnEntity(w, KIND_STYLE, at[k][0], at[k][1], now, w.gArrive, k)
        if (i >= 0) w.inGroup[i] = 1
      }
    }
    if (w.gates && !w.gResolved) leakGates(w, S, barFrames, ahead, deliberate)

    // A choice group rises two bars before the boundary.
    if (!w.gates && (w.shapes || w.light) && w.gBoundary !== boundary && now >= boundary - GROUP_LEAD_BARS * barFrames && boundary - now > (LOCK_SECONDS + 0.4) * sr) {
      w.gBoundary = boundary
      w.gArrive = boundary - LOCK_SECONDS * sr
      w.gTarget = -1
      w.gResolved = false
      w.gPreviewFrame = -1
      w.gRise = now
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
      if (w.light) {
        const i = spawnEntity(w, KIND_LIGHT, LIGHT_POS[0], LIGHT_POS[1], now, w.gArrive, 0)
        if (i >= 0) w.inGroup[i] = 1
        // The full ring pours into its light.
        const td = 1 - (FLIGHT_SECONDS * sr) / (w.gArrive - now)
        for (let b = 0; b < RING_BEADS; b += 3) {
          const a = ((b + 0.5) / RING_BEADS) * Math.PI * 2
          addFlight(w, (Math.sin(a) * 1.15) / w.aspect, 0.9 + Math.cos(a) * 1.3, 0.95, LIGHT_POS[0], LIGHT_POS[1], td, now + b * 0.04 * sr, -1, KIND_LIGHT)
        }
      } else for (let k = 0; k < 3; k++) {
        if (!((w.shapes >> k) & 1)) continue
        // Once a pair is complete, what is offered would break it: keep it out of the
        // light's own lane, so that nobody loses a bloom by resting.
        const lane = w.ready && LANES[order[k]] === 0 ? LANES[2] : LANES[order[k]]
        const i = spawnEntity(w, k, lane, KIND_HEIGHT[k], now, w.gArrive, 0)
        if (i >= 0) w.inGroup[i] = 1
      }
      if (w.release >= 0 && !w.light && !w.first) {
        // The dim being keeps low, clear of the foundation's lane.
        const i = spawnEntity(w, KIND_DIM, LANES[order[0]] < 0 ? LANES[2] : LANES[0], KIND_HEIGHT[0], now, w.gArrive, w.release)
        if (i >= 0) w.inGroup[i] = 1
      }
      if (offerGate && !w.light && !w.first) {
        const i = spawnEntity(w, KIND_GATE, GATE_POS[0], GATE_POS[1], now, w.gArrive, 0)
        if (i >= 0) w.inGroup[i] = 1
      }
    }

    // Previews: each being sounds on every bar line while it approaches.
    if (!w.gates && !w.gResolved) {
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
        if (w.gates) emit(w, ACTION_PICK, best >= 0 ? w.pitch[best] : -1)
        else if (prev >= 0 && w.kind[prev] === KIND_LIGHT) emit(w, ACTION_PEAK, 0, w.gBoundary)
        else if (prev >= 0) emit(w, w.kind[prev] === KIND_GATE ? ACTION_CANCEL_TRAVEL : ACTION_CANCEL, w.kind[prev])
        if (best >= 0 && w.kind[best] === KIND_LIGHT) emit(w, ACTION_PEAK, 1, w.gBoundary)
        else if (!w.gates && best >= 0) emit(w, w.kind[best] === KIND_GATE ? ACTION_TRAVEL : ACTION_INTENT, w.kind[best])
        w.gTarget = best
      }
    }
    if (now >= w.gArrive) {
      w.gResolved = true
      for (let i = 0; i < MAX_E; i++) {
        if (!w.inGroup[i] || w.state[i] !== 1) continue
        if (i === w.gTarget) {
          w.state[i] = 2
          emit(w, ACTION_CHOSEN, w.kind[i], w.pitch[i])
          w.stats.chosen++
          if (w.kind[i] < 3) fillRing(w, FILL_SHAPE, w.x[i], w.y[i], now, w.kind[i])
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
            w.spKind[j] = colourKind(w, i)
          }
        }
      }
    }
  }

  decideConducting(w, now, ahead, deliberate)

  // The path point at the player's depth: between the melody note just passed
  // and the next one, eased; ahead of a path's first note, that note.
  w.pathOn = false
  let pathPrev = -1
  let pathNext = -1
  for (let i = 0; i < MAX_E; i++) {
    if (w.state[i] === 0 || w.kind[i] !== KIND_MOTE || w.alt[i]) continue
    if (w.arrive[i] <= now) { if (w.link[i] >= 0 && w.arrive[w.link[i]] > now && (pathPrev < 0 || w.arrive[i] > w.arrive[pathPrev])) pathPrev = i } else if (pathNext < 0 || w.arrive[i] < w.arrive[pathNext]) pathNext = i
  }
  if (pathPrev >= 0) {
    const j = w.link[pathPrev]
    const u = (now - w.arrive[pathPrev]) / (w.arrive[j] - w.arrive[pathPrev])
    const e = u * u * (3 - 2 * u)
    w.pathX = w.x[pathPrev] + (w.x[j] - w.x[pathPrev]) * e
    w.pathY = w.y[pathPrev] + (w.y[j] - w.y[pathPrev]) * e
    w.pathOn = true
  } else if (pathNext >= 0 && w.arrive[pathNext] - now < RIDE_WINDOW * sr) {
    w.pathX = w.x[pathNext]
    w.pathY = w.y[pathNext]
    w.pathOn = true
  }
  const radius = RIDE_RADIUS + RIDE_FLOW * w.flow
  let ride = 0
  if (w.pathOn && deliberate) {
    const dx = w.pathX - w.cx
    const dy = w.pathY - w.cy
    const dist = Math.sqrt(dx * dx + dy * dy)
    // The magnet: near the path the light is drawn gently onto it.
    if (dist < radius * 1.5) {
      const k = 1 - Math.exp(-dt * MAGNET)
      w.cx += dx * k
      w.cy += dy * k
    }
    ride = dist < radius ? 1 : 0
  }
  w.riding += (ride - w.riding) * (1 - Math.exp(-dt * 6))

  // Path notes: the closest the light came in the note's last RIDE_WINDOW
  // seconds decides it, just ahead of the audio clock so the harmony lands on the note.
  for (let i = 0; i < MAX_E; i++) {
    if (w.state[i] === 0) continue
    if (w.kind[i] === KIND_MOTE && w.state[i] === 1 && !w.decided[i]) {
      const dx = w.cx - w.x[i]
      const dy = w.cy - w.y[i]
      if (w.arrive[i] - now < RIDE_WINDOW * sr && deliberate) w.best[i] = Math.min(w.best[i], Math.sqrt(dx * dx + dy * dy))
      const lead = w.arrive[i] - ahead
      if (lead > 0 && lead <= 0.15 * sr) {
        w.decided[i] = 1
        if (deliberate) w.best[i] = Math.min(w.best[i], Math.sqrt(dx * dx + dy * dy))
        if (w.best[i] < radius) catchNote(w, i, radius)
        else missMote(w, deliberate)
      } else if (lead <= 0) {
        w.decided[i] = 1
        missMote(w, deliberate)
      }
    }
    // A path note stays until the path has moved past it, so the path point is known.
    if (now > w.arrive[i] + BURST_SECONDS * sr && (w.kind[i] !== KIND_MOTE || w.link[i] < 0 || w.state[w.link[i]] === 0 || w.arrive[w.link[i]] <= now)) w.state[i] = 0
  }
}

// A caught path note: a sustained harmony (melody stream only), the streak,
// the mood, and one soft ripple on the note.
function catchNote(w, i, radius) {
  w.state[i] = 2
  const acc = Math.max(0, 1 - w.best[i] / radius)
  const below = w.cy < w.y[i] - 0.02
  if (!w.alt[i]) {
    // Held until the next path note (tied legato), or for the note's own length.
    const j = w.link[i]
    const hold = j >= 0 ? w.arrive[j] - w.arrive[i] : Math.max(w.dur[i], 0.3 * w.sr)
    emit(w, ACTION_HARMONY, w.arrive[i], w.pitch[i], acc + (below ? 2 : 0), Math.min(PATH_GAP, hold / w.sr))
    w.stats.harmonies++
    w.ride |= 1 << Math.max(0, Math.min(7, Math.floor(((w.arrive[i] - w.lastPhraseStart) / w.phraseBar) * 2 + 0.05)))
  }
  w.combo++
  fillRing(w, FILL_NOTE, w.x[i], w.y[i], w.arrive[i], KIND_MOTE)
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
    emit(w, ACTION_MILESTONE, w.arrive[i] + 0.05 * w.sr, w.combo, Math.floor(rngNext(w.rng) * 3))
  }
  w.mood = moodAfterCatch(w.mood, acc)
  w.lastAcc = acc
  w.flowStats.caught++
  if (acc >= 0.6) w.flowStats.perfect++
  if (below) w.flowStats.below++
  else w.flowStats.above++
  addRipple(w, w.x[i], w.y[i], w.arrive[i])
}

function addRipple(w, x, y, start) {
  w.rpX[w.rpHead] = x
  w.rpY[w.rpHead] = y
  w.rpStart[w.rpHead] = start
  w.rpHead = (w.rpHead + 1) % RIPPLE_N
}

// The turn, once per phrase: what comes at its end (shapes, the light or
// nothing), and at the peak the ring flies apart and the last answer returns.
// Without the turn's rules every phrase offers all three shapes, as before.
function startTurnPhrase(w, c, S, barFrames) {
  const ask = c.info ? c.info.ask : undefined
  w.turn = !!ask
  w.peak = false
  w.light = false
  w.shapes = 7
  w.dial = 0
  w.ready = !!(c.info && c.info.ready)
  if (!ask) return
  w.peak = !!c.info.peak
  w.turnPhrase = c.info.gates ? 0 : w.turnPhrase + 1
  for (let k = 0; k < ROOM; k++) w.layers[k] = k < c.info.layers.length ? KIND_INTENT.indexOf(c.info.layers[k]) : -1
  // Never together with shapes: the light waits its turn, so there is always one more chance to build.
  w.light = ask.peak && w.ring >= 1 && !ask.shapes
  w.shapes = 0
  if (!w.light && ask.shapes) for (let k = 0; k < 3; k++) if (ask.shapes.includes(KIND_INTENT[k])) w.shapes |= 1 << k
  if (w.peak) {
    w.burstAt = S
    w.ring = 0
    if (c.info.peak === PEAK_SET && w.ansCount > 0 && w.echoBase < 0) {
      w.respOff.set(w.ansOff)
      w.respY.set(w.ansY)
      w.echoBase = S + barFrames
      w.echoCount = w.ansCount
      w.echoNext = 0
    }
    w.ansCount = 0
  } else if (w.gates || c.info.gates) w.ring = 0
  if (w.ring === 0) w.flAt.fill(-Infinity)
}

// Call and response: at most every third phrase, while the player is playing,
// the last bar of a phrase of 3+ bars is theirs. The lead is hushed for it and
// returns on the next downbeat. Returns the frame from which no melody lights
// spawn (the response bar), or Infinity.
function startResponse(w, S, boundary, barFrames, bars, deliberate) {
  if (w.first || bars < 3 || !deliberate || w.phrases - w.lastRespPhrase < RESP_EVERY || w.phrases < 3) return Infinity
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
  // In a breakdown only the harmony comes back; the others wait for the return.
  if (prevIdx >= 0 && prevIdx !== w.secIdx && (!w.still || CUE_ROLES[prevIdx] === 'pad')) emit(w, ACTION_SECTION, S, ROLES.indexOf(CUE_ROLES[prevIdx]), 1)
}

function pickSection(w, c, S, barFrames, bars) {
  if (w.first || bars < 3 || w.gates || w.peak || w.rings || w.still || Math.abs(S - w.returnAt) < w.sr) return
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

// Each gate sounds its card on every beat of two bars, just ahead of the audio
// clock. Louder as it nears, and clearest where the player's light is.
function leakGates(w, S, barFrames, ahead, deliberate) {
  const beat = barFrames / 4
  const k = Math.ceil((ahead - S) / beat)
  const F = S + k * beat
  if (k < 4 || k >= 4 * (1 + GATE_LEAK_BARS) || F <= ahead || F - ahead >= 0.15 * w.sr || F === w.gPreviewFrame) return
  w.gPreviewFrame = F
  for (let i = 0; i < MAX_E; i++) {
    if (!w.inGroup[i] || w.state[i] !== 1) continue
    const near = Math.max(0, 1 - Math.hypot(w.cx - w.x[i], w.cy - w.y[i]) / 0.9)
    const focus = deliberate ? 0.4 + 0.6 * near : 0.6
    emit(w, ACTION_LEAK, F, w.pitch[i], (w.gates === 3 ? 0.75 : 0.9) * focus * (0.65 + 0.35 * (1 - (w.arrive[i] - F) / w.span[i])), k % 4)
  }
}

// The palette colour of an entity: a style gate takes that of its kind of card,
// the dim being that of the layer it takes, a counter-melody light the ornament's.
function colourKind(w, i) {
  const k = w.kind[i]
  if (k === KIND_STYLE) return w.gateSign[w.pitch[i]] >> 3
  if (k === KIND_DIM) return w.pitch[i]
  if (k === KIND_LIGHT) return KIND_CONDUCTOR
  return k === KIND_MOTE && w.alt[i] ? KIND_ORNAMENT : k
}

// ---------- Sway, Sweep, Stillness (docs/design-cards/sway-sweep-stillness.md) ----------

// A string of rings on a curve for the second bar, while the player is playing
// and nothing else is asked of that bar.
function startSweep(w, c, S, barFrames, bars, slotBase, respFrom, deliberate) {
  w.rings = 0
  if (w.first || bars < 3 || w.gates || w.peak || w.still || !deliberate || respFrom !== Infinity || slotBase === 'C' || slotBase === 'T' || w.phrases < 4 || w.phrases - w.lastSweepPhrase < SWEEP_EVERY) return
  w.lastSweepPhrase = w.phrases
  w.rings = SWEEP_N
  w.ringCount = 0
  w.ringFire = -1
  w.ringW0 = S + barFrames
  w.ringW1 = S + 2 * barFrames
  w.ringStep = runStep(c) * (barFrames / TICKS_PER_BAR)
  // Rising, an arch, or a wave; either way round.
  const shape = Math.floor(rngNext(w.rng) * 3) % 3
  const flip = rngNext(w.rng) < 0.5 ? -1 : 1
  for (let k = 0; k < SWEEP_N; k++) {
    const u = k / (SWEEP_N - 1)
    w.ringX[k] = flip * (u * 2 - 1) * 0.62
    w.ringY[k] = shape === 0 ? -0.4 + 0.95 * u : shape === 1 ? -0.3 + 0.8 * Math.sin(Math.PI * u) : 0.1 + 0.42 * Math.sin(2 * Math.PI * u)
    w.ringLit[k] = 0
  }
  for (let k = 0; k < SWEEP_N; k++) {
    let rank = 0
    for (let j = 0; j < SWEEP_N; j++) if (w.ringY[j] < w.ringY[k] || (w.ringY[j] === w.ringY[k] && j < k)) rank++
    w.ringRank[k] = rank
  }
}

// The dial: in a phrase that ends with no choice, now and then, only with a
// sensor. One way, the other way, and home, on three bar lines.
function startDial(w, S, barFrames, bars, slotBase, respFrom) {
  w.dial = 0
  if (!w.tilt || !w.turn || w.teaching || bars < 4 || w.shapes || w.light || w.gates || w.peak || w.still || respFrom !== Infinity || slotBase === 'C' || slotBase === 'T' || (w.phrases < 4 && !w.dialSoon)) return
  // In the first turn it waits until the player steers and chooses, and comes back at once if it was not understood.
  if (w.first && !w.ripe && !w.dialSoon) return
  if (!w.dialSoon && w.phrases - w.dialLast < (w.dialMissed >= 2 ? DIAL_RARE : w.first && w.dialMissed ? 2 : DIAL_EVERY)) return
  w.dialLast = w.phrases
  w.dial = DIAL_MARKS
  const side = rngNext(w.rng) < 0.5 ? -1 : 1
  for (let k = 0; k < DIAL_MARKS; k++) {
    w.dialAt[k] = S + (k + 1) * barFrames
    w.dialTo[k] = k === DIAL_MARKS - 1 ? 0 : side * (k % 2 ? -1 : 1) * (DIAL_NEAR + (DIAL_FAR - DIAL_NEAR) * rngNext(w.rng))
    w.dialErr[k] = Infinity
    w.dialGrade[k] = -1
  }
}

function playDial(w, S, barFrames, now, ahead) {
  for (let k = 0; k < w.dial; k++) {
    if (w.dialGrade[k] >= 0) continue
    if (now >= w.dialAt[k] - DIAL_LOOK * w.sr) w.dialErr[k] = Math.min(w.dialErr[k], Math.abs(w.roll - w.dialTo[k]))
    if (w.dialAt[k] - ahead > 0.12 * w.sr) return
    let g = 0
    for (const near of DIAL_GRADES) if (w.dialErr[k] <= near) g++
    // Coming home counts only after going somewhere: a phone at rest is not playing.
    if (k === DIAL_MARKS - 1) {
      if (w.dialGrade[0] + w.dialGrade[1] === 0) g = 0
      w.dialMissed = g || w.dialGrade[0] + w.dialGrade[1] ? 0 : w.dialMissed + 1
    }
    w.dialGrade[k] = g
    if (g === 0 || w.dialAt[k] <= ahead) return
    w.playStats.dials++
    fillRing(w, FILL_DIAL * g, 0, DIAL_Y, w.dialAt[k], KIND_CONDUCTOR)
    w.mood = moodAfterCatch(w.mood, g / 3)
    emit(w, ACTION_DIAL, w.dialAt[k], k, g, Math.round((w.dialAt[k] - S) / (barFrames / 4)))
    return
  }
}

// The distance from (x, y) to the way the light went since the last update.
function passed(w, x, y) {
  const dx = w.cx - w.oldX
  const dy = w.cy - w.oldY
  const len = dx * dx + dy * dy
  const u = len > 0 ? Math.max(0, Math.min(1, ((x - w.oldX) * dx + (y - w.oldY) * dy) / len)) : 0
  return Math.hypot(x - w.oldX - dx * u, y - w.oldY - dy * u)
}

function playGestures(w, c, S, boundary, barFrames, now, ahead, dt, deliberate, input) {
  const sr = w.sr
  const bars = Math.floor(c.lengthTicks / TICKS_PER_BAR + 1e-6)
  const beat = barFrames / 4
  const soon = 0.15 * sr

  // Steering, as the finger moves it (not the light's own drift or the path's pull).
  if (input.active) {
    const moved = Math.hypot(input.x - w.restX, input.y - w.restY)
    if (moved > STILL_STEP) {
      w.played += moved
      w.restX = input.x
      w.restY = input.y
      w.restT = now
    }
    // A turn: the light has come back from its furthest point.
    if (w.swDir === 0 || (input.x - w.swFar) * w.swDir > 0) {
      if (w.swDir === 0) w.swDir = input.x >= w.swX ? 1 : -1
      w.swFar = input.x
      w.swFarT = now
    } else if ((w.swFar - input.x) * w.swDir > SWAY_BACK) {
      const gap = (w.swFarT - w.swT) / beat
      if (Math.abs(w.swFar - w.swX) >= SWAY_WIDTH && gap >= SWAY_FAST && gap <= SWAY_SLOW) {
        w.sway = Math.min(1, w.sway + 0.25)
        w.playStats.sways++
      }
      w.swX = w.swFar
      w.swT = w.swFarT
      w.swDir = -w.swDir
      w.swFar = input.x
      w.swFarT = now
    }
  }
  if (now - w.swT > SWAY_SLOW * beat) w.sway = Math.max(0, w.sway - dt * ((now - w.swT) / beat > 8 ? 1.4 : 0.35))

  // The next beat, just ahead of the audio clock: the drum layers of the sway.
  const k = Math.ceil((ahead - S) / beat)
  const F = S + k * beat
  if (F > ahead && F - ahead < soon && F < boundary - 1 && F !== w.swayFrame) {
    w.swayFrame = F
    if (k % 4 === 0) {
      // One layer joins or leaves per bar line.
      const want = w.still ? 0 : Math.max(0, Math.round(w.sway * 4) - 1)
      w.swayLayers = Math.max(0, Math.min(SWAY_MAX, w.swayLayers + Math.sign(want - w.swayLayers)))
    }
    if (w.swayLayers > 0 && !w.still && canSway(c)) {
      emit(w, ACTION_SWAY, F, k, w.swayLayers)
      addRipple(w, w.cx, w.cy, F)
    }
  }

  playDial(w, S, barFrames, now, ahead)

  // The sweep: touch rings while they hang there; they answer on the next beat.
  if (w.rings && w.ringFire < 0) {
    if (deliberate && now >= w.ringW0 - 0.35 * sr) {
      for (let i = 0; i < w.rings; i++) {
        if (w.ringLit[i] || passed(w, w.ringX[i], w.ringY[i]) > SWEEP_REACH) continue
        w.ringLit[i] = 1
        w.ringOrder[w.ringCount++] = i
        w.ringLast = now
      }
    }
    const over = ahead >= w.ringW1 - 0.6 * beat
    if (w.ringCount > 0 && (w.ringCount === w.rings || (w.ringCount > 1 && now - Math.max(w.ringLast, w.ringW0) > SWEEP_PAUSE * sr) || over)) {
      const b = Math.ceil((ahead + 0.02 * sr - S) / beat)
      let ranks = 0
      for (let i = 0; i < w.ringCount; i++) {
        const r = w.ringOrder[i]
        ranks |= w.ringRank[r] << (3 * i)
        addRipple(w, w.ringX[r], w.ringY[r], S + b * beat + i * w.ringStep)
      }
      w.ringFire = S + b * beat
      w.playStats.sweeps++
      fillRing(w, (FILL_SWEEP * w.ringCount) / w.rings, w.cx, w.cy, w.ringFire, KIND_MOTE)
      w.mood = moodAfterCatch(w.mood, w.ringCount / w.rings)
      emit(w, ACTION_SWEEP, w.ringFire, b, w.ringCount, ranks)
    } else if (over) w.ringFire = w.ringW1 // not touched: they fade
  }

  // Stillness: the breakdown starts and ends on bar lines.
  if (w.still && w.gates) {
    endStill(w, S, 0)
    return
  }
  let bar = Math.ceil((ahead + 0.05 * sr - S) / barFrames)
  let B = S + bar * barFrames
  if (bar >= bars) { bar = bars; B = boundary }
  if (!w.still) {
    // Waiting at a section for its cue, or having just moved onto a being, is playing, not stillness.
    const sec = w.secIdx >= 0 && w.secDone < 2 ? SECTION_POS[w.secIdx] : null
    const waiting = w.first || w.teaching || w.dial > 0 || (w.respStart >= 0 && B > w.respStart - barFrames / 2) || (sec !== null && Math.hypot(w.cx - sec[0], w.cy - sec[1]) < CUE_RADIUS) || (w.gTarget >= 0 && w.gBoundary === boundary && w.restT > w.gRise - barFrames)
    if (!waiting && B > ahead && B - ahead < soon && B > w.returnAt && !w.gates && w.played >= STILL_PLAYED && now - w.restT >= STILL_BARS * barFrames) {
      w.still = true
      w.stillFrom = B
      w.swayLayers = 0
      w.sway = 0
      w.playStats.stills++
      if (w.respStart >= 0) {
        // Nobody is asked to answer now, so the melody keeps its last bar: its hush is undone as it starts.
        emit(w, ACTION_SECTION, w.respStart - 0.15 * sr + 1, ROLES.indexOf('lead'), 1)
        w.respStart = -1
      }
      if (sec !== null) {
        // The section that was waiting comes back with the band.
        if (CUE_ROLES[w.secIdx] === 'pad') emit(w, ACTION_SECTION, B - 1, ROLES.indexOf('pad'), 1)
        w.secIdx = -1
      }
      emit(w, ACTION_STILL, B)
    }
  } else if (B > ahead && B > w.stillFrom + 1) {
    // Moving brings the band back on the next bar line; so do four bars of rest.
    const awake = w.restT > w.stillFrom - soon
    if (awake || (B - w.stillFrom > (STILL_MAX_BARS - 0.5) * barFrames && B - ahead < beat + soon)) endStill(w, B, bar >= bars ? c.lengthTicks : bar * TICKS_PER_BAR)
  }
}

function endStill(w, frame, tick) {
  w.still = false
  w.played = 0
  w.returnAt = frame
  emit(w, ACTION_RETURN, frame, tick)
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
        fillRing(w, FILL_CUE, pos[0], pos[1], W, KIND_CONDUCTOR)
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
          fillRing(w, FILL_ANSWER, w.cx, w.cy, now, KIND_CONDUCTOR)
          w.ansCount = w.respCount
          w.ansOff.set(w.respOff)
          w.ansY.set(w.respY)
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
export function putInstance(out, n, max, x, y, d, size, kind, r, g, b, a, highlight, time) {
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

// The dial, large and near, around the middle of the picture: a bright light
// that stays where up is, and the marks to bring it to. The next mark grows until its bar line; a met one flares.
function writeDial(w, now, out, n, max, time) {
  // A true circle on the screen, whatever its shape.
  const radius = Math.min(1, 1 / w.aspect) * 0.7
  const rx = radius / (perspective(0) * 0.85)
  const ry = (radius * w.aspect) / (perspective(0) * 0.75)
  const put = (a, size, kind, r, g, b, alpha, on, t) => putInstance(out, n, max, Math.sin(a) * rx, DIAL_Y + Math.cos(a) * ry, 0, size, kind, r, g, b, alpha, on, t)
  if (!w.dial || now < w.dialAt[0] - w.gateBar * 0.98 || now > w.dialAt[w.dial - 1] + 0.7 * w.sr) return n
  for (let k = 0; k < w.dial; k++) {
    const until = (w.dialAt[k] - now) / w.gateBar
    const age = (now - w.dialAt[k]) / (0.7 * w.sr)
    const met = w.dialGrade[k] > 0
    if (age >= 1 || (age >= 0 && !met) || until > 1) continue
    const near = 1 - Math.max(0, until)
    const swell = age >= 0 ? 1 + 0.25 * w.dialGrade[k] * (1 - age) : 0.55 + 0.45 * near
    const alpha = age >= 0 ? 1 - age : 0.35 + 0.6 * near
    // Three segments, deep gold beside the white light: where it has to stand.
    for (let j = -1; j <= 1; j++) n = put(-w.dialTo[k] + j * 0.085, 0.1 * swell, KIND_BEAD, 1, 0.55, 0.1, alpha * 0.6, age >= 0 ? 1 : near, -w.dialTo[k] + j * 0.085)
  }
  // The scale it moves on, faint, a segment every five degrees.
  for (let j = -7; j <= 7; j++) n = put(j * 0.0873, 0.05, KIND_BEAD, 0.6, 0.7, 1, 0.16, 0.2, j * 0.0873)
  return put(-w.roll, 0.13, KIND_LIGHT, 0.85, 0.92, 1, 0.5, 0, time)
}

// The ring on the horizon: four quarters, one per layer in its colour, lit as
// far as the player has filled it. At the peak it flies apart.
function writeRing(w, now, out, n, max, palette, time) {
  const burst = (now - w.burstAt) / (RING_BURST * w.sr)
  const flying = burst >= 0 && burst < 1
  if (!flying && !w.turn) return n
  // Nothing to show in the breath after the peak.
  if (!flying && (w.gates || w.peak)) return n
  // A full ring breathes; one that would make something new sparkles all round.
  const ready = w.ring >= 1 ? 0.5 + 0.5 * Math.sin(time * 3) : 0
  const reach = flying ? 1 + 5 * burst * burst : 1 + 0.04 * ready
  const fade = flying ? 1 - burst : 1
  let lit = flying ? RING_BEADS : w.ring * RING_BEADS
  // A bead lights up when its light gets there.
  if (!flying) for (let j = 0; j < FLIGHT_N; j++) if (w.flBead[j] >= 0 && now < w.flAt[j] + FLIGHT_SECONDS * w.sr) lit = Math.min(lit, w.flBead[j])
  const since = (now - w.hailAt) / (HAIL_SECONDS * w.sr)
  const hail = !flying && since >= 0 && since < 1 ? Math.sin(Math.PI * since) : 0
  for (let i = 0; i < RING_BEADS; i++) {
    const a = ((i + 0.5) / RING_BEADS) * Math.PI * 2
    const kind = w.layers[Math.floor((i * ROOM) / RING_BEADS)]
    const spark = w.ready && !flying ? 0.45 * Math.max(0, Math.sin(time * 2.4 - i * 1.3)) ** 4 : 0
    const on = Math.min(1, Math.max(0, Math.min(1, lit - i)) + spark)
    const pk = kind >= 0 ? kind : KIND_CONDUCTOR
    const alpha = Math.min(1, (kind >= 0 ? 0.3 : 0.12) + (0.55 + 0.2 * ready) * on + 0.3 * hail) * fade
    n = putInstance(out, n, max, (Math.sin(a) * 1.15 * reach) / w.aspect, 0.9 + Math.cos(a) * 1.3 * reach, 0.95, 0.09 + 0.07 * on, KIND_BEAD, palette[pk * 3], palette[pk * 3 + 1], palette[pk * 3 + 2], alpha, on, a)
  }
  return n
}

// The lights on their way to the ring, straight on the screen with a small rise.
function writeFlights(w, now, out, n, max, palette) {
  for (let j = 0; j < FLIGHT_N; j++) {
    const u = (now - w.flAt[j]) / (FLIGHT_SECONDS * w.sr)
    if (!(u >= 0 && u < 1)) continue
    const e = u * u * (3 - 2 * u)
    const o = j * 3
    const pa = perspective(w.flA[o + 2])
    const pb = perspective(w.flB[o + 2])
    const p = pa + (pb - pa) * e
    const x = (w.flA[o] * pa * (1 - e) + w.flB[o] * pb * e) / p
    const ya = (w.flA[o + 1] * 0.75 - 0.05) * pa
    const yb = (w.flB[o + 1] * 0.75 - 0.05) * pb
    const y = ((ya + (yb - ya) * e + 0.12 * Math.sin(Math.PI * u)) / p + 0.05) / 0.75
    const k = w.flKind[j]
    const gold = k === KIND_LIGHT
    n = putInstance(out, n, max, x, y, (1 / p - 0.9) / 6, (0.05 - 0.025 * e) / p, KIND_SPARK, gold ? 1 : palette[k * 3], gold ? 0.78 : palette[k * 3 + 1], gold ? 0.36 : palette[k * 3 + 2], Math.min(1, 6 * u, 4 * (1 - u) + 0.3), 0, u)
  }
  return n
}

// The guide: a hollow light, wide where the finger comes down, and the way it came.
// For the dial it is the outline of a phone, turned by what is still missing.
function writeGuide(w, out, n, max, time) {
  const g = w.guide
  if (g.alpha > 0.01) {
    for (let j = g.n - 1; j >= 0; j--) n = putInstance(out, n, max, g.tx[j], g.ty[j], 0, 0.06 * (1 - (0.6 * j) / GUIDE_TRAIL), KIND_TRAIL, GUIDE_COLOUR[0], GUIDE_COLOUR[1], GUIDE_COLOUR[2], g.alpha * 0.8 * (1 - j / GUIDE_TRAIL), 0, time)
    n = putInstance(out, n, max, g.x, g.y, 0, 0.09 + 0.14 * g.press, KIND_RIPPLE, GUIDE_COLOUR[0], GUIDE_COLOUR[1], GUIDE_COLOUR[2], g.alpha, 0, time)
  }
  if (g.phone > 0.01) {
    const radius = Math.min(1, 1 / w.aspect) * 0.7
    const rx = radius / (perspective(0) * 0.85)
    const ry = (radius * w.aspect) / (perspective(0) * 0.75)
    const c = Math.cos(g.turn)
    const s = Math.sin(g.turn)
    for (let j = 0; j < PHONE_BEADS; j++) {
      // Two short edges of two segments, two long ones of five.
      const side = j < 4
      const px = side ? (j % 2 ? 0.12 : -0.12) : j % 2 ? 0.27 : -0.27
      const py = side ? (j < 2 ? 0.52 : -0.52) : 0.2 * (Math.floor((j - 4) / 2) - 2)
      n = putInstance(out, n, max, (px * c + py * s) * rx, DIAL_Y + (py * c - px * s) * ry, 0, 0.06, KIND_BEAD, GUIDE_COLOUR[0], GUIDE_COLOUR[1], GUIDE_COLOUR[2], g.phone, 0.12, g.turn + (side ? 0 : Math.PI / 2))
    }
  }
  return n
}

// Rises fast and lets go slowly: 0 at the start and the end, 1 near a quarter.
const pullShape = (x) => Math.sin(Math.PI * Math.sqrt(x)) ** 2
const easeInOut = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u) }

// Echoes: each bar plucks an arch of light, and each repeat raises one more
// behind it, fainter, while all of them come nearer.
function writeArches(w, now, out, n, max, palette, time) {
  if (w.recipe !== RECIPE_ECHOES || now < w.recipeStart || now >= w.recipeEnd) return n
  const into = (now - w.recipeStart) % w.recipeBar
  const bar = into / w.recipeBar
  for (let k = ARCHES - 1; k >= 0; k--) {
    const age = (into - k * w.echoGap) / w.sr
    if (age < 0) continue
    const d = 0.22 + 0.2 * k - 0.16 * bar
    const flash = Math.exp(-age * 3)
    const a = (0.45 + 0.55 * flash) * ECHO_FEEDBACK ** (0.4 * k) * Math.min(1, age / 0.04) * Math.min(1, (1 - bar) / 0.12)
    if (a <= 0.002) continue
    for (let i = 0; i < ARCH_BEADS; i++) {
      const t = (Math.PI * i) / (ARCH_BEADS - 1)
      n = putInstance(out, n, max, 0.95 * Math.cos(t), -0.85 + 1.75 * Math.sin(t), d, 0.13 + 0.07 * flash, KIND_TRAIL, palette[KIND_ORNAMENT * 3], palette[KIND_ORNAMENT * 3 + 1], palette[KIND_ORNAMENT * 3 + 2], a, 0, time)
    }
  }
  return n
}

export function writeInstances(w, now, out, maxInstances, palette, time) {
  const sr = w.sr
  // Undertow: what comes toward the player sinks with each pull. Not where it
  // is caught, so the aim stays true.
  const sag = 0.55 * w.pull
  let n = writeArches(w, now, out, 0, maxInstances, palette, time)
  if (w.pull > 0.01) n = putInstance(out, n, maxInstances, 0, -0.95, 0.3, 0.75 - 0.45 * w.pull, KIND_RIPPLE, palette[0], palette[1], palette[2], 0.7 * w.pull, 0, time)
  n = writeRing(w, now, out, n, maxInstances, palette, time)
  n = writeDial(w, now, out, n, maxInstances, time)
  n = writeFlights(w, now, out, n, maxInstances, palette)
  n = writeGuide(w, out, n, maxInstances, time)
  // The paths: beads at a steady time step between linked notes, flowing toward
  // the player; brighter along a note's own length (a held note is a bright
  // stretch); the melody path dims while the light is off it.
  const step = 0.11 * sr
  let beads = 0
  for (let i = 0; i < MAX_E && beads < PATH_BEADS; i++) {
    const j = w.link[i]
    if (w.state[i] === 0 || w.kind[i] !== KIND_MOTE || j < 0 || w.state[j] === 0) continue
    const ai = w.arrive[i]
    const aj = w.arrive[j]
    const pk = w.alt[i] ? KIND_ORNAMENT : KIND_MOTE
    const dim = w.alt[i] ? 0.6 : 0.55 + 0.45 * w.riding
    for (let t = Math.ceil(Math.max(ai, now + 1) / step) * step; t < aj && beads < PATH_BEADS; t += step) {
      const d = (t - now) / (MOTE_SECONDS * sr)
      if (d >= 1) break
      const u = (t - ai) / (aj - ai)
      const e = u * u * (3 - 2 * u)
      const held = t < ai + w.dur[i]
      const a = (held ? 0.75 : 0.3) * dim * Math.min(1, (1 - d) / 0.2)
      n = putInstance(out, n, maxInstances, w.x[i] + (w.x[j] - w.x[i]) * e, w.y[i] + (w.y[j] - w.y[i]) * e - sag * d, d, held ? 0.032 : 0.022, KIND_TRAIL, palette[pk * 3], palette[pk * 3 + 1], palette[pk * 3 + 2], a, 0, time)
      beads++
    }
  }
  // Far to near, so nearer sprites draw last.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < MAX_E; i++) {
      const st = w.state[i]
      if (st === 0) continue
      let d = (w.arrive[i] - now) / w.span[i]
      if ((pass === 0) !== d > 0.4) continue
      const k = w.kind[i]
      let size = k === KIND_MOTE ? 0.045 : k === KIND_LIGHT ? 0.34 : k === KIND_GATE ? 0.3 : k === KIND_STYLE ? (w.gateFit === w.pitch[i] ? 0.27 : 0.21) : k === KIND_DIM ? 0.17 : 0.2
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
      if (k === KIND_MOTE) y -= sag * d
      if (alpha <= 0.002) continue
      const hl = i === w.gTarget && !w.gResolved ? 1 : (w.emphasis >> k) & 1 ? 0.6 : 0
      // A style gate's sign turns with the bar.
      const sign = k === KIND_STYLE ? w.gateSign[w.pitch[i]] : 0
      const pk = colourKind(w, i)
      const r = k === KIND_LIGHT ? 1 : palette[pk * 3]
      const g = k === KIND_LIGHT ? 0.78 : palette[pk * 3 + 1]
      const b = k === KIND_LIGHT ? 0.36 : palette[pk * 3 + 2]
      const lum = 0.3 * r + 0.59 * g + 0.11 * b
      n = putInstance(out, n, maxInstances, w.x[i], y, d, size, k, r + (lum * 0.6 - r) * grey, g + (lum * 0.6 - g) * grey, b + (lum * 0.6 - b) * grey, alpha, hl, k === KIND_STYLE ? (((now - w.gateStart) / w.gateBar) % 1 + 1) % 1 : time)
      if (k === KIND_STYLE && n > 0) out[(n - 1) * 12 + 11] = sign
    }
  }
  // The rings of a sweep: touched ones fill with light and flare on their own note.
  if (w.rings) {
    const d = Math.max(0, (w.ringW0 - now) / (MOTE_SECONDS * sr))
    for (let i = 0; i < w.rings && d < 1; i++) {
      let a = Math.min(1, (1 - d) / 0.2) * 0.8
      if (w.ringFire >= 0) {
        let t = w.ringFire
        for (let j = 0; j < w.ringCount; j++) if (w.ringOrder[j] === i) t += j * w.ringStep
        a *= Math.max(0, 1 - Math.max(0, now - t) / (0.25 * sr))
      }
      if (a > 0.002) n = putInstance(out, n, maxInstances, w.ringX[i], w.ringY[i], d, 0.06, KIND_RING, palette[6], palette[7], palette[8], a, w.ringLit[i], time)
    }
  }
  // Ripples of touched notes, on their own note frames.
  for (let j = 0; j < RIPPLE_N; j++) {
    const age = (now - w.rpStart[j]) / sr
    if (age < 0 || age > RIPPLE_SECONDS) continue
    const f = age / RIPPLE_SECONDS
    n = putInstance(out, n, maxInstances, w.rpX[j], w.rpY[j], 0, 0.06 + 0.18 * f, KIND_RIPPLE, palette[12], palette[13], palette[14], 0.7 * (1 - f), 0, time)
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

