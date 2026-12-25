import { createRng, rngNext } from '../music/rng.js'

// Realm places (design card docs/design-cards/realm-places.md). Pure and
// deterministic: driven by audio frames and the sounding phrase's info only.
// No DOM, no wall clock, no allocation per update.
//
// Scenery lives in a ring in spawn order. New pieces appear at the far end in
// the realm that is sounding now, so a realm change becomes a journey: the old
// place passes by while the new one approaches from the horizon.
//
// Depth d uses the world's projection (0 = player, 1 = horizon line of the
// beings); scenery spawns further out, at SPAWN_D, and fades in from fog.

export const SCN_TREE = 0
export const SCN_ARCH = 1
export const SCN_SHARD = 2
export const SCN_FILAMENT = 3
export const SCN_DUST = 4
export const SCN_TUFT = 5 // ground detail: reeds (forest), floor crystals (cathedral), pebbles (genesis), hedges (garden), splinters, small crystals, lamps
export const SCN_FIREFLY = 6
export const SCN_FLOATS = 12
export const REALMS = ['genesis', 'forest', 'cathedral', 'garden', 'singularity', 'mind', 'transcendence']

// Quad half extents per kind, in the shape's own units (multiplied by size).
const HALF_W = [1.4, 1.6, 0.4, 0.3, 1, 0.7, 1]
const HALF_H = [1.65, 1.45, 1.05, 2.2, 1, 0.6, 1]

const SCN_CAP = 96
const SPAWN_D = 1.7
const GONE_D = -0.06
// Row spacing in depth units per realm, and the speed base (depth units per second at 80 BPM).
const SCN_SPACING = [0.2, 0.11, 0.19, 0.17, 0.19, 0.18, 0.2]
const SCN_SPEED = 0.07
const GROWTH_PHRASES = 6
const REALM_BLEND = 0.35 // per second

export const CLEAR_X = 1.05 // scenery stays outside the play lanes (arches span over them)

export function createScenery({ seed = 1, sampleRate = 48000, growth = -1 } = {}) {
  return {
    growthOverride: growth, // review aid: a fixed growth in [0, 1], or -1 to follow the score
    sr: sampleRate,
    rng: createRng(seed ^ 0x5ce7e),
    kind: new Uint8Array(SCN_CAP), x: new Float32Array(SCN_CAP), y: new Float32Array(SCN_CAP),
    z: new Float64Array(SCN_CAP), realmOf: new Uint8Array(SCN_CAP), size: new Float32Array(SCN_CAP), variant: new Float32Array(SCN_CAP), growth: new Float32Array(SCN_CAP),
    head: 0, count: 0,
    travel: 0, nextRow: 0, lastFrame: -1, started: false,
    realm: 0, weights: Float32Array.from(REALMS, (_, i) => (i === 0 ? 1 : 0)), rows: 0, start: 0,
    lastIndex: -1, lastFamily: null, phrasesInFamily: 0, textureIntents: 0, growthNow: 0,
    speed: SCN_SPEED,
  }
}

function realmIndex(name) {
  const i = REALMS.indexOf(name)
  return i < 0 ? 0 : i
}

export function sceneryDepth(s, slot) {
  return s.z[slot] - s.travel
}

function scnPush(s, kind, x, y, z, size, growth) {
  if (s.count >= SCN_CAP) return
  const i = (s.head + s.count) % SCN_CAP
  s.kind[i] = kind
  s.realmOf[i] = s.realm
  s.x[i] = x
  s.y[i] = y
  s.z[i] = z
  s.size[i] = size
  s.variant[i] = rngNext(s.rng)
  s.growth[i] = growth
  s.count++
}

function scnSide(s) {
  return rngNext(s.rng) < 0.5 ? -1 : 1
}

// One row of scenery at world position z, in realm r with growth g. Every piece
// of a row shares z, so the ring stays in depth order for drawing and removal.
function spawnRow(s, r, g, z) {
  const rnd = s.rng
  if (r === 0) {
    // Genesis: sparse luminous dust anywhere, and, as the theme returns, flowers of light on tall stalks.
    const dust = 2 + Math.floor(rngNext(rnd) * 2)
    for (let k = 0; k < dust; k++) scnPush(s, SCN_DUST, (rngNext(rnd) * 2 - 1) * 2.6, -0.7 + rngNext(rnd) * 1.7, z, 0.012 + rngNext(rnd) * 0.02, g)
    for (let sd = -1; sd <= 1; sd += 2) {
      if (rngNext(rnd) >= 0.12 + 0.45 * g) continue
      const sz = 0.2 + 0.12 * g + 0.12 * rngNext(rnd)
      scnPush(s, SCN_FILAMENT, sd * (1.35 + rngNext(rnd) * 1.9), -1, z, sz, g)
    }
    // Wet stones at the sides, close to the ground.
    if (rngNext(rnd) < 0.8) scnPush(s, SCN_TUFT, scnSide(s) * (CLEAR_X + 0.05 + rngNext(rnd) * 1.4), -1, z, 0.13 + 0.12 * rngNext(rnd), g)
  } else if (r === 1) {
    // Forest: bioluminescent trees on both banks; more and taller as the motif recurs.
    for (let sd = -1; sd <= 1; sd += 2) {
      if (rngNext(rnd) < 0.35 + 0.55 * g) {
        const sz = (0.38 + 0.36 * g) * (0.75 + 0.5 * rngNext(rnd))
        scnPush(s, SCN_TREE, sd * (CLEAR_X + 0.15 + rngNext(rnd) * 1.3), -1, z, sz, Math.min(1, g + 0.25 * rngNext(rnd)))
      }
    }
    // Reeds and ferns on a bank, fireflies low over the banks, pollen in the air.
    scnPush(s, SCN_TUFT, scnSide(s) * (CLEAR_X + rngNext(rnd) * 1.3), -1, z, 0.14 + 0.08 * rngNext(rnd), g)
    if (rngNext(rnd) < 0.35 + 0.4 * g) scnPush(s, SCN_FIREFLY, scnSide(s) * (CLEAR_X + 0.1 + rngNext(rnd) * 1.4), -0.95 + rngNext(rnd) * 0.5, z, 0.022, g)
    if (rngNext(rnd) < 0.6) scnPush(s, SCN_DUST, (rngNext(rnd) * 2 - 1) * 2.4, -0.6 + rngNext(rnd) * 1.5, z, 0.008 + rngNext(rnd) * 0.01, g)
  } else if (r === 2) {
    // Cathedral: a nave of arches over the play area; hanging shards between them.
    scnPush(s, SCN_ARCH, 0, -1, z, 1, g)
    const shards = Math.floor(g * 2.5 * rngNext(rnd) + 0.3)
    for (let k = 0; k < shards; k++) {
      const sz = 0.2 + 0.14 * rngNext(rnd)
      scnPush(s, SCN_SHARD, scnSide(s) * (CLEAR_X + 0.1 + rngNext(rnd) * 1.0), -0.1 + rngNext(rnd) * 0.9 - HALF_H[SCN_SHARD] * sz, z, sz, g)
    }
    // Crystals growing from the floor outside the nave; glints of light in the air.
    const crystals = 1 + Math.floor(rngNext(rnd) * 2)
    for (let k = 0; k < crystals; k++) scnPush(s, SCN_TUFT, scnSide(s) * (1.45 + rngNext(rnd) * 0.9), -1, z, 0.2 + 0.16 * g * rngNext(rnd), g)
    const glints = 1 + Math.floor(rngNext(rnd) * 2)
    for (let k = 0; k < glints; k++) scnPush(s, SCN_DUST, (rngNext(rnd) * 2 - 1) * 1.8, -0.5 + rngNext(rnd) * 1.6, z, 0.007 + rngNext(rnd) * 0.008, g)
  } else spawnLater(s, r, g, z)
}

// The later worlds. Gates over the way come every few rows, so that each is an
// event with open sky between; what floats, floats beside it.
function spawnLater(s, r, g, z) {
  const rnd = s.rng
  const row = s.rows++
  const every = r === 3 ? 4 : r === 6 ? 4 : 3
  if (row % every === every - 1) scnPush(s, SCN_ARCH, 0, -1, z, 1, g)
  else if (r !== 6) {
    // Towers, monoliths and trees on both sides, more as the theme returns.
    for (let sd = -1; sd <= 1; sd += 2) {
      if (rngNext(rnd) >= 0.3 + 0.45 * g) continue
      const sz = (r === 3 ? 0.42 : r === 4 ? 0.4 : 0.46) * (0.8 + 0.3 * g + 0.4 * rngNext(rnd))
      scnPush(s, SCN_TREE, sd * (CLEAR_X + 0.3 + rngNext(rnd) * 1.2), -1, z, sz, Math.min(1, g + 0.2 * rngNext(rnd)))
    }
    if (rngNext(rnd) < 0.25 + 0.4 * g) scnPush(s, SCN_SHARD, scnSide(s) * (CLEAR_X + 0.25 + rngNext(rnd) * 0.9), -0.35 + rngNext(rnd) * 0.7, z, 0.24 + 0.16 * rngNext(rnd), g)
  } else {
    // Transcendence: everything in pairs, the same on both sides.
    const x = CLEAR_X + 0.3 + 0.35 * (row % every) + 0.25 * rngNext(rnd)
    const sz = 0.2 + 0.1 * g + 0.05 * rngNext(rnd)
    for (let sd = -1; sd <= 1; sd += 2) scnPush(s, SCN_FILAMENT, sd * x, -1, z, sz, 1)
  }
  if (r === 6) {
    const x = CLEAR_X + 0.08 + rngNext(rnd) * 0.5
    for (let sd = -1; sd <= 1; sd += 2) scnPush(s, SCN_TUFT, sd * x, -1, z, 0.24, g)
  } else scnPush(s, SCN_TUFT, scnSide(s) * (CLEAR_X + 0.1 + rngNext(rnd) * 1.1), -1, z, (r === 5 ? 0.3 : 0.26) + 0.12 * rngNext(rnd), g)
  const motes = 1 + Math.floor(rngNext(rnd) * 2)
  for (let k = 0; k < motes; k++) scnPush(s, SCN_DUST, (rngNext(rnd) * 2 - 1) * 2.2, -0.6 + rngNext(rnd) * 1.6, z, 0.007 + rngNext(rnd) * 0.011, g)
}

// phraseInfo: the sounding phrase's info ({ index, realm, family, intent }) or null.
// boost: extra speed, 0 normally; the journey rush passes up to 3.
export function updateScenery(s, now, phraseInfo, bpm, dynamics, boost = 0) {
  const dt = s.lastFrame < 0 ? 0 : Math.max(0, Math.min(0.1, (now - s.lastFrame) / s.sr))
  s.lastFrame = now
  if (phraseInfo && phraseInfo.index !== s.lastIndex) {
    // The first phrase heard sets the place at once (the view may have idled in Genesis before it).
    if (s.lastIndex === -1) { s.started = false; s.count = 0 }
    s.lastIndex = phraseInfo.index
    if (phraseInfo.family === s.lastFamily) s.phrasesInFamily++
    else { s.lastFamily = phraseInfo.family; s.phrasesInFamily = 0; s.textureIntents = 0 }
    if (phraseInfo.intent === 'texture') s.textureIntents++
    s.realm = realmIndex(phraseInfo.realm)
  }
  if (!phraseInfo && s.lastIndex === -1) s.realm = s.start // before play: the world the journey will begin in
  const r = s.realm
  const g = s.growthOverride >= 0 ? s.growthOverride : Math.min(1, s.phrasesInFamily / GROWTH_PHRASES + (r === 2 ? 0.12 * s.textureIntents : 0))
  s.growthNow = g
  if (!s.started) {
    // Fill the view at once, near to far, so the ring stays in depth order.
    s.started = true
    s.weights.fill(0)
    s.weights[r] = 1
    for (let z = 0.02; z < SPAWN_D; z += SCN_SPACING[r]) spawnRow(s, r, g, s.travel + z)
    s.nextRow = s.travel + SPAWN_D
  }
  const tempo = bpm > 0 ? bpm / 80 : 1
  s.speed = SCN_SPEED * tempo * (0.85 + 0.3 * dynamics) * (1 + boost)
  s.travel += s.speed * dt
  while (s.nextRow <= s.travel + SPAWN_D) {
    spawnRow(s, r, g, s.nextRow)
    s.nextRow += SCN_SPACING[r]
  }
  // The oldest pieces are the nearest; drop those behind the player.
  while (s.count > 0 && s.z[s.head] - s.travel < GONE_D) {
    s.head = (s.head + 1) % SCN_CAP
    s.count--
  }
  const k = 1 - Math.exp(-dt * REALM_BLEND)
  for (let i = 0; i < REALMS.length; i++) s.weights[i] += ((i === r ? 1 : 0) - s.weights[i]) * k
}

// Writes instances far to near: [x, y, d, size, halfW, halfH, kind, growth, variant, alpha, realm, 0].
// thin: 0 writes everything; 1 drops half the air particles; 2 also drops
// half the ground detail and fireflies (quality levels, src/game/quality.js).
// The same pieces are dropped every frame, chosen by their variant.
export function writeScenery(s, out, max, thin = 0) {
  let n = 0
  for (let j = s.count - 1; j >= 0 && n < max; j--) {
    const i = (s.head + j) % SCN_CAP
    const d = s.z[i] - s.travel
    const alpha = Math.min(1, (SPAWN_D - d) / 0.35) * Math.min(1, (d - GONE_D) / 0.1)
    if (alpha <= 0.002) continue
    const k = s.kind[i]
    if (thin > 0 && s.variant[i] >= 0.5 && (k === SCN_DUST || (thin > 1 && (k === SCN_TUFT || k === SCN_FIREFLY)))) continue
    const o = n * SCN_FLOATS
    out[o] = s.x[i]
    out[o + 1] = s.y[i]
    out[o + 2] = d
    out[o + 3] = s.size[i]
    out[o + 4] = HALF_W[k]
    out[o + 5] = HALF_H[k]
    out[o + 6] = k
    out[o + 7] = s.growth[i]
    out[o + 8] = s.variant[i]
    out[o + 9] = alpha
    out[o + 10] = s.realmOf[i]
    out[o + 11] = 0
    n++
  }
  return n
}
