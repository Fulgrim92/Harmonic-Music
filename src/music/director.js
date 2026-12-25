import { FAMILIES, FAMILY_ORDER, FIRST_WORLDS, nextFamily } from './families.js'
import { cloneSkeleton, applyTransform, repairLead } from './transform.js'
import { realize, chordSpans } from './arranger.js'
import { IDIOMS, SKELETON_IDIOMS, LATE_IDIOMS, applyPlanIdiom } from './idioms.js'
import { orchestrate, tierFor } from './orchestrator.js'
import { EMOTIONS, targetEmotion, techniqueFor, applyEmotionToSkeleton, shapeTension, applyPedal, moodEmotion } from './emotion.js'
import { validatePhrase, contourOf } from './validator.js'
import { compilePhrase } from './score.js'
import { BANDS, bandArrange, handOver } from './band.js'
import { CARD_KINDS, gateOffers, fitOffers, leanOffers } from './gates.js'
import { RIDE_ALL, ridden, bestRidden, addEcho } from './echo.js'
import { DIALECTS, speak } from './dialect.js'
import { PULSES, PULSE_TEMPO, stepTempo, pulseArrangement, pulseFunctional, pulseFinish } from './pulse.js'
import { strikeFinish } from './strikes.js'
import { createRng, rngNext } from './rng.js'
import { resolveChord, diatonicQuality, degreePc, degreeToMidi, mod } from './theory.js'
import { TICKS_PER_BAR } from './transport.js'
import { PEAK_SET, PEAK_GENTLE, AUTO_MAX, peakFrom, peakBy, openShapes, addLayer, levelsOf, buildLevels, buildArrangement, buildFunctional, buildVoices } from './build.js'
import { bloomFor, applyBloom } from './blooms.js'
import { RECIPES, RECIPE_IDS, triggeredRecipe, completedRecipes, chooseRecipe, recipeFits, repertoireRecipe } from './recipes.js'

// The local musical director (design doc §4.2): form, motif memory, player
// intents, arrangement and realm transitions. Deterministic for a seed and a
// sequence of committed intents, which the replay log records.

export const INTENTS = ['foundation', 'texture', 'ornament']
// The dim being (docs/design-cards/sway-sweep-stillness.md): takes away the
// layer the player has built up most, for QUIET_PHRASES phrases.
export const RELEASE = 'release'
const QUIET_PHRASES = 4
const RECIPE_GAP = 3
// The composer's rules. A journey keeps the ones it was composed by, so that
// saved pieces and links replay the same notes. 1: three discovery recipes; 2: six.
export const RULES = 2
const INTENT_TRANSFORM = { foundation: 'harmonicRhythm', texture: 'reharmonize', ornament: 'diminution' }

// Composer idioms per realm (weights) and the idioms each intent favours. See
// src/music/idioms.js and docs/design-cards/composer-idioms.md.
const STYLES = {
  lumen: { tintinnabuli: 3, planing: 3, nocturne: 2, suspension: 2, chorale: 1, alberti: 1, liquidation: 1 },
  river: { additive: 3, ground: 3, planing: 2, canon: 2, alberti: 2, circleOfFifths: 1 },
  vault: { chorale: 3, canon: 3, suspension: 3, circleOfFifths: 2, liquidation: 2, nocturne: 1 },
  knot: { canon: 4, additive: 2, planing: 2, alberti: 2, tintinnabuli: 1 },
  abyss: { ground: 4, suspension: 3, tintinnabuli: 2, liquidation: 1 },
  weave: { canon: 4, additive: 4, circleOfFifths: 3, alberti: 1 },
  home: { chorale: 3, suspension: 3, planing: 2, nocturne: 2, tintinnabuli: 1 },
}
const INTENT_IDIOMS = { ornament: ['canon', 'alberti', 'additive', 'nocturne'], texture: ['chorale', 'planing', 'suspension'], foundation: ['ground', 'nocturne'] }
const SKELETON_SLOTS = { circleOfFifths: ['Dev', 'B'], liquidation: ['Dev', 'Aq'] }
const INTENT_DECAY_PHRASES = 8

// A turn ends in a rest (the connective phrase), where the way forks into gates
// (docs/design-cards/gates.md). TURN_MIN: no second fork sooner than this many
// phrases after the last; TURN_MAX: from here on a reprise is followed by a
// rest even if early travel has cut the cycle short.
const TURN_MIN = 9
const TURN_MAX = 12

const EXPOSITION = ['Aq', 'Aa', 'B', 'R']
// The turn (docs/design-cards/the-turn.md): the reprise belongs to the peak and the breath to the rest after it.
const BUILD_CYCLE = ['Aq~', 'Aa~', 'Dev', 'B~']
const CYCLE = ['Aq~', 'Aa~', 'Dev', 'B~', 'R~', 'C~']
const SLOT_ROLE = { Aq: 'question', Aa: 'answer', B: 'contrast', R: 'reprise', C: 'connective', Dev: 'development', T: 'transition' }
const SLOT_TENSION = {
  Aq: [0.2, 0.35, 0.3, 0.45], Aa: [0.3, 0.35, 0.3, 0.15], B: [0.4, 0.5, 0.6, 0.7], R: [0.45, 0.4, 0.3, 0.1],
  Dev: [0.5, 0.6, 0.7, 0.75], C: [0.1, 0.1, 0.1, 0.15], T: [0.3, 0.4, 0.55, 0.65],
}
const SLOT_ARR = {
  Aq: {}, Aa: {}, B: { arp: 1 }, Dev: { counter: 1, bass: 1 }, R: { pad: 1 }, C: { bass: -1, arp: -2, counter: -1 }, T: { arp: -1 },
}
const VARIATION_POOL = {
  Aq: ['diminution', 'sequence', 'inversion', 'displacement', 'register', 'reharmonize', 'augmentation'],
  Aa: ['diminution', 'reharmonize', 'register', 'displacement', 'breath'],
  B: ['diminution', 'displacement', 'register', 'reharmonize', 'sequence'],
  R: ['reharmonize', 'diminution', 'register'],
  Dev: ['inversion', 'displacement', 'diminution'],
  C: ['register', 'breath', 'reharmonize'],
}

function phraseSeed(seed, i) {
  let h = (seed ^ 0x9e3779b9) >>> 0
  h = Math.imul(h ^ (i + 0x7f4a7c15), 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return h >>> 0
}

function clamp(x, lo, hi) {
  return Math.max(lo, Math.min(hi, x))
}

// idioms: null = chosen by style; an array forces those idioms where applicable (showcase, tests).
// ensemble: 'orchestra' (default) or 'brass' (brass band).
// build: the rules of the turn (src/music/build.js): room for four layers, a peak, a rest.
// worlds: how many of FAMILY_ORDER the journey circles through; three unless asked, so older pieces replay exactly.
// rules: see RULES.
// atlas: ids of recipes discovered in earlier journeys (src/music/recipes.js).
export function createDirector({ seed = 1, family = 'lumen', autoTravel = true, movementPhrases = 10, idioms = null, ensemble = 'orchestra', atlas = [], recipe = null, pulse = 'straight', band = 'orchestra', dialect = 'romantic', build = false, rules = RULES, worlds = FIRST_WORLDS } = {}) {
  if (!FAMILIES[family]) throw new Error(`Unknown family ${family}`)
  if (!PULSES.includes(pulse)) pulse = 'straight'
  if (!BANDS.includes(band)) band = 'orchestra'
  if (!DIALECTS.includes(dialect)) dialect = 'romantic'
  const startAtlas = atlas.filter((id) => RECIPE_IDS.includes(id))
  return {
    options: { seed, family, autoTravel, movementPhrases, idioms, ensemble, recipe: RECIPE_IDS.includes(recipe) ? recipe : null, pulse, band, dialect, build: !!build, rules, worlds }, worlds, pulse, band, dialect, startAtlas, unlocked: startAtlas.slice(), recipeAt: {}, inputs: [], answer: false, swell: false,
    seed, autoTravel, movementPhrases, forcedIdioms: idioms, recentIdioms: [], ensemble, lastColourPhrase: -99, emotion: null, prevEmotion: null, lastLift: -99, lastTriumph: -99, mood: 0,
    familyId: family, phrasesInFamily: 0, visits: { [family]: 1 }, visitedOrder: [family], revisit: false,
    queue: EXPOSITION.slice(), lastSlot: null,
    phraseIndex: 0, startBar: 0, revision: 0,
    pending: null, levels: { foundation: 0, texture: 0, ornament: 0 }, quiet: { foundation: 0, texture: 0, ornament: 0 }, lastInputPhrase: 0,
    travelTarget: null,
    // The turn: the layers in the order they came, whether the player chose any,
    // whether the last phrase offered shapes, and the peak they are steering into.
    // mix: the levels at the last peak if the player chose them (what the gates answer).
    build: !!build, mix: null, layers: [], chose: false, asked: false, peak: false, wasPeak: false,
    // Gates: the turn so far, the offers of the last rest, the gate chosen (or
    // -1), how often each card was heard, the last phrase's cards and tempo feel.
    turnPhrases: 0, turns: 0, offers: null, gate: -1, heard: {}, was: null, tempo: PULSE_TEMPO[pulse],
    // Leaning (docs/design-cards/leaning.md): how the turn is being played, or null.
    manner: null,
    // Echoes: which half bars of phrase rideAt were ridden (a bit each), the last
    // phrase's melody, this turn's ridden lines and those of the turn before.
    ride: 0, rideAt: -1, melody: null, rides: [], echoes: [],
    prev: { voicing: null, bassPitch: null, counterPitch: null, lastLeadPitch: null, bpm: null },
    recent: {},
    log: [], diagnostics: [],
  }
}

// A pending intent can be replaced or cancelled until the next phrase is planned.
export function setIntent(d, intent) {
  if (intent !== RELEASE && !INTENTS.includes(intent)) throw new Error(`Unknown intent ${intent}`)
  d.pending = intent
}

// The layer the dim being would take: the one built up most (the lightest
// first on a tie), or null when the player has added nothing.
export function releaseTarget(d) {
  let top = null
  for (const k of ['ornament', 'texture', 'foundation']) if (d.levels[k] > 0 && (top === null || d.levels[k] > d.levels[top])) top = k
  return top
}

// The light of a full ring (src/game/world.js): true while the player steers into it.
export function setPeak(d, on) {
  d.peak = !!on
}

// mood in [-1, 1]: the player's recent success (src/game/flow.js). Read when
// the next phrase is planned.
export function setMood(d, mood) {
  // In hundredths, so that a shared piece needs one byte for it (src/game/share.js).
  d.mood = Math.round(clamp(Number(mood) || 0, -1, 1) * 100) / 100 + 0
}

// The player answered (3+ notes) in the current quiet bar; read, then cleared,
// when the next phrase is planned.
export function setAnswer(d) {
  d.answer = true
}

// The player holds the swell (reaching high or holding down); read when the
// next phrase is planned.
export function setSwell(d, on) {
  d.swell = !!on
}

// How the turn is being played, shares per manner (src/game/manner.js), or null
// for someone who hardly plays. It decides only what the next gates offer, so a
// saved journey needs just the card that was taken.
export function setManner(d, manner) {
  d.manner = manner
}

// The half bars of phrase `index` whose melody the player rode, a bit each.
export function setRide(d, index, bits) {
  d.rideAt = index
  d.ride = bits & RIDE_ALL
}

// The Pulse card (src/music/pulse.js) for the phrases planned from now on.
export function setPulse(d, pulse) {
  if (!PULSES.includes(pulse)) throw new Error(`Unknown pulse ${pulse}`)
  d.pulse = pulse
}

// The Band (src/music/band.js) and Colour (src/music/dialect.js) cards, likewise.
export function setBand(d, band) {
  if (!BANDS.includes(band)) throw new Error(`Unknown band ${band}`)
  d.band = band
}
export function setDialect(d, dialect) {
  if (!DIALECTS.includes(dialect)) throw new Error(`Unknown dialect ${dialect}`)
  d.dialect = dialect
}

// The gate the player is steering through (index into the last offers), or -1
// for none. Its card is taken when the next phrase is planned.
export function chooseGate(d, i) {
  d.gate = d.offers !== null && i >= 0 && i < d.offers.length ? i : -1
}

export function cancelIntent(d) {
  d.pending = null
}

export function requestTravel(d, familyId) {
  const next = familyId || nextFamily(d.familyId, d.worlds)
  if (!FAMILIES[next] || next === d.familyId) return false
  d.travelTarget = next
  return true
}

export function cancelTravel(d) {
  d.travelTarget = null
}

function skeletonFrom(fam, slot) {
  const p = fam.phrases[slot]
  return {
    bars: 4, tonicMidi: fam.tonicMidi, mode: fam.mode, bpm: fam.bpm,
    chords: p.chords.map((c) => ({ beat: 0, alt: 0, inv: 0, ...c })),
    lead: p.lead.map((n) => [n[0], n[1], n[2], n[3], n[4] || 0]),
    motif: p.motif,
    transforms: [],
  }
}

function pcToDegree(pc, tonicPc, mode) {
  for (let deg = 0; deg < 7; deg++) if (degreePc(tonicPc, mode, deg) === pc) return { deg, alt: 0 }
  for (let deg = 0; deg < 7; deg++) if (degreePc(tonicPc, mode, deg, 1) === pc) return { deg, alt: 1 }
  return { deg: 0, alt: 0 }
}

// Four-bar bridge: last tonic of the old realm, the new key's chord sharing the
// most tones with it, then the new key's dominant preparation. The new motif is
// foreshadowed by the counter-line (arranger quote).
function transitionSkeleton(from, to, prevLead) {
  const fromLast = from.phrases.R.chords[from.phrases.R.chords.length - 1]
  const fromRes = resolveChord(fromLast, mod(from.tonicMidi, 12), from.mode)
  const toPc = mod(to.tonicMidi, 12)
  let pivot = 3
  let best = -1
  for (const deg of [3, 1, 5, 2, 6, 4]) {
    const q = diatonicQuality(to.mode, deg, false)
    if (q === 'dim') continue
    const pcs = resolveChord({ deg, q }, toPc, to.mode).pcs
    const shared = pcs.filter((pc) => fromRes.pcs.includes(pc)).length
    if (shared > best) { best = shared; pivot = deg }
  }
  const pivotQ = diatonicQuality(to.mode, pivot, true)
  const pivotPcs = resolveChord({ deg: pivot, q: pivotQ }, toPc, to.mode).pcs
  const chords = [
    { bar: 0, beat: 0, res: fromRes },
    { bar: 1, beat: 0, deg: pivot, alt: 0, q: pivotQ, inv: 0 },
    { bar: 2, beat: 0, deg: 4, alt: 0, q: '7sus4', inv: 0 },
  ]
  if (to.mode === 'dorian') chords.push({ bar: 3, beat: 0, deg: 4, alt: 0, q: 'min7', inv: 0 }, { bar: 3, beat: 2, deg: 6, alt: 0, q: 'maj', inv: 0 })
  else chords.push({ bar: 3, beat: 0, deg: 4, alt: 0, q: 'dom7', inv: 0 })
  // Hold a tone common to the old tonic and the pivot, near the previous lead.
  const common = fromRes.pcs.filter((pc) => pivotPcs.includes(pc))
  const pcsForLead = common.length ? common : pivotPcs
  const target = prevLead == null ? 67 : clamp(prevLead, 60, 76)
  let bestPitch = null
  for (const pc of pcsForLead) {
    const p = target + ((mod(pc - target + 6, 12)) - 6)
    if (bestPitch === null || Math.abs(p - target) < Math.abs(bestPitch - target)) bestPitch = p
  }
  const { deg, alt } = pcToDegree(mod(bestPitch, 12), toPc, to.mode)
  const octave = Math.round((bestPitch - degreeToMidi(to.tonicMidi, to.mode, deg, alt)) / 12)
  return {
    bars: 4, tonicMidi: to.tonicMidi, mode: to.mode, bpm: Math.round((from.bpm + to.bpm) / 2),
    chords,
    lead: [[0, 3360, deg + 7 * octave, 58, alt]],
    motif: 'a',
    transforms: ['transition'],
  }
}

// The next slot under the rules of the turn.
function turnSlot(d) {
  if (d.wasPeak) return 'C~'
  if (d.peak && d.turnPhrases >= peakFrom(d.turns)) return 'R~'
  if (d.travelTarget || (d.autoTravel && d.lastSlot === 'C~' && d.phrasesInFamily >= d.movementPhrases)) return 'T'
  if (d.turnPhrases >= peakBy(d.turns)) return 'R~'
  return d.queue[0] || BUILD_CYCLE[0]
}

function arrangementFor(d, fam, slotBase, idx) {
  const delta = SLOT_ARR[slotBase] || {}
  const arr = {
    bass: clamp(fam.base.bass + (delta.bass || 0) + d.levels.foundation, 0, 3),
    pad: clamp(fam.base.pad + (delta.pad || 0) + d.levels.texture, 0, 2),
    arp: clamp(fam.base.arp + (delta.arp || 0) + d.levels.ornament, 0, 2),
    counter: clamp(fam.base.counter + (delta.counter || 0) + (d.levels.texture > 0 && d.levels.ornament > 0 ? 1 : 0), 0, 1),
  }
  if (slotBase === 'C') arr.counter = 0
  if (d.quiet.foundation > 0) arr.bass = 0
  if (d.quiet.texture > 0) { arr.pad = Math.min(arr.pad, 1); arr.counter = 0 }
  if (d.quiet.ornament > 0) arr.arp = 0
  // Restraint: never more than three prominent layers for long; breathe periodically.
  const prominent = (arr.bass >= 2 ? 1 : 0) + (arr.pad >= 2 ? 1 : 0) + (arr.arp >= 1 ? 1 : 0) + arr.counter
  if (prominent > 3 && idx % 5 === 4) arr.arp = Math.max(0, arr.arp - 1)
  return arr
}

function chooseVariations(d, slotBase, rng, exclude) {
  const pool = (VARIATION_POOL[slotBase] || []).filter((t) => !exclude.includes(t) && !(d.recent[slotBase] || []).includes(t))
  const count = rngNext(rng) < 0.65 ? 1 : 2
  const out = []
  const avail = pool.slice()
  while (out.length < count && avail.length) {
    const i = Math.floor(rngNext(rng) * avail.length) % avail.length
    out.push(avail.splice(i, 1)[0])
  }
  // Harmony follows melody: reharmonize last.
  out.sort((a, b) => (a === 'reharmonize') - (b === 'reharmonize'))
  return out
}

// sparse: 0 normal; 1 thin arrangement; 2 thin and no foreshadowing quote (transition retries).
// Brass-band colour inside the orchestra: rare, structural, tilted by the realm
// and the player's intents; never closer than three phrases apart.
const COLOUR_RULES = [
  { slots: ['T'], colour: 'fanfare', p: 0.7, minTier: 1 },
  { slots: ['R'], colour: 'chorale', p: 0.5, families: ['vault', 'lumen', 'abyss', 'home'] },
  { slots: ['C'], colour: 'chorale', p: 0.45, families: ['lumen', 'vault', 'home'] },
  { slots: ['Dev'], colour: 'low', p: 0.45, minTier: 2 },
  { slots: ['Aq', 'Aa', 'B'], colour: 'solo', p: 0.2, variationsOnly: true },
]
// The idioms that write an arpeggio of their own.
const FIGURE_IDIOMS = ['alberti', 'nocturne', 'additive']
const INTENT_COLOUR = { foundation: 'low', texture: 'chorale', ornament: 'solo' }

function chooseColour(d, fam, slot, slotBase, tension, idx, rng, intent) {
  if (d.ensemble === 'brass' || idx - d.lastColourPhrase < 3) return null
  const tier = tierFor(tension, slotBase)
  const favoured = new Set()
  for (const k of Object.keys(INTENT_COLOUR)) if (k === intent || d.levels[k] > 0) favoured.add(INTENT_COLOUR[k])
  for (const r of COLOUR_RULES) {
    if (!r.slots.includes(slotBase)) continue
    if (r.families && !r.families.includes(fam.id)) continue
    if (r.minTier && tier < r.minTier) continue
    if (r.variationsOnly && !slot.endsWith('~')) continue
    const p = Math.min(0.9, r.p * (favoured.has(r.colour) ? 1.6 : 1))
    if (rngNext(rng) < p) return r.colour
  }
  return null
}

// Picks at most one idiom per category and at most two per phrase. The first
// statement of a theme only takes accompaniment or voicing idioms.
function chooseIdioms(d, fam, slot, slotBase, rng, intent) {
  if (slot === 'T') return []
  const exposition = !slot.endsWith('~') && slotBase !== 'Dev'
  const allowed = (name) => {
    const cat = IDIOMS[name].category
    if (SKELETON_IDIOMS.includes(name)) return (SKELETON_SLOTS[name] || []).includes(slotBase) && !exposition
    return !exposition || cat === 'accomp' || cat === 'voicing'
  }
  // Forced (showcase): plan idioms everywhere; skeleton idioms still only in their slots.
  if (d.forcedIdioms) return d.forcedIdioms.filter((n) => !SKELETON_IDIOMS.includes(n) || allowed(n))
  if (exposition && rngNext(rng) < 0.5) return []
  const style = STYLES[fam.id] || {}
  const favoured = new Set()
  for (const k of Object.keys(INTENT_IDIOMS)) if (k === intent || d.levels[k] > 0) for (const n of INTENT_IDIOMS[k]) favoured.add(n)
  const pool = Object.keys(style).filter(allowed).map((name) => {
    let w = style[name] * (favoured.has(name) ? 3 : 1)
    if (d.recentIdioms.includes(name)) w *= 0.3
    return [name, w]
  })
  const count = exposition ? 1 : rngNext(rng) < 0.55 ? 1 : 2
  const out = []
  const cats = new Set()
  while (out.length < count && pool.length) {
    const total = pool.reduce((a, [, w]) => a + w, 0)
    let r = rngNext(rng) * total
    let i = 0
    while (i < pool.length - 1 && r >= pool[i][1]) r -= pool[i++][1]
    const [name] = pool.splice(i, 1)[0]
    const cat = IDIOMS[name].category
    if (cats.has(cat)) continue
    cats.add(cat)
    out.push(name)
  }
  return out
}

function buildPhrase(d, rng, idx, intent, fallbackSlot, sparse = 0) {
  let slot
  if (fallbackSlot) slot = fallbackSlot
  else if (d.build) {
    if (!d.queue.length) d.queue = BUILD_CYCLE.slice()
    slot = turnSlot(d)
  }
  else if (d.travelTarget || (d.autoTravel && d.phrasesInFamily >= d.movementPhrases && ['R', 'R~', 'C'].includes(d.lastSlot))) slot = 'T'
  else if (d.turnPhrases >= TURN_MAX && ['R', 'R~'].includes(d.lastSlot)) slot = 'C~'
  else {
    if (!d.queue.length) d.queue = CYCLE.slice()
    slot = d.queue[0]
  }
  const slotBase = slot.replace('~', '')
  // The peak of the turn: set off by the player, or gently by itself.
  const peak = d.build && slot === 'R~' ? (d.peak ? PEAK_SET : PEAK_GENTLE) : null
  // A discovery recipe: the one the player's acts complete, else (development
  // phrases) one from the repertoire, drawn from its own seeded stream.
  let recipe = null
  let discovered = false
  if (!fallbackSlot && !sparse) {
    const six = d.options.rules >= 2
    const fresh = (id) => idx - (d.recipeAt[id] ?? -99) >= RECIPE_GAP
    recipe = six
      ? chooseRecipe(completedRecipes(slotBase, intent, d.levels, d.answer, d.swell).filter((id) => fresh(id) && recipeFits(id, d.pulse)), d.unlocked, d.recipeAt)
      : triggeredRecipe(slotBase, intent, d.levels, d.answer, d.swell)
    // Return belongs to a reprise, so development phrases never take it from the repertoire.
    const repertoire = six ? d.unlocked.filter((id) => id !== 'return' && recipeFits(id, d.pulse)) : d.unlocked
    if (recipe) discovered = !d.unlocked.includes(recipe)
    else recipe = repertoireRecipe(slotBase, repertoire, rngNext(createRng(phraseSeed(d.seed, idx) ^ 0x5eed)))
    // Review aid (?recipe=): that recipe on every phrase that can take one.
    if (!recipe && d.options.recipe && slotBase !== 'T' && slotBase !== 'C') recipe = d.options.recipe
    // Restraint: the same recipe never within RECIPE_GAP phrases of its last use.
    else if (recipe && !fresh(recipe)) { recipe = null; discovered = false }
  }
  let fam = FAMILIES[d.familyId]
  let sk
  let quote = null
  let transition = null
  const forced = []
  if (slot === 'T') {
    const to = FAMILIES[d.travelTarget || nextFamily(d.familyId, d.worlds)]
    sk = transitionSkeleton(fam, to, d.prev.lastLeadPitch)
    quote = sparse >= 2 ? null : to.motifs.a
    transition = { nextIntent: 'arrive', worldCue: `${fam.realm}-to-${to.realm}` }
    fam = to
  } else {
    sk = skeletonFrom(fam, slotBase === 'Dev' ? 'Aq' : slotBase)
    if (!fallbackSlot) {
      if (slotBase === 'Dev') {
        applyTransform(sk, 'fragmentation', rng)
        const earlier = d.visitedOrder.filter((f) => f !== d.familyId)
        if (earlier.length && rngNext(rng) < 0.6) quote = FAMILIES[earlier[earlier.length - 1]].motifs.a
      }
      if (intent) forced.push(INTENT_TRANSFORM[intent])
      if (recipe && RECIPES[recipe].transform) forced.push(RECIPES[recipe].transform)
      if (slot === 'R~' && d.revisit) forced.push('reharmonize')
      const variations = peak ? [] : slot.endsWith('~') || slotBase === 'Dev' ? chooseVariations(d, slotBase, rng, forced) : []
      const color = d.levels.texture > 0
      // The theme returns note for note: only its harmony is new.
      const changes = recipe === 'return' ? ['newHarmony'] : [...new Set([...forced, ...variations])]
      for (const t of changes) applyTransform(sk, t, rng, { color })
      repairLead(sk)
    }
  }
  let idioms = fallbackSlot || sparse ? [] : chooseIdioms(d, fam, slot, slotBase, rng, intent)
  // Running figures belong to the player's second Ornament; a discovery may still bring its own.
  if (d.build && d.levels.ornament < 2) idioms = idioms.filter((n) => !FIGURE_IDIOMS.includes(n))
  if (recipe && RECIPES[recipe].idiom) {
    const name = RECIPES[recipe].idiom
    idioms = idioms.filter((n) => IDIOMS[n].category !== IDIOMS[name].category).concat(name)
  }
  for (const name of idioms) if (SKELETON_IDIOMS.includes(name)) applyTransform(sk, name, rng)
  // Film-music emotion: this phrase's emotion, the one expected next, and the
  // technique that bridges them (planned one phrase ahead so a riser can precede an arrival).
  let emotion = d.emotion || 'serene'
  let technique = null
  if (!fallbackSlot && !sparse) {
    // Triumph is the rare arrival: at least eight phrases apart (four while the
    // player is flowing), otherwise tension holds the build (wonder at rest).
    const gap = d.mood >= 0.7 ? 4 : 8
    const rare = (e, at) => (e === 'triumph' && at - d.lastTriumph < gap ? (d.mood >= 0.45 ? 'tension' : 'wonder') : e)
    const bend = (e, cur) => (slotBase === 'T' ? e : moodEmotion(e, cur, d.mood))
    emotion = rare(bend(targetEmotion(fam.id, slotBase, d.levels, intent, d.emotion, slot.endsWith('~') || slotBase === 'C'), d.emotion), idx)
    const after = slot === 'T' ? 'Aq' : (d.queue[0] === slot ? d.queue[1] : d.queue[0]) || CYCLE[0]
    const next = rare(slot === 'T' ? targetEmotion(fam.id, 'Aq', d.levels, null, emotion, false) : moodEmotion(targetEmotion(fam.id, after.replace('~', ''), d.levels, null, emotion, after.endsWith('~')), emotion, d.mood), idx + 1)
    technique = slot === 'T' ? null : techniqueFor(d.emotion, emotion, next, rng)
    // The mediant lift is a rare effect: never on a theme's first statement, at most once in six phrases.
    const firstStatement = !slot.endsWith('~') && slotBase !== 'Dev'
    if (technique === 'lift' && (firstStatement || idx - d.lastLift < 6)) technique = null
    if (peak) {
      emotion = peak === PEAK_SET ? 'triumph' : 'wonder'
      technique = peak === PEAK_SET ? 'hit' : null
    } else if (d.build) {
      // Triumph is kept for the peak, and nothing announces it falsely.
      if (emotion === 'triumph') emotion = 'tension'
      if (technique === 'riser' || technique === 'hit') technique = null
    }
    if (slot !== 'T') applyEmotionToSkeleton(sk, emotion, technique, fam.mode, rng)
  }
  const tension = shapeTension((SLOT_TENSION[slotBase] || SLOT_TENSION.C).map((t) => clamp(t + 0.08 * d.levels.foundation, 0, 1)), emotion, technique)
  const levels = d.build ? buildLevels(d.levels, peak) : d.levels
  let arr = d.build ? buildArrangement(levels, d.pulse, slotBase, recipe === 'counterpoint') : arrangementFor(d, fam, slotBase, idx)
  if (sparse) arr = { bass: Math.min(arr.bass, 1), pad: 1, arp: 0, counter: 0 }
  const { pulse, band, dialect } = d
  const prev = structuredClone(d.prev)
  const rctx = (r, p) => ({
    rng: r, prev: p, startBar: d.startBar, revision: d.revision,
    formRole: SLOT_ROLE[slotBase], motifId: `${fam.id}-${sk.motif || 'a'}`,
    tension, quote, transition,
    meta: { family: fam.id, slot, transforms: sk.transforms.slice(0, 8), intent: intent || 'none', key: `${sk.tonicMidi}-${sk.mode}`, emotion, technique: technique || 'none' },
  })
  let functional
  if (pulse === 'straight' && dialect === 'romantic') functional = realize(sk, fam, arr, rctx(rng, prev))
  else {
    // A pulse changes the arrangement and a dialect the chords, which would
    // shift every later random draw. So the main stream is advanced exactly as the straight phrase would
    // advance it (that realization is discarded), and the styled phrase is
    // realized from a copy of the stream: the same melody timing, and the same
    // choices for the rest of the journey whatever the style.
    const own = createRng(rng[0])
    realize(sk, fam, arr, rctx(rng, structuredClone(d.prev)))
    if (!d.build) arr = pulseArrangement(pulse, arr)
    sk = speak(sk, dialect)
    functional = realize(sk, fam, arr, rctx(own, prev))
  }
  const applied = idioms.filter((n) => SKELETON_IDIOMS.includes(n) && sk.transforms.includes(n))
  const ictx = { spans: chordSpans(sk), tonicMidi: sk.tonicMidi, mode: sk.mode, end: sk.bars * TICKS_PER_BAR }
  for (const name of idioms) if (!SKELETON_IDIOMS.includes(name) && !LATE_IDIOMS.includes(name) && applyPlanIdiom(functional, name, ictx)) applied.push(name)
  if (applied.length) functional.meta.transforms = sk.transforms.filter((t) => !applied.includes(t)).concat(applied).slice(-8)
  if (technique === 'pedal') applyPedal(functional)
  // A layer that was taken away stays away, whoever would write it.
  const gone = (t) => (t.role === 'bass' && d.quiet.foundation > 0) || (t.role === 'arp' && d.quiet.ornament > 0) || (t.role === 'counter' && d.quiet.texture > 0)
  if (functional.tracks.some(gone)) functional.tracks = functional.tracks.filter((t) => !gone(t))
  const lines = d.build && !sparse ? buildFunctional(functional, pulse, levels) : null
  if (pulse !== 'straight') pulseFunctional(functional, pulse)
  for (const name of idioms) {
    if (!LATE_IDIOMS.includes(name) || (name === 'echoes' && d.quiet.ornament > 0) || !applyPlanIdiom(functional, name, { ...ictx, held: technique === 'pedal' })) continue
    applied.push(name)
    functional.meta.transforms = functional.meta.transforms.concat(name).slice(-8)
  }
  const tempo = stepTempo(d.tempo, pulse)
  if (tempo !== 1) functional.bpm = Math.round(functional.bpm * tempo * 10) / 10
  const melody = functional.tracks.find((t) => t.role === 'lead')
  const line = melody ? { index: idx, tonicMidi: sk.tonicMidi, mode: sk.mode, notes: melody.notes.map((n) => n.slice()) } : null
  let colour = fallbackSlot || sparse ? null : chooseColour(d, fam, slot, slotBase, tension, idx, rng, intent)
  // An emotion can call for its own colour (melancholy solo, triumphant low brass).
  if (!colour && !fallbackSlot && !sparse && d.ensemble !== 'brass' && EMOTIONS[emotion].colour && idx - d.lastColourPhrase >= 3) colour = EMOTIONS[emotion].colour
  const plan = band === 'orchestra'
    ? orchestrate(functional, { familyId: fam.id, slotBase, arr, ensemble: d.ensemble, colour, technique })
    : bandArrange(functional, band, { slotBase, technique, pulse })
  if (lines) buildVoices(plan, lines, { levels, pulse, band, ensemble: d.ensemble, peak })
  const bloom = peak === PEAK_SET && lines && d.ensemble !== 'brass' ? bloomFor(d.levels, band) : null
  if (bloom) applyBloom(plan, bloom, lines)
  // A path ridden a turn ago returns, far away (before the pulse, so it moves in the new style).
  const echo = slotBase === 'Dev' && !fallbackSlot && !sparse && d.echoes.length > 0 && d.quiet.texture === 0 && technique !== 'drop' && line !== null && addEcho(plan, d.echoes[0], line.notes, d.ensemble === 'brass' ? 'brass' : band) ? d.echoes[0].index : null
  const arrive = d.was === null ? null : CARD_KINDS.find((k) => d.was[k] !== d[k]) || null
  if (arrive !== null && d.was.band !== band) handOver(plan, functional, d.was.band)
  // The pulse draws from its own stream, so 'straight' leaves every other draw as it was.
  if (pulse !== 'straight') pulseFinish(plan, pulse, { rng: createRng(phraseSeed(d.seed, idx) ^ 0x9015e), slotBase, technique, tension, arrive: arrive !== null && d.was.pulse !== pulse, thin: d.quiet.foundation > 0 || (d.build && levels.foundation === 0) })
  if (d.ensemble !== 'brass') strikeFinish(plan, band, { technique, slotBase, arrive: arrive !== null })
  // A recipe counts only where its technique actually changed the phrase.
  if (recipe) {
    const r = RECIPES[recipe]
    let took = r.idiom ? applied.includes(r.idiom) : sk.transforms.includes(r.transform)
    // A phrase whose band drops out has no harp to echo.
    if (recipe === 'echoes' && !plan.tracks.some((t) => t.role === 'arp')) took = false
    if (!took) { recipe = null; discovered = false }
  }
  return { slot, slotBase, fam, sk, plan, prev, arr, idioms: applied, colour, emotion, technique, recipe, discovered, pulse, band, dialect, tempo, arrive, peak, bloom, line, echo }
}

// Plans, validates and compiles the next phrase. Commits any pending intent.
export function nextCompiled(d) {
  const idx = d.phraseIndex
  if (d.gate >= 0) d[d.offers[d.gate].kind] = d.offers[d.gate].value
  d.gate = -1
  d.offers = null
  const ride = d.rideAt === idx - 1 ? d.ride : 0
  const path = ride && d.melody ? ridden(d.melody, ride) : null
  if (path) d.rides.push(path)
  // Every input the plan depends on, for saving and replaying the journey.
  d.inputs.push({ pending: d.pending, travel: d.travelTarget, mood: d.mood, answer: d.answer, swell: d.swell, pulse: d.pulse, band: d.band, dialect: d.dialect, ...(d.build ? { peak: d.peak } : {}), ...(ride ? { ride } : {}) })
  let intent = null
  let released = null
  let dropped = null
  let auto = null
  if (d.build && turnSlot(d) === 'C~') {
    // The rest: the layers fall away.
    d.layers = []
    d.chose = false
    d.pending = null
    d.asked = false
    d.levels = levelsOf(d.layers)
  }
  if (d.pending === RELEASE) {
    d.pending = null
    released = releaseTarget(d) || 'ornament'
    d.levels[released] = 0
    if (d.build) { d.layers = d.layers.filter((l) => l.kind !== released); d.chose = true }
    d.quiet[released] = QUIET_PHRASES
    d.lastInputPhrase = idx
  } else if (d.pending) {
    intent = d.pending
    d.pending = null
    d.quiet[intent] = 0
    if (d.build) {
      d.chose = true
      dropped = addLayer(d.layers, intent)
      d.levels = levelsOf(d.layers)
    } else d.levels[intent] = Math.min(2, d.levels[intent] + 1)
    d.lastInputPhrase = idx
  } else if (d.build) {
    // Nobody has chosen in this turn: the composer adds a layer or two.
    const open = openShapes(d.layers, INTENTS)
    if (d.asked && !d.chose && d.layers.length < AUTO_MAX) {
      auto = open[Math.floor(rngNext(createRng(phraseSeed(d.seed, idx) ^ 0xa070)) * open.length) % open.length]
      addLayer(d.layers, auto, true)
      d.levels = levelsOf(d.layers)
    }
  } else if (idx - d.lastInputPhrase >= INTENT_DECAY_PHRASES) {
    const top = INTENTS.reduce((a, b) => (d.levels[b] > d.levels[a] ? b : a))
    if (d.levels[top] > 0) d.levels[top]--
    d.lastInputPhrase = idx
  }

  const vctx = (fam) => ({
    revision: d.revision, startBar: d.startBar,
    previous: { lastLeadPitch: d.prev.lastLeadPitch, bpm: d.prev.bpm },
    motifContours: [contourOf(fam.motifs.a)],
  })

  let built = buildPhrase(d, createRng(phraseSeed(d.seed, idx)), idx, intent, null)
  let result = validatePhrase(built.plan, vctx(built.fam))
  if (!result.ok) {
    d.diagnostics.push({ phrase: idx, slot: built.slot, errors: result.errors.slice(0, 5) })
    if (built.slot === 'T') {
      for (const sparse of [1, 2]) {
        built = buildPhrase(d, createRng(phraseSeed(d.seed, idx) ^ sparse), idx, intent, null, sparse)
        result = validatePhrase(built.plan, vctx(built.fam))
        if (result.ok) break
      }
    }
    const fallback = built.slot === 'T' ? null : built.slotBase === 'Dev' ? 'Aq' : built.slotBase
    if (fallback && !result.ok) {
      built = { ...buildPhrase(d, createRng(phraseSeed(d.seed, idx) ^ 1), idx, null, fallback), slot: built.slot }
      result = validatePhrase(built.plan, vctx(built.fam))
    }
    if (!result.ok) throw new Error(`Phrase ${idx} (${built.slot}) failed validation: ${result.errors.join('; ')}`)
  }

  // Commit.
  const { slot, fam } = built
  if (slot === 'T') {
    const to = fam.id
    d.familyId = to
    d.visits[to] = (d.visits[to] || 0) + 1
    d.revisit = d.visits[to] > 1
    d.visitedOrder.push(to)
    d.phrasesInFamily = 0
    d.queue = d.revisit ? (d.build ? BUILD_CYCLE : CYCLE).slice() : EXPOSITION.slice()
    d.travelTarget = null
  } else {
    if (d.queue[0] === slot) d.queue.shift()
    if (d.build && slot === 'C~') d.queue = BUILD_CYCLE.slice()
    d.phrasesInFamily++
    const base = built.slotBase
    d.recent[base] = (d.recent[base] || []).concat(built.sk.transforms.filter((t) => t !== 'fragmentation')).slice(-3)
  }
  d.prev = built.prev
  d.prev.bpm = result.plan.bpm
  d.lastSlot = slot
  const compiled = compilePhrase(result.plan)
  compiled.info = {
    index: idx, family: fam.id, realm: fam.realm, slot, intent, transforms: built.sk.transforms.slice(),
    arrangement: built.arr, chords: result.plan.chords.map((c) => c.symbol), warnings: result.warnings, repairs: result.repairs,
    idioms: built.idioms || [],
    colour: built.colour || null,
    emotion: built.emotion || null,
    technique: built.technique || null,
    recipe: built.recipe || null,
    pulse: built.pulse,
    band: built.band,
    dialect: built.dialect,
    discovered: !!built.discovered,
    released, // the layer a dim being took away with this phrase, or null
    arrive: built.arrive, // the kind of card that is new with this phrase, or null
    peak: built.peak, // the peak of the turn: set off by the player, come by itself, or null
    bloom: built.bloom, // what the peak became (src/music/blooms.js), or null
    layers: d.build ? d.layers.map((l) => l.kind) : null, // the band so far, in order
    dropped, // the layer that made room for a new one, or null
    auto, // the layer the composer added, or null
    echo: built.echo, // the phrase whose ridden path returns in this one, or null
    gates: null, // what the gates offer at the end of this phrase
  }
  d.was = { pulse: built.pulse, band: built.band, dialect: built.dialect }
  d.tempo = built.tempo
  d.melody = built.line
  if (built.echo !== null) d.echoes.shift()
  for (const k of CARD_KINDS) d.heard[d.was[k]] = (d.heard[d.was[k]] || 0) + 1
  if (d.build) {
    // What comes at the end of this phrase: shapes every second phrase, and
    // the light once the turn is long enough and the ring is full.
    const quiet = built.slotBase === 'C' || built.peak !== null
    const shapes = !quiet && d.turnPhrases % 2 === 0 ? openShapes(d.layers, INTENTS) : null
    compiled.info.ask = { shapes, peak: !quiet && d.turnPhrases + 1 >= peakFrom(d.turns) }
    compiled.info.ready = quiet || d.ensemble === 'brass' ? null : bloomFor(d.levels, d.band) // what a peak would become now
    if (built.peak !== null) d.mix = d.chose ? { ...d.levels } : null
    d.asked = shapes !== null
    d.wasPeak = built.peak !== null
    d.peak = false
  }
  if (built.slotBase === 'C' && (d.build || d.turnPhrases >= TURN_MIN)) {
    d.offers = gateOffers(d.was, d.heard, d.turns === 0 ? 2 : 3, createRng(phraseSeed(d.seed, idx) ^ 0x6a7e))
    if (d.manner) d.offers = leanOffers(d.offers, d.was, d.heard, d.manner, d.build ? d.mix : null)
    else if (d.build && d.mix) d.offers = fitOffers(d.offers, d.was, d.mix)
    d.echoes = bestRidden(d.rides)
    d.rides = []
    compiled.info.gates = d.offers
    d.turns++
    d.turnPhrases = 0
  } else d.turnPhrases++
  for (const k of INTENTS) if (d.quiet[k] > 0) d.quiet[k]--
  if (built.discovered) d.unlocked.push(built.recipe)
  if (built.recipe) d.recipeAt[built.recipe] = idx
  d.answer = false
  d.prevEmotion = d.emotion
  if (built.technique === 'lift') d.lastLift = idx
  if (built.emotion === 'triumph') d.lastTriumph = idx
  d.emotion = built.emotion || d.emotion
  if (built.colour) d.lastColourPhrase = idx
  d.recentIdioms = (built.idioms || []).concat(d.recentIdioms).slice(0, 3)
  d.log.push({ phrase: idx, startBar: d.startBar, family: fam.id, slot, intent, transforms: built.sk.transforms.slice(), idioms: built.idioms || [] })
  d.startBar += result.plan.bars
  d.revision++
  d.phraseIndex++
  return compiled
}

// What the player would hear if nothing changes: used to preview a pending choice.
export function describeNext(d) {
  const slot = d.travelTarget ? 'T' : d.queue[0] || 'Aq~'
  return { family: d.familyId, slot, pending: d.pending, levels: { ...d.levels } }
}

// Scale-constrained random baseline for listening comparisons (design doc §14 rubric).
export function createBaselineDirector({ seed = 1, family = 'lumen', ensemble = 'orchestra' } = {}) {
  return { baseline: true, seed, ensemble, familyId: family, phraseIndex: 0, startBar: 0, revision: 0, prev: { voicing: null, bassPitch: null, counterPitch: null, lastLeadPitch: null }, log: [], diagnostics: [] }
}

export function nextBaselineCompiled(d) {
  const fam = FAMILIES[d.familyId]
  const rng = createRng(phraseSeed(d.seed ^ 0x5bd1e995, d.phraseIndex))
  const chords = []
  for (let bar = 0; bar < 4; bar++) {
    const deg = Math.floor(rngNext(rng) * 7)
    chords.push({ bar, beat: 0, deg, alt: 0, q: diatonicQuality(fam.mode, deg, false), inv: 0 })
  }
  const lead = []
  for (let t = 0; t < 4 * TICKS_PER_BAR;) {
    const dur = [240, 480, 480, 720, 960][Math.floor(rngNext(rng) * 5)]
    lead.push([t, Math.min(dur, 4 * TICKS_PER_BAR - t), Math.floor(rngNext(rng) * 10), 60 + Math.floor(rngNext(rng) * 20), 0])
    t += dur
  }
  const sk = { bars: 4, tonicMidi: fam.tonicMidi, mode: fam.mode, bpm: fam.bpm, chords, lead, transforms: [] }
  const plan = realize(sk, fam, { bass: 1, pad: 1, arp: 0, counter: 0 }, {
    rng, prev: d.prev, startBar: d.startBar, revision: d.revision, formRole: 'variation', motifId: 'baseline',
    tension: [0.3, 0.3, 0.3, 0.3], quote: null, transition: null, meta: { family: fam.id, slot: 'baseline', transforms: [], intent: 'none', key: 'baseline' },
  })
  const compiled = compilePhrase(orchestrate(plan, { familyId: fam.id, slotBase: 'baseline', arr: { bass: 1 }, ensemble: d.ensemble }))
  compiled.info = { index: d.phraseIndex, family: fam.id, realm: fam.realm, slot: 'baseline', intent: null, transforms: [], arrangement: null, chords: plan.chords.map((c) => c.symbol), warnings: [], repairs: [] }
  d.startBar += 4
  d.revision++
  d.phraseIndex++
  return compiled
}

// Save and replay (design doc §9 "Save the art"): the seed, options, the atlas
// at the start and every phrase's inputs reproduce the same symbolic score.
export const JOURNEY_VERSION = 1
export const JOURNEY_MAX_PHRASES = 400
export function saveJourney(d) {
  const { seed, family, autoTravel, movementPhrases, idioms, ensemble, recipe, pulse, band, dialect, build, rules, worlds } = d.options
  return {
    v: JOURNEY_VERSION, seed, family, autoTravel, movementPhrases, idioms, ensemble, recipe, pulse, band, dialect, build,
    // Journeys from before there were six recipes have no rules: they replay by the first.
    ...(rules > 1 ? { rules } : {}),
    ...(worlds !== FIRST_WORLDS ? { worlds } : {}),
    atlas: d.startAtlas.slice(),
    inputs: d.inputs.slice(-JOURNEY_MAX_PHRASES).map((x) => ({ ...x })),
    // Kept whole only while it fits; a trimmed journey cannot replay from the start.
    complete: d.inputs.length <= JOURNEY_MAX_PHRASES,
  }
}

// Checks a saved journey (for example parsed from storage or an import) and
// returns an error string, or null when it can be replayed.
export function journeyError(j) {
  if (!j || typeof j !== 'object' || j.v !== JOURNEY_VERSION) return 'version'
  if (!Number.isInteger(j.seed) || !FAMILIES[j.family]) return 'seed or family'
  if (typeof j.autoTravel !== 'boolean' || !Number.isInteger(j.movementPhrases) || j.movementPhrases < 1 || !['orchestra', 'brass'].includes(j.ensemble)) return 'options'
  if (j.worlds !== undefined && j.worlds !== FIRST_WORLDS && j.worlds !== FAMILY_ORDER.length) return 'worlds'
  if (j.rules !== undefined && !(Number.isInteger(j.rules) && j.rules >= 1 && j.rules <= RULES)) return 'rules'
  if (j.recipe !== null && !RECIPE_IDS.includes(j.recipe)) return 'recipe'
  if (j.idioms !== null && (!Array.isArray(j.idioms) || j.idioms.some((n) => !IDIOMS[n]))) return 'idioms'
  if (!Array.isArray(j.inputs) || j.inputs.length > JOURNEY_MAX_PHRASES || !j.complete) return 'inputs'
  if (!Array.isArray(j.atlas) || j.atlas.some((id) => !RECIPE_IDS.includes(id))) return 'atlas'
  for (const x of j.inputs) {
    if (!x || (x.pending !== null && x.pending !== RELEASE && !INTENTS.includes(x.pending))) return 'intent'
    if (x.travel !== null && !FAMILIES[x.travel]) return 'travel'
    if (typeof x.mood !== 'number' || !(Math.abs(x.mood) <= 1)) return 'mood'
    if (x.peak !== undefined && typeof x.peak !== 'boolean') return 'peak'
    if (x.ride !== undefined && !(Number.isInteger(x.ride) && x.ride > 0 && x.ride <= RIDE_ALL)) return 'ride'
    if (typeof x.answer !== 'boolean' || typeof x.swell !== 'boolean') return 'flags'
    // Journeys saved before the style cards existed have none: they replay as the plain game.
    if (x.pulse !== undefined && !PULSES.includes(x.pulse)) return 'pulse'
    if (x.band !== undefined && !BANDS.includes(x.band)) return 'band'
    if (x.dialect !== undefined && !DIALECTS.includes(x.dialect)) return 'dialect'
  }
  return null
}

// Rebuilds the journey phrase by phrase; returns the compiled phrases.
export function replayJourney(j) {
  const err = journeyError(j)
  if (err) throw new Error(`Journey cannot be replayed: ${err}`)
  const d = createDirector({ seed: j.seed, family: j.family, autoTravel: j.autoTravel, movementPhrases: j.movementPhrases, idioms: j.idioms, ensemble: j.ensemble, atlas: j.atlas, recipe: j.recipe, pulse: j.pulse, band: j.band, dialect: j.dialect, build: j.build === true, rules: j.rules || 1, worlds: j.worlds })
  const out = []
  for (const x of j.inputs) {
    d.pending = x.pending
    d.travelTarget = x.travel
    d.mood = x.mood
    d.answer = x.answer
    d.swell = x.swell
    d.pulse = x.pulse || 'straight'
    d.band = x.band || 'orchestra'
    d.dialect = x.dialect || 'romantic'
    d.peak = x.peak === true
    setRide(d, d.phraseIndex - 1, x.ride || 0) // journeys saved before the echoes have none, and get none
    out.push(nextCompiled(d))
  }
  return out
}

// Listening to a finished piece: phrases `from` to `to` of a saved journey, over
// and over. Nothing can be chosen, so nothing is asked.
export function createReplayDirector(journey, from, to) {
  const phrases = replayJourney({ ...journey, inputs: journey.inputs.slice(0, to + 1) }).slice(from)
  for (const c of phrases) c.info.discovered = false // found once already, and perhaps by someone else
  for (const c of phrases) if (c.info.ask) Object.assign(c.info, { gates: null, ready: null, ask: { shapes: null, peak: false } })
  return { baseline: true, replay: phrases, at: 0, log: [], diagnostics: [] }
}

export function nextFrom(d) {
  if (d.replay) return d.replay[d.at++ % d.replay.length]
  return d.baseline ? nextBaselineCompiled(d) : nextCompiled(d)
}
