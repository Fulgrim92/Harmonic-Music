import { createDirector, createBaselineDirector, nextFrom, setIntent, cancelIntent, requestTravel, cancelTravel, setMood, setAnswer, setSwell, setPeak, setManner, setRide, setPulse, setBand, setDialect, chooseGate, releaseTarget, saveJourney, replayJourney, createReplayDirector, INTENTS, RELEASE } from './music/director.js'
import { PULSES } from './music/pulse.js'
import { BANDS, PLAYER_VOICES } from './music/band.js'
import { DIALECTS } from './music/dialect.js'
import { leakBeat, LEAK_MAX, styleTitle, arrivalLine } from './music/gates.js'
import { swayBeat, sweepRun, dialChord, breakdown, pickup, PLAY_MAX } from './music/plays.js'
import { BREATH_ROLES, breathLevel, addLayer, levelsOf } from './music/build.js'
import { BLOOMS, BLOOM_IDS, BLOOM_PAIRS, BLOOM_KINDS, parseBlooms } from './music/blooms.js'
import { makePiece, addPiece, parsePieces, pieceTitle } from './game/pieces.js'
import { drawAtlas } from './game/atlas.js'
import { parseWorlds, drawWorlds } from './game/worlds.js'
import { createManner, updateManner } from './game/manner.js'
import { SHARE_KEY, encodePiece, decodePiece, scorePrint } from './game/share.js'
import { exportAudio } from './audio/export.js'
import { RECIPES, RECIPE_IDS, parseAtlas, atlasJson } from './music/recipes.js'
import { harmonyVoices, paceFor, responsePitch, echoPitch, flourishNotes, FLOURISH_PATCH_NAMES } from './game/flow.js'
import { createScheduler, scheduleUntil, soundingAt, soundingInto } from './music/scheduler.js'
import { chordAt } from './music/score.js'
import { KIND_GATE, createWorld, updateWorld, writeInstances, unproject, ACTION_STRIDE, ACTION_INTENT, ACTION_CANCEL, ACTION_TRAVEL, ACTION_CANCEL_TRAVEL, ACTION_HARMONY, ACTION_PREVIEW, ACTION_CHOSEN, ACTION_SECTION, ACTION_CUE, ACTION_RESPONSE, ACTION_ECHO, ACTION_MILESTONE, ACTION_PICK, ACTION_LEAK, ACTION_SWAY, ACTION_SWEEP, ACTION_STILL, ACTION_RETURN, ACTION_PEAK, ACTION_DIAL, KIND_DIM, KIND_LIGHT, KIND_INTENT, KIND_FOUNDATION, KIND_TEXTURE, KIND_ORNAMENT } from './game/world.js'
import { createRenderer, drawFrame, MAX_SPRITES, SPRITE_FLOATS, MAX_SCENERY, GRADE_FLOATS, MAX_STARS } from './gpu/renderer.js'
import { SKY_FLOATS, STYLE_AT } from './gpu/common.js'
import { LOOKS, graceColour } from './game/looks.js'
import { createScenery, updateScenery, writeScenery, SCN_FLOATS, REALMS } from './game/scenery.js'
import { createGfx, updateGfx, gfxRung, GFX_RUNGS, GFX_PHONE } from './game/quality.js'
import { createPacer, paceFrame } from './game/pacer.js'
import { createBench, updateBench, benchOff, benchFull, benchAuto, benchLines, parseOff, OFF_NAMES, OFF_SCENERY, OFF_STARS, OFF_BEINGS, OFF_GRADE, OFF_MIRROR, OFF_SMOOTH, OFF_STYLE } from './game/bench.js'
import { createAwakening, updateAwakening, awakeStage, AWAKE_STAGES } from './game/awakening.js'
import { createStyleView, updateStyleView } from './game/styleview.js'
import { createStarfield, updateStarfield, writeStars } from './game/starfield.js'
import { createSynesthesia, updateSynesthesia } from './game/synesthesia.js'
import { createTutorial, updateTutorial, announce, explainRoom, explainFit, KNOWN_ALL } from './game/tutorial.js'
import { createTilt, tiltEvent, updateTilt, leanOf, LEAN_LOW, LEAN_HIGH, lowGain, highGain } from './game/tilt.js'
import { createCues, updateCues } from './game/cues.js'
import { createPerformance, updatePerformance, writePerformance } from './game/performance.js'
import { FAMILIES, FAMILY_ORDER, nextFamily } from './music/families.js'
import { nearestPcPitch } from './music/theory.js'
import { EVENT_STRIDE, ROLES, PATCHES, ARTICULATIONS, CONTROL_PLAYER, CONTROL_PRESENCE, PAUSE_FADE_TAU, PAUSE_FADE_MS } from './shared/ids.js'
import { exportSmf, createLiveMidi, liveMidiEvent } from './music/midi.js'
import { loadSamplePack } from './audio/sample-loader.js'
import { smithInstall } from './audio/smith.js'

// Browser shell. The player steers a point of light through the world
// (src/game/world.js): musical beings fly in before each phrase boundary and
// are chosen by steering into them; the melody streams past as motes that add
// harmony when touched; height and holding shape live dynamics. The audition
// panel exposes the music without the scene. WORKLET_SOURCE is injected by the build.

const PARAMS = new URLSearchParams(location.search)
const SEED = Number(PARAMS.get('seed')) || 1
// Where the journey begins: ?family=, or a light touched on the start screen (src/game/worlds.js).
let startFamily = FAMILIES[PARAMS.get('family')] ? PARAMS.get('family') : 'lumen'
const BASELINE = PARAMS.get('baseline') === '1'
const ENSEMBLE = PARAMS.get('ensemble') === 'brass' ? 'brass' : 'orchestra'
// The style cards (docs/design-cards/infinite-score.md). Gates change them in play;
// a journey can also start with any of them (?pulse=, ?band=, ?colour=) or in the Audition panel, where they change with the next phrase.
let pulseNow = PULSES.includes(PARAMS.get('pulse')) ? PARAMS.get('pulse') : 'straight'
let bandNow = BANDS.includes(PARAMS.get('band')) ? PARAMS.get('band') : 'orchestra'
let dialectNow = DIALECTS.includes(PARAMS.get('colour')) ? PARAMS.get('colour') : 'romantic'
const LOOKAHEAD_SECONDS = 0.2
const TOPUP_MS = 25
const START_DELAY_SECONDS = 0.15
const BATCH_CAP = 256
const ONSET_RING = 128
const FRAME_RING = 240
const LONG_FRAME_MS = 25
const MAX_DPR = 2
const UI_INTERVAL_MS = 250
const ROLE_LEAD = ROLES.indexOf('lead')
const ROLE_ACCENT = ROLES.indexOf('accent')
const ROLE_ARP = ROLES.indexOf('arp')
const INTENT_LABEL = { foundation: 'Foundation', texture: 'Texture', ornament: 'Ornament' }
// Immediate acknowledgement per intent: [patch, register target, velocity, seconds].
const ACCENT = { foundation: [PATCHES.indexOf('timpani'), 47, 88, 0.8], texture: [PATCHES.indexOf('harp'), 67, 82, 0.8], ornament: [PATCHES.indexOf('celesta'), 84, 80, 0.6] }
const ART_MARCATO = ARTICULATIONS.indexOf('marcato')
const ART_LEGATO = ARTICULATIONS.indexOf('legato')
// The gliding harmony: violins, then violas and the choir as the streak grows.
// Which instruments depends on the Band that is sounding.
const PLAYER_PATCHES = Object.fromEntries(BANDS.map((b) => [b, { glide: PLAYER_VOICES[b].glide.map((n) => PATCHES.indexOf(n)), answer: PATCHES.indexOf(PLAYER_VOICES[b].answer), echo: PATCHES.indexOf(PLAYER_VOICES[b].echo) }]))
const voiceBuf = new Float32Array(6) // harmony voices of a catch: [pitch, velocity] x 3
const flourishBuf = new Float32Array(24) // milestone flourish: [offset s, pitch, velocity] x up to 8
const FLOURISH_PATCHES = FLOURISH_PATCH_NAMES.map((n) => PATCHES.indexOf(n))
const PATCH_TIMPANI = PATCHES.indexOf('timpani')
// Cue accents: the register each waiting section speaks in.
const CUE_CENTRE = { counter: 72, arp: 67, inner: 60, perc: 45 }
const MAX_KEPT_PLANS = 2000

const $ = (id) => document.getElementById(id)
const ui = {
  canvas: $('view'), overlay: $('overlay'), start: $('start'), note: $('note'), update: $('update'), relearn: $('relearn'), pieces: $('pieces'), tilt: $('tilt'), version: $('version'),
  worlds: $('worlds'), pause: $('pause'), atlas: $('atlas'), auditionToggle: $('audition-toggle'), diagToggle: $('diag-toggle'),
  conductor: $('conductor'), travel: $('travel'), now: $('now'),
  audition: $('audition'), auditionInfo: $('audition-info'), mutes: $('mutes'), families: $('families'),
  midiDownload: $('midi-download'), midiLive: $('midi-live'), midiPort: $('midi-port'), synthOn: $('synth-on'), economy: $('economy'), recorded: $('recorded'), ensemble: $('ensemble'), pulse: $('pulse'), band: $('band'), colour: $('colour'),
  seed: $('seed'), restart: $('restart'), baseline: $('baseline'), hideScene: $('hide-scene'),
  panel: $('diag-panel'), diag: $('diag'), copy: $('copy'), hint: $('hint'),
}
const intentButtons = {}
for (const intent of INTENTS) intentButtons[intent] = $(`intent-${intent}`)

const caps = {
  secure: window.isSecureContext,
  webgpu: 'gpu' in navigator,
  worklet: typeof AudioWorkletNode !== 'undefined',
  adapter: null, adapterInfo: '', features: '', maxTex: 0, gpuError: '',
  audioError: '',
}

// Preallocated state touched every frame.
const onsetTime = new Float64Array(ONSET_RING).fill(-1e9)
const onsetWeight = new Float32Array(ONSET_RING)
let onsetHead = 0
const frameMs = new Float32Array(FRAME_RING)
const frameSorted = new Float32Array(FRAME_RING)
let frameHead = 0
let frameFilled = 0
let longFrames = 0
let lastFrameT = 0

let audio = null
let gpu = null
let audioStats = null
let sceneHidden = PARAMS.get('audition') === '1'
let shownPhrase = -1
const sampleStatus = { state: 'idle', loaded: 0, total: 0 }
const accentBatch = new Float64Array(EVENT_STRIDE)
const leakBatch = new Float64Array(LEAK_MAX * EVENT_STRIDE)
const playBatch = new Float64Array(PLAY_MAX * EVENT_STRIDE)

// ---------- WebGPU and the world ----------

// Emotion tint on the glow: [brightness, r, g, b] multipliers (film emotion system).
const EMOTION_TINT = {
  serene: [1, 1, 1, 1], wonder: [1.3, 1, 1.05, 1.15], mystery: [0.7, 0.8, 0.95, 1.1],
  tension: [1.1, 1.25, 0.82, 0.75], triumph: [1.6, 1.2, 1.05, 0.8], melancholy: [0.55, 0.85, 0.9, 1.05],
}
const look = Float32Array.from(LOOKS[startFamily])
const lookTarget = Float32Array.from(LOOKS[startFamily])
const skyData = new Float32Array(SKY_FLOATS)
// Graphics rung: automatic from measured frames, starting where this device
// ended last time (a touch device one below the top), or ?gfx=0|1|2. The bench
// always measures the same rung.
const GFX_KEY = 'qualia.gfxRung'
const gfx = createGfx({ fixed: PARAMS.has('gfx') ? Number(PARAMS.get('gfx')) : -1, start: PARAMS.get('bench') === '1' ? GFX_PHONE : loadGfxRung() })
// Feature switches (?off=field,place,scenery,stars,beings,grade,mirror,smooth,style) and the
// feature benchmark (?bench=1), design card docs/design-cards/lean-colour.md.
const OFF_FIXED = parseOff(PARAMS.get('off'))
const bench = PARAMS.get('bench') === '1' ? createBench() : null
// About 60 pictures a second also on faster screens; ?fps=max draws every refresh.
const pacer = createPacer({ off: PARAMS.get('fps') === 'max' || bench !== null })
let gpuSeq = 0
let scriptMs = 0 // the last frame's own script time, measured for the bench only
let leanNow = 0
let peakNow = 0
// How the sounding style looks; ?calm=1 or the system's reduced motion setting calms it.
const styleView = createStyleView({ calm: PARAMS.get('calm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches })
let menuNow = 1 // the menu shows the world awake; it falls asleep when play begins
const sceneryInst = new Float32Array(MAX_SCENERY * SCN_FLOATS)
// Realm places: travels with the frame clock, reads the phrase that is heard.
const scenery = createScenery({ seed: SEED, sampleRate: 1000, growth: PARAMS.has('grow') ? Number(PARAMS.get('grow')) : -1 })
scenery.start = REALMS.indexOf(FAMILIES[startFamily].realm)
let sceneryMs = 0
const SCENERY_ON = PARAMS.get('scenery') !== '0'
// Score-driven cues (film techniques and emotions) on the realm colours and the grade pass.
const cues = createCues()
const gradeData = new Float32Array(GRADE_FLOATS)
const graded = new Float32Array(9) // top, glow, ground after hue, light and warmth
const GOLD = [1.0, 0.78, 0.45]
// Review aid: ?cue=riser|hit|drop|lift|pedal|amen applies that technique's visuals to every phrase.
const CUE_FORCE = PARAMS.get('cue')
// Landmarks: the current realm's, plus the next realm's rising as a journey nears.
const landmarks = new Float32Array(REALMS.length)
const landmarkTarget = new Float32Array(REALMS.length)
// The tutorial is the first turn of play; it runs once unless ?tutorial=1.
const TUTORIAL_KEY = 'qualia.tutorialDone'
let tutorial = null
let hintId = -1
let knownSaved = 0
let hintTimer = 0

// Discovery recipes: the atlas of what was discovered persists; the last
// journey is saved for replay (docs/design-cards/discovery-recipes.md).
// ?atlas=0 starts with an empty atlas and saves nothing; ?recipe=<id> forces a
// recipe on every phrase that can take one (review aids).
const ATLAS_KEY = 'qualia.atlas'
const JOURNEY_KEY = 'qualia.journey'
const ATLAS_OFF = PARAMS.get('atlas') === '0'
const RECIPE_FORCE = RECIPE_IDS.includes(PARAMS.get('recipe')) ? PARAMS.get('recipe') : null
let announcedPhrase = -1
// Review aid: ?fork=1 brings the first gates in the third phrase, ?fork=3 three of them (such a journey is not saved).
const FORK_SOON = PARAMS.get('fork') === '1' || PARAMS.get('fork') === '3'
// Review aid: ?peak=1 starts with four layers and a full ring, so the light comes at once (not saved either). ?turn=0 plays by the rules before the turn.
// ?peak=engine, choir or bells: the same with the layers of that bloom.
const PEAK_LAYERS = { 1: ['foundation', 'texture', 'ornament', 'ornament'], ...Object.fromEntries(BLOOM_PAIRS.map((p) => [p, BLOOM_KINDS[p].concat(BLOOM_KINDS[p])])) }[PARAMS.get('peak')] || null
const PEAK_SOON = PEAK_LAYERS !== null

function loadAtlas() {
  if (ATLAS_OFF) return []
  try { return parseAtlas(localStorage.getItem(ATLAS_KEY)) } catch { return [] }
}

function rememberDiscovery(id) {
  if (ATLAS_OFF || RECIPE_FORCE) return
  const found = loadAtlas()
  if (!found.includes(id)) found.push(id)
  try { localStorage.setItem(ATLAS_KEY, atlasJson(found)) } catch {}
}

function saveLastJourney() {
  if (audio === null || audio.director.baseline || ATLAS_OFF || RECIPE_FORCE || FORK_SOON || PEAK_SOON) return
  try { localStorage.setItem(JOURNEY_KEY, JSON.stringify(saveJourney(audio.director))) } catch {}
}

// The blooms found so far, and the pieces of finished turns.
const BLOOMS_KEY = 'qualia.blooms'
const PIECES_KEY = 'qualia.pieces'
const WORLDS_KEY = 'qualia.worlds'
const load = (key, parse) => { try { return parse(localStorage.getItem(key)) } catch { return [] } }
let bloomsFound = ATLAS_OFF ? [] : load(BLOOMS_KEY, parseBlooms)
let pieces = ATLAS_OFF ? [] : load(PIECES_KEY, parsePieces)
let worldsReached = ATLAS_OFF ? [] : load(WORLDS_KEY, parseWorlds)
function rememberWorld(id) {
  if (worldsReached.includes(id) || PIECE !== null || audio.director.baseline) return
  worldsReached = parseWorlds(JSON.stringify([...worldsReached, ...(ATLAS_OFF ? [] : load(WORLDS_KEY, parseWorlds)), id]))
  if (!ATLAS_OFF) try { localStorage.setItem(WORLDS_KEY, JSON.stringify(worldsReached)) } catch {}
}
// #piece=<text>: listening to a piece someone sent; ?piece=<id>: to one of your own.
const SHARED = location.hash.startsWith(SHARE_KEY)
const PIECE = SHARED ? openShared(location.hash.slice(SHARE_KEY.length)) : pieces.find((p) => String(p.id) === PARAMS.get('piece')) || null
let turnFrom = 0
let readyShown = null
let turnPeak = null

function rememberBloom(id) {
  if (bloomsFound.includes(id)) return
  // Another tab, or the app, may have found some since.
  bloomsFound = [...new Set([...bloomsFound, ...(ATLAS_OFF ? [] : load(BLOOMS_KEY, parseBlooms)), id])]
  if (!ATLAS_OFF) try { localStorage.setItem(BLOOMS_KEY, JSON.stringify(bloomsFound)) } catch {}
}

// At the rest: the turn just heard becomes a piece.
function keepPiece(info) {
  const from = turnFrom
  turnFrom = info.index + 1
  if (audio.director.baseline || !audio.director.build || ATLAS_OFF || RECIPE_FORCE || FORK_SOON || PEAK_SOON || turnPeak === null) return
  const p = makePiece({ journey: saveJourney(audio.director), from, to: info.index, bloom: turnPeak.bloom, peak: turnPeak.peak, place: FAMILIES[turnPeak.family].name, style: styleTitle(turnPeak), at: Date.now() })
  turnPeak = null
  if (p === null) return
  // Another tab may have added pieces since.
  pieces = addPiece(load(PIECES_KEY, parsePieces), p)
  try { localStorage.setItem(PIECES_KEY, JSON.stringify(pieces)) } catch {}
}

// The phrases of a piece, as they are heard.
function piecePhrases(p) { return replayJourney(p.journey).slice(p.from, p.to + 1) }

// The piece in a link, named from its own notes; null when it cannot be played.
function openShared(text) {
  const p = decodePiece(text)
  if (p === null) return null
  try {
    const phrases = piecePhrases(p)
    const top = (phrases.find((c) => c.info.peak) || phrases[0]).info
    return { ...p, shared: true, changed: scorePrint(phrases) !== p.print, title: pieceTitle({ ...top, place: FAMILIES[top.family].name, style: styleTitle(top) }) }
  } catch { return null }
}

// id null: back to playing.
function openPiece(id) {
  const q = new URLSearchParams(location.search)
  if (id === null) q.delete('piece')
  else q.set('piece', String(id))
  const url = `${location.pathname}?${q}`
  // The same address without its # would not load again by itself.
  if (url === location.pathname + (location.search || '?')) { history.replaceState(null, '', url); location.reload() } else location.assign(url)
}

// Another link opened in the same tab changes only the part after the #.
addEventListener('hashchange', () => { if (SHARED || location.hash.startsWith(SHARE_KEY)) location.reload() })

async function shareLink(p) {
  const text = encodePiece(p, scorePrint(piecePhrases(p)))
  if (text === null) return 'This piece does not fit in a link. The audio file works.'
  const url = location.origin + location.pathname + SHARE_KEY + text
  return shareOrElse({ title: 'QUALIA', text: p.title, url }, async () => {
    try {
      await navigator.clipboard.writeText(url)
      return 'Link copied.'
    } catch { return url }
  })
}

// The phone's own share sheet, or what to do without one. Closing it is no failure.
async function shareOrElse(data, otherwise) {
  if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
    try {
      await navigator.share(data)
      return ''
    } catch (err) { if (err.name === 'AbortError' || err.name === 'InvalidStateError') return '' } // closed, or already open
  }
  return otherwise()
}

// One audio file at a time; leaving the panel stops it, so that it never competes with play.
let exporting = null
async function pieceFile(p, onProgress) {
  if (exporting !== null) exporting.abort()
  const job = exporting = new AbortController()
  try {
    const made = await exportAudio({ phrases: piecePhrases(p), workletSource: WORKLET_SOURCE, ctx: new OfflineAudioContext(1, 1, 48000), sampled: PARAMS.get('samples') !== '0', onProgress, signal: job.signal })
    return new File([made.blob], `Qualia ${p.title.replaceAll(' · ', ' - ')}.${made.ext}`, { type: made.type.split(';')[0] })
  } finally { if (exporting === job) exporting = null }
}

function saveFile(file) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return 'Saved to your downloads.'
}

function showAtlas(on) {
  ui.atlas.classList.toggle('hidden', !on)
  if (!on) {
    if (exporting !== null) exporting.abort()
    return
  }
  const d = audio !== null && !audio.director.baseline ? audio.director : null
  drawAtlas(ui.atlas, { found: bloomsFound, pieces, bandNow: d !== null ? d.band : bandNow, recipes: d !== null ? d.unlocked : loadAtlas(), listening: PIECE }, {
    close: audio === null ? () => showAtlas(false) : null, // on the menu the panel covers the button that opened it
    play: () => openPiece(null),
    open: (p) => openPiece(p.id),
    link: shareLink,
    file: pieceFile,
    send: (file) => shareOrElse({ files: [file] }, () => saveFile(file)),
  })
}

// The conducting lessons (cue, answer) have their own key, so players who
// finished the first turn before they existed still get them once.
const LESSONS_KEY = 'qualia.conductingTaught'

// Which of the once-ever captions have been shown.
const KNOWN_KEY = 'qualia.known'
function knownCaptions() {
  if (PARAMS.get('tutorial') === '1') return 0
  if (PARAMS.get('tutorial') === '0') return KNOWN_ALL
  try { return Number(localStorage.getItem(KNOWN_KEY)) || 0 } catch { return 0 }
}

function tutorialWanted(key = TUTORIAL_KEY) {
  if (PARAMS.get('tutorial') === '1') return true
  if (PARAMS.get('tutorial') === '0') return false
  try { return localStorage.getItem(key) !== '1' } catch { return true }
}

// Crossfades the hint line when the tutorial's text changes.
function showHint() {
  if (tutorial === null || tutorial.textId === hintId) return
  hintId = tutorial.textId
  ui.hint.classList.remove('show')
  clearTimeout(hintTimer)
  if (tutorial.text === null) return
  hintTimer = setTimeout(() => {
    ui.hint.textContent = tutorial.text
    ui.hint.classList.add('show')
  }, 450)
}

// The place the player is in, and the one they came from (Return brings its landmark back).
let placeNow = null
let placeBefore = null
const RETURN_HUE = 0.85

function updateLandmarks(info, dt) {
  for (let i = 0; i < REALMS.length; i++) landmarkTarget[i] = scenery.weights[i]
  if (info !== null && info.realm !== placeNow) {
    placeBefore = placeNow
    placeNow = info.realm
  }
  if (world !== null && world.back > 0 && placeBefore !== null) {
    const r = REALMS.indexOf(placeBefore)
    if (r >= 0) landmarkTarget[r] = Math.max(landmarkTarget[r], world.back)
  }
  const d = audio !== null ? audio.director : null
  if (d !== null && info !== null) {
    let amount = 0
    if (d.travelTarget || info.slot === 'T') amount = 1
    else if (world !== null) for (let i = 0; i < world.kind.length; i++) if (world.kind[i] === KIND_GATE && world.state[i] === 1) { amount = 0.4; break }
    if (amount > 0) {
      const nextFam = d.travelTarget || nextFamily(info.family, d.worlds)
      const r = REALMS.indexOf(FAMILIES[nextFam].realm)
      if (r >= 0) landmarkTarget[r] = Math.max(landmarkTarget[r], amount)
    }
  }
  const k = 1 - Math.exp(-dt * 0.5)
  for (let i = 0; i < REALMS.length; i++) landmarks[i] += (landmarkTarget[i] - landmarks[i]) * k
}
const cueInfo = { index: -1, emotion: 'serene', technique: null }

// Rotates the hue of src[so..so+2] by angle about the grey axis into dst[do..do+2].
function hueRotateInto(src, so, angle, dst, dOff) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const k = (1 - c) / 3
  const q = Math.sqrt(1 / 3) * s
  const r = src[so]
  const g = src[so + 1]
  const b = src[so + 2]
  dst[dOff] = r * (c + k) + g * (k - q) + b * (k + q)
  dst[dOff + 1] = r * (k + q) + g * (c + k) + b * (k - q)
  dst[dOff + 2] = r * (k - q) + g * (k + q) + b * (c + k)
}
const palette = new Float32Array(18)
const instances = new Float32Array(MAX_SPRITES * SPRITE_FLOATS)
const snd = { phrase: null, start: 0, fpt: 0, tick: 0 }
const sndAt = { phrase: null, start: 0, fpt: 0, tick: 0 }
const worldPhrase = { compiled: null, start: 0, fpt: 0 }
const input = { x: 0, y: -0.35, active: false, held: false, tilt: false, roll: 0 }
const tmp2 = new Float64Array(2)
let world = null
let manner = null

// The phone's rotation. Some browsers, an iPhone's among them, ask
// for permission once, at Play. ?tilt=1: the A and D keys turn it instead, to try it on a computer.
const TILT_KEY = 'qualia.tilt'
const TILT_KEYS = PARAMS.get('tilt') === '1'
const tilt = createTilt()
try { tilt.enabled = PARAMS.get('tilt') !== '0' && localStorage.getItem(TILT_KEY) !== 'off' } catch {}
if (TILT_KEYS) {
  tilt.on = tilt.enabled = true
  addEventListener('keydown', (e) => { if (e.key === 'a') tilt.target = -0.6; else if (e.key === 'd') tilt.target = 0.6 })
  addEventListener('keyup', (e) => { if (e.key === 'a' || e.key === 'd') tilt.target = 0 })
}
function listenToTilt() {
  if (TILT_KEYS || typeof DeviceOrientationEvent === 'undefined') return
  // Listening does no harm where it is not allowed: nothing arrives. Newer
  // browsers offer the question too, some answering neither yes nor no.
  addEventListener('deviceorientation', (e) => tiltEvent(tilt, e.beta, e.gamma, screen.orientation ? screen.orientation.angle : 0))
  if (typeof DeviceOrientationEvent.requestPermission === 'function') DeviceOrientationEvent.requestPermission().catch(() => {})
}
let leanSent = 0
let leanSentAt = 0
let leanBlocked = false
// Leaning tips the balance between low and high. While something else holds the
// instruments back it keeps out of the way, and speaks again afterwards.
function sendLean(t) {
  if (hushedLayer !== null || hushUntil >= 0 || world.still || world.hush > 0.01 || audio.director.baseline) { leanBlocked = true; return }
  const lean = input.tilt && !world.dial ? leanOf(tilt.roll) : 0
  if (t - leanSentAt < 80 || (!leanBlocked && (lean === leanSent || (Math.abs(lean - leanSent) < 0.04 && lean !== 0)))) return
  // Nothing was tipped and nothing is: the levels others set are right.
  const silent = leanBlocked && lean === 0 && leanSent === 0
  leanBlocked = false
  leanSentAt = t
  leanSent = lean
  if (silent) return
  for (const r of LEAN_LOW) sendPresence(0, 0.15, lowGain(lean), ROLES.indexOf(r))
  for (const r of LEAN_HIGH) sendPresence(0, 0.15, highGain(lean), ROLES.indexOf(r))
}
// The visible orchestra: the notes actually playing, as lights (src/game/performance.js).
const orchestraLights = createPerformance()
// Awakening: the place starts muted and misty and wakes as the player makes
// music; ?awake=0..1 and ?rush=0..1 pin it for review. Stars: the harmonies played.
const awakening = createAwakening({
  fixed: PARAMS.has('awake') ? Number(PARAMS.get('awake')) : -1,
  fixedRush: PARAMS.has('rush') ? Number(PARAMS.get('rush')) : -1,
})
let starfield = null
// Synesthesia: the sounding chord's colours, and how abstract the picture is
// (it follows the awakening; ?abstract=0..1 pins it).
const synesthesia = createSynesthesia()
const ABSTRACT_FIXED = PARAMS.has('abstract') ? Number(PARAMS.get('abstract')) : -1
const starInst = new Float32Array(MAX_STARS * SPRITE_FLOATS)
let pointerDown = false
let pointerDownAt = 0
let lastMouseMove = -1e9
let lastDynSent = 0.5
let lastDynAt = 0
let lastLookT = 0

async function initGpu() {
  if (!caps.secure) throw new Error('not a secure context (use https or localhost)')
  const r = await createRenderer(ui.canvas, REALMS.indexOf(FAMILIES[startFamily].realm))
  caps.adapter = true
  caps.adapterInfo = r.info.adapter
  caps.features = r.info.features
  caps.maxTex = r.info.maxTex
  r.device.lost.then((lost) => {
    gpu = null
    showNote(`GPU device lost (${lost.reason || 'unknown'}). Reload the page.`)
  })
  return r
}

function loadGfxRung() {
  try {
    const v = localStorage.getItem(GFX_KEY)
    if (v !== null) return Number(v)
    return matchMedia('(pointer: coarse)').matches ? GFX_PHONE : -1
  } catch {
    return -1
  }
}

function saveGfxRung() {
  try { localStorage.setItem(GFX_KEY, String(gfx.rung)) } catch {}
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
  const scale = gfxRung(gfx).scale
  const w = Math.max(1, Math.round(ui.canvas.clientWidth * dpr * scale))
  const h = Math.max(1, Math.round(ui.canvas.clientHeight * dpr * scale))
  if (ui.canvas.width !== w || ui.canvas.height !== h) {
    ui.canvas.width = w
    ui.canvas.height = h
  }
}

function pointerToWorld(e) {
  const r = ui.canvas.getBoundingClientRect()
  unproject(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, tmp2)
  input.x = tmp2[0]
  input.y = tmp2[1]
}

// One note scheduled straight into the worklet (previews, harmony, acknowledgements).
function scheduleNote(frame, pitch, patch, vel, seconds, art) {
  const a = audio
  accentBatch[0] = Math.max(frame, a.ctx.currentTime * a.sr + 64)
  accentBatch[1] = seconds * a.sr
  accentBatch[2] = pitch
  accentBatch[3] = vel
  accentBatch[4] = patch
  accentBatch[5] = ROLE_ACCENT
  accentBatch[6] = art
  a.node.port.postMessage({ type: 'events', events: accentBatch, count: 1 })
}

// A control event (presence) for one role, straight into the worklet.
function sendPresence(frame, seconds, value, role) {
  const a = audio
  accentBatch[0] = Math.max(frame, a.ctx.currentTime * a.sr + 64)
  accentBatch[1] = seconds * a.sr
  accentBatch[2] = value
  accentBatch[3] = 0
  accentBatch[4] = CONTROL_PRESENCE
  accentBatch[5] = role
  accentBatch[6] = 0
  a.node.port.postMessage({ type: 'events', events: accentBatch, count: 1 })
}

// The patch a role plays in the phrase sounding at `frame`, or -1.
function rolePatchAt(frame, role) {
  if (!soundingInto(audio.sched, frame, sndAt)) return -1
  const tracks = sndAt.phrase.plan.tracks
  for (let k = 0; k < tracks.length; k++) if (tracks[k].role === ROLES[role]) return PATCHES.indexOf(tracks[k].patch)
  return -1
}

function soundingChordPcs(frame) {
  if (!soundingInto(audio.sched, frame, sndAt)) return null
  return chordAt(sndAt.phrase, sndAt.tick).pcs
}

// The player's instruments for the phrase soundingChordPcs last looked up.
function playerPatches() {
  return PLAYER_PATCHES[sndAt.phrase.info.band] || PLAYER_PATCHES.orchestra
}

// One beat of a gate's card from its side of the stereo field (src/music/gates.js).
function playLeak(offer, frame, level, beat) {
  const a = audio
  if (!soundingInto(a.sched, frame, sndAt) || !sndAt.phrase.info.gates) return
  const gates = sndAt.phrase.info.gates
  const seat = offer === 0 ? 1 : offer === gates.length - 1 ? 3 : 2
  const n = leakBeat(leakBatch, gates[offer], beat, Math.max(frame, a.ctx.currentTime * a.sr + 64), sndAt.fpt, seat, level, chordAt(sndAt.phrase, sndAt.tick), sndAt.phrase.plan, sndAt.phrase.info.band)
  a.node.port.postMessage({ type: 'events', events: leakBatch, count: n })
}

// Preview voice per being: what it will bring, sounding before you reach it.
const PREVIEW = [[PATCHES.indexOf('timpani'), 45, 0.9], [PATCHES.indexOf('harp'), 67, 0.9], [PATCHES.indexOf('celesta'), 84, 0.6], [PATCHES.indexOf('glockenspiel'), 91, 0.8]]

// Sends the first n events of playBatch (src/music/plays.js), none in the past.
function postPlay(n) {
  if (n === 0) return
  const a = audio
  const from = a.ctx.currentTime * a.sr + 64
  for (let i = 0; i < n; i++) playBatch[i * EVENT_STRIDE] = Math.max(playBatch[i * EVENT_STRIDE], from)
  a.node.port.postMessage({ type: 'events', events: playBatch, count: n })
}

// The roles that carry each layer, hushed while the light is on the dim being
// that would take it: the choice is heard before it is made.
const LAYER_ROLES = { foundation: ['bass', 'perc'], texture: ['counter', 'inner'], ornament: ['arp'] }
let hushedLayer = null
function hushLayer(frame, layer) {
  if (hushedLayer !== null) for (const r of LAYER_ROLES[hushedLayer]) sendPresence(frame, 0.05, 1, ROLES.indexOf(r))
  hushedLayer = layer
  if (layer !== null) for (const r of LAYER_ROLES[layer]) sendPresence(frame, 0.3, 0.2, ROLES.indexOf(r))
}

// Before the peak: the engine's numbers for the roles that hold their breath, and the boundary where they return (-1: they sound).
const HUSH_ROLES = BREATH_ROLES.map((r) => ROLES.indexOf(r))
let hushUntil = -1
const PREVIEW_LIGHT = [PATCHES.indexOf('celesta'), 88, 1.6]
const PREVIEW_DIM = [PATCHES.indexOf('choir_ooh'), 57, 1.1]

function handleWorldActions(heardSeconds) {
  const d = audio.director
  const acts = world.actions
  for (let i = 0; i < world.actionCount; i++) {
    const o = i * ACTION_STRIDE
    const type = acts[o]
    if (type === ACTION_INTENT) {
      if (acts[o + 1] === KIND_DIM) {
        setIntent(d, RELEASE)
        hushLayer(0, releaseTarget(d))
      } else setIntent(d, KIND_INTENT[acts[o + 1]])
      if (navigator.vibrate) navigator.vibrate(8)
    } else if (type === ACTION_CANCEL) {
      if (d.pending === (acts[o + 1] === KIND_DIM ? RELEASE : KIND_INTENT[acts[o + 1]])) cancelIntent(d)
      if (acts[o + 1] === KIND_DIM) hushLayer(0, null)
    } else if (type === ACTION_TRAVEL) {
      requestTravel(d)
      if (navigator.vibrate) navigator.vibrate(8)
    } else if (type === ACTION_CANCEL_TRAVEL) {
      cancelTravel(d)
    } else if (type === ACTION_HARMONY) {
      // What the player decided (docs/design-cards/flow-and-tunnel.md): the side
      // they met the light from picks the voice, how centred sets the touch,
      // and the streak adds voices.
      const frame = acts[o + 1]
      const melody = acts[o + 2]
      const below = acts[o + 3] >= 2
      const acc = below ? acts[o + 3] - 2 : acts[o + 3]
      const pcs = soundingChordPcs(frame)
      if (pcs) {
        // Gliding play (docs/design-cards/gliding-play.md): riding the path sings
        // a sustained legato line, tied to the next path note, not a pluck per catch.
        const n = harmonyVoices(melody, pcs, world.combo, acc, below, voiceBuf)
        const hold = acts[o + 4] + 0.06
        for (let v = 0; v < n; v++) scheduleNote(frame, voiceBuf[v * 2], playerPatches().glide[v], Math.round(voiceBuf[v * 2 + 1] * 0.85), hold, ART_LEGATO)
        pushOnset(frame / audio.sr, 0.2 + 0.2 * acc)
      }
    } else if (type === ACTION_SECTION) {
      // A section waits (hushed), returns, or the lead makes room for the player.
      sendPresence(acts[o + 1], 0.25, acts[o + 3], acts[o + 2])
    } else if (type === ACTION_CUE) {
      const frame = acts[o + 1]
      const role = acts[o + 2]
      const acc = acts[o + 3]
      if (acc >= 0) {
        // Cued on the bar line: the section enters full, with an accent of the chord.
        sendPresence(frame, 0.06, 1.15, role)
        const pcs = soundingChordPcs(frame)
        const patch = rolePatchAt(frame, role)
        if (pcs && patch >= 0) scheduleNote(frame, accentPitch(CUE_CENTRE[ROLES[role]] || 64, chordAt(sndAt.phrase, sndAt.tick), patch), patch, Math.round(72 + 20 * acc), 0.6, ART_MARCATO)
        pushOnset(frame / audio.sr, 0.6 + 0.3 * acc)
        if (navigator.vibrate) navigator.vibrate(12)
      } else sendPresence(frame, 0.6, 0.7, role)
    } else if (type === ACTION_RESPONSE) {
      // The player's answer: height picks a chord tone, on the flute.
      const frame = acts[o + 1]
      const pcs = soundingChordPcs(frame)
      if (pcs) scheduleNote(frame, responsePitch(acts[o + 2], pcs), playerPatches().answer, 74, (acts[o + 3] / audio.sr) * 1.6, ART_LEGATO)
    } else if (type === ACTION_ECHO) {
      // The orchestra answers: the same shape an octave lower, on the new harmony.
      const frame = acts[o + 1]
      const pcs = soundingChordPcs(frame)
      if (pcs) scheduleNote(frame, echoPitch(acts[o + 2], pcs), playerPatches().echo, 52, 0.45, ART_LEGATO)
    } else if (type === ACTION_MILESTONE) {
      const frame = acts[o + 1]
      const kind = acts[o + 3]
      const pcs = soundingChordPcs(frame)
      if (pcs && kind === 3) {
        // A new best streak: one high chime.
        scheduleNote(frame, nearestPcPitch(91, pcs), PATCHES.indexOf('celesta'), 70, 1.2, ART_MARCATO)
      } else if (pcs) {
        const n = flourishNotes(kind, pcs, flourishBuf)
        for (let k = 0; k < n; k++) scheduleNote(frame + flourishBuf[k * 3] * audio.sr, flourishBuf[k * 3 + 1], FLOURISH_PATCHES[kind], flourishBuf[k * 3 + 2], 0.8, ART_LEGATO)
        if (kind === 2) scheduleNote(frame, 60, PATCHES.indexOf('cymbal'), 45, 1.5, ART_LEGATO)
        pushOnset(frame / audio.sr, 0.8)
      }
    } else if (type === ACTION_PREVIEW) {
      const frame = acts[o + 1]
      const kind = acts[o + 2]
      const pcs = soundingChordPcs(frame)
      if (pcs) {
        const [patch, target, seconds] = kind === KIND_LIGHT ? PREVIEW_LIGHT : kind === KIND_DIM ? PREVIEW_DIM : PREVIEW[kind]
        const pitch = accentPitch(target, chordAt(sndAt.phrase, sndAt.tick), patch)
        scheduleNote(frame, pitch, patch, acts[o + 3], seconds, ART_MARCATO)
      }
    } else if (type === ACTION_LEAK) {
      playLeak(acts[o + 2], acts[o + 1], acts[o + 3], acts[o + 4])
    } else if (type === ACTION_PICK) {
      chooseGate(d, acts[o + 1])
      if (acts[o + 1] >= 0 && navigator.vibrate) navigator.vibrate(8)
    } else if (type === ACTION_SWAY) {
      if (soundingInto(audio.sched, acts[o + 1], sndAt)) postPlay(swayBeat(playBatch, sndAt.phrase, sndAt.start, sndAt.fpt, acts[o + 2], acts[o + 3]))
      pushOnset(acts[o + 1] / audio.sr, 0.1 + 0.1 * acts[o + 3])
    } else if (type === ACTION_SWEEP) {
      if (soundingInto(audio.sched, acts[o + 1], sndAt)) postPlay(sweepRun(playBatch, sndAt.phrase, sndAt.start, sndAt.fpt, acts[o + 2] * 480, acts[o + 3], acts[o + 4]))
      pushOnset(acts[o + 1] / audio.sr, 0.7)
      if (navigator.vibrate) navigator.vibrate(12)
    } else if (type === ACTION_DIAL) {
      if (soundingInto(audio.sched, acts[o + 1] + 1, sndAt)) postPlay(dialChord(playBatch, sndAt.phrase, sndAt.start, sndAt.fpt, acts[o + 4] * 480, acts[o + 2], acts[o + 3]))
      pushOnset(acts[o + 1] / audio.sr, 0.4 + 0.2 * acts[o + 3])
      if (navigator.vibrate) navigator.vibrate(6 * acts[o + 3])
    } else if (type === ACTION_STILL) {
      postPlay(breakdown(playBatch, acts[o + 1], true, audio.sr))
    } else if (type === ACTION_RETURN) {
      const now = audio.ctx.currentTime * audio.sr
      if (acts[o + 2] > 0 && soundingInto(audio.sched, now, sndAt)) postPlay(pickup(playBatch, sndAt.phrase, sndAt.start, sndAt.fpt, acts[o + 2], (now + 64 - sndAt.start) / sndAt.fpt))
      postPlay(breakdown(playBatch, acts[o + 1], false, audio.sr))
      pushOnset(acts[o + 1] / audio.sr, 0.8)
    } else if (type === ACTION_PEAK) {
      // Steering into the light: the rhythm holds its breath until the peak.
      const on = acts[o + 1] === 1
      setPeak(d, on)
      for (const r of HUSH_ROLES) sendPresence(0, on ? 0.4 : 0.1, on ? breathLevel(ROLES[r]) : 1, r)
      hushUntil = on ? acts[o + 2] : -1
      if (on && navigator.vibrate) navigator.vibrate(8)
    } else if (type === ACTION_CHOSEN) {
      if (hushUntil >= 0) {
        for (const r of HUSH_ROLES) sendPresence(hushUntil, 0.02, 1, r)
        hushUntil = -1
      }
      // The hushed layer is gone from the next phrase on, so its roles open again there.
      if (hushedLayer !== null) hushLayer(world.gBoundary, null)
      pushOnset(heardSeconds, 1)
      if (navigator.vibrate) navigator.vibrate(20)
    }
  }
}

function updateLook(t) {
  const dt = lastLookT ? Math.min(0.1, (t - lastLookT) / 1000) : 0
  lastLookT = t
  let fam = startFamily
  let emotion = 'serene'
  if (audio !== null && soundingInto(audio.sched, audio.ctx.currentTime * audio.sr, snd)) {
    fam = snd.phrase.info.family
    emotion = snd.phrase.info.emotion || 'serene'
  }
  const base = LOOKS[fam] || LOOKS.lumen
  const tint = EMOTION_TINT[emotion] || EMOTION_TINT.serene
  for (let i = 0; i < 27; i++) lookTarget[i] = base[i]
  for (let c = 0; c < 3; c++) lookTarget[3 + c] = base[3 + c] * tint[0] * tint[1 + c]
  const k = 1 - Math.exp(-dt * 0.8)
  for (let i = 0; i < 27; i++) look[i] += (lookTarget[i] - look[i]) * k
  for (let i = 0; i < 18; i++) palette[i] = look[9 + i]
}

// ---------- Audio and music ----------

async function startAudio() {
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'text/javascript' }))
  try {
    await ctx.audioWorklet.addModule(url)
  } finally {
    URL.revokeObjectURL(url)
  }
  const node = new AudioWorkletNode(ctx, 'qualia', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] })
  // A gain stage after the worklet, so pausing fades out instead of cutting.
  const out = ctx.createGain()
  node.connect(out)
  out.connect(ctx.destination)
  node.port.onmessage = (e) => {
    if (e.data.type === 'stats') audioStats = e.data.stats
  }
  await ctx.resume()
  const sr = ctx.sampleRate
  const director = PIECE !== null ? createReplayDirector(PIECE.journey, PIECE.from, PIECE.to) : BASELINE ? createBaselineDirector({ seed: SEED, family: startFamily, ensemble: ENSEMBLE }) : createDirector({ seed: SEED, family: startFamily, ensemble: ENSEMBLE, atlas: loadAtlas(), recipe: RECIPE_FORCE, pulse: pulseNow, band: bandNow, dialect: dialectNow, build: PARAMS.get('turn') !== '0', worlds: FAMILY_ORDER.length })
  if (FORK_SOON && !director.baseline) {
    director.queue = ['Aq', 'C~']
    director.turnPhrases = 9
    if (PARAMS.get('fork') === '3') director.turns = 1
  }
  if (PEAK_SOON && director.build) {
    for (const kind of PEAK_LAYERS) addLayer(director.layers, kind)
    director.levels = levelsOf(director.layers)
    director.chose = true
    director.turnPhrases = 6
  }
  const plans = []
  const source = () => {
    const c = nextFrom(director)
    plans.push(c.plan)
    if (plans.length > MAX_KEPT_PLANS) plans.shift()
    return c
  }
  const sched = createScheduler(source, sr, Math.round((ctx.currentTime + START_DELAY_SECONDS) * sr))
  audio = { ctx, node, sched, director, sr, plans, batch: new Float64Array(BATCH_CAP * EVENT_STRIDE), out, paused: false, muted: new Uint8Array(ROLES.length), midiOut: null, live: null }
  if (PARAMS.get('quality') === '0') setEconomy(true)
  // Recorded orchestra (VSCO 2 CE pack): plays synthesized until each instrument arrives.
  if (PARAMS.get('samples') === '0') setRecorded(false)
  smithInstall(node.port)
  sampleStatus.state = 'loading'
  loadSamplePack(ctx, node.port, 'samples/', (p) => {
    sampleStatus.loaded = p.loaded
    sampleStatus.total = p.total
  }).then((n) => {
    sampleStatus.state = n > 0 ? 'ready' : 'none'
    sampleStatus.loaded = n
  })
  topUp()
  setInterval(topUp, TOPUP_MS)
  setInterval(() => node.port.postMessage({ type: 'stats' }), 1000)
}

// Feeds the audio thread ahead of the clock. Playback timing comes from the
// worklet's sample frames; this timer only keeps the lookahead window full.
function topUp() {
  const a = audio
  if (a === null || a.ctx.state !== 'running') return
  const until = (a.ctx.currentTime + LOOKAHEAD_SECONDS) * a.sr
  let n
  do {
    n = scheduleUntil(a.sched, until, a.batch, BATCH_CAP)
    if (n === 0) break
    const events = a.batch.slice(0, n * EVENT_STRIDE)
    if (a.midiOut !== null) sendLiveMidi(a, n)
    a.node.port.postMessage({ type: 'events', events, count: n }, [events.buffer])
    for (let i = 0; i < n; i++) {
      const o = i * EVENT_STRIDE
      const role = a.batch[o + 5]
      if (role !== ROLE_LEAD && role !== ROLE_ARP) continue
      pushOnset(a.batch[o] / a.sr, (a.batch[o + 3] / 127) * (role === ROLE_LEAD ? 1 : 0.4))
    }
  } while (n === BATCH_CAP)
}

function pushOnset(time, weight) {
  onsetTime[onsetHead] = time
  onsetWeight[onsetHead] = weight
  onsetHead = (onsetHead + 1) % ONSET_RING
}

// Brightness from committed onsets, aligned to what is audible now.
function scorePulse() {
  if (audio === null) return 0
  const ctx = audio.ctx
  const heard = ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0)
  let p = 0
  for (let i = 0; i < ONSET_RING; i++) {
    const dt = heard - onsetTime[i]
    if (dt >= 0 && dt < 2) p += onsetWeight[i] * Math.exp(-dt * 5)
  }
  return p > 1 ? 1 : p
}

// A chord tone near `target`; the timpani plays the chord's root, as in the score.
function accentPitch(target, chord, patch) {
  return patch === PATCH_TIMPANI ? nearestPcPitch(target, [chord.root]) : nearestPcPitch(target, chord.pcs)
}

// Immediate, harmonically safe acknowledgement of a tap: a chord tone on the
// next eighth note (or right away if that is too far), in the intent's voice.
function playAccent(intent) {
  const a = audio
  if (a === null || a.ctx.state !== 'running') return
  const now = a.ctx.currentTime * a.sr
  const snd = soundingAt(a.sched, now)
  if (snd === null || !snd.chord) return
  const [patch, target, vel, seconds] = ACCENT[intent]
  const eighth = 240
  let start = snd.start + Math.ceil(snd.tick / eighth) * eighth * snd.fpt
  if (start - now > 0.15 * a.sr || start < now) start = now + 0.03 * a.sr
  const pitch = accentPitch(target, snd.chord, patch)
  accentBatch[0] = start
  accentBatch[1] = seconds * a.sr
  accentBatch[2] = pitch
  accentBatch[3] = vel
  accentBatch[4] = patch
  accentBatch[5] = ROLE_ACCENT
  accentBatch[6] = ART_MARCATO
  a.node.port.postMessage({ type: 'events', events: accentBatch, count: 1 })
  pushOnset(start / a.sr, 0.8)
  if (navigator.vibrate) navigator.vibrate(12)
}

function onIntent(intent) {
  if (audio === null || audio.director.baseline) return
  const d = audio.director
  if (d.pending === intent) cancelIntent(d)
  else {
    setIntent(d, intent)
    playAccent(intent)
  }
  renderConductor()
}

function onTravel() {
  if (audio === null || audio.director.baseline) return
  if (requestTravel(audio.director)) playAccent('ornament')
  renderConductor()
}

// ---------- MIDI ----------

// Sends the batch just scheduled to the live MIDI port, timestamped against the
// audio clock so the external instrument plays in time with the score.
function sendLiveMidi(a, n) {
  const ts = a.ctx.getOutputTimestamp ? a.ctx.getOutputTimestamp() : null
  const ctxTime = ts && ts.contextTime ? ts.contextTime : a.ctx.currentTime
  const perfTime = ts && ts.performanceTime ? ts.performanceTime : performance.now()
  const frameToMs = (frame) => perfTime + (frame / a.sr - ctxTime) * 1000
  const out = a.midiOut
  for (let i = 0; i < n; i++) liveMidiEvent(a.live, a.batch, i * EVENT_STRIDE, a.sr, frameToMs, (bytes, t) => out.send(bytes, t))
}

async function enableLiveMidi() {
  if (audio === null) return
  if (!navigator.requestMIDIAccess) {
    ui.midiLive.textContent = 'Web MIDI unavailable'
    return
  }
  try {
    const access = await navigator.requestMIDIAccess()
    const outputs = [...access.outputs.values()]
    if (!outputs.length) {
      ui.midiLive.textContent = 'No MIDI outputs found'
      return
    }
    ui.midiPort.innerHTML = ''
    for (const o of outputs) {
      const opt = document.createElement('option')
      opt.value = o.id
      opt.textContent = o.name
      ui.midiPort.appendChild(opt)
    }
    ui.midiPort.hidden = false
    const pick = () => {
      if (audio.midiOut) for (let ch = 0; ch < 16; ch++) audio.midiOut.send([0xb0 | ch, 123, 0]) // all notes off
      audio.midiOut = access.outputs.get(ui.midiPort.value) || outputs[0]
      audio.live = createLiveMidi()
      ui.midiLive.textContent = 'MIDI out: on'
    }
    ui.midiPort.onchange = pick
    pick()
  } catch (err) {
    ui.midiLive.textContent = `MIDI blocked: ${err && err.message ? err.message : err}`
  }
}

function downloadMidi() {
  if (audio === null || audio.plans.length === 0) return
  const bytes = exportSmf(audio.plans, { title: `QUALIA seed ${SEED}` })
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `qualia-seed${SEED}-${audio.plans.length}phrases.mid`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function setEconomy(on) {
  if (audio === null) return
  audio.node.port.postMessage({ type: 'quality', quality: on ? 0 : 1 })
  ui.economy.checked = on
}

function setRecorded(on) {
  if (audio === null) return
  audio.node.port.postMessage({ type: 'samples-enabled', on })
  ui.recorded.checked = on
}

function setBuiltInSynth(on) {
  if (audio === null) return
  for (let r = 0; r < ROLES.length; r++) audio.node.port.postMessage({ type: 'mute', role: r, muted: !on || !!audio.muted[r] })
}

// ---------- UI ----------

function renderConductor() {
  const d = audio && audio.director
  for (const intent of INTENTS) {
    const b = intentButtons[intent]
    const level = d && d.levels ? d.levels[intent] : 0
    b.classList.toggle('pending', !!d && d.pending === intent)
    b.dataset.level = String(level)
    b.textContent = `${INTENT_LABEL[intent]}${level ? ' ' + '•'.repeat(level) : ''}`
  }
  ui.travel.classList.toggle('pending', !!d && !!d.travelTarget)
}

function updateNowPlaying() {
  if (audio === null) return
  const now = audio.ctx.currentTime * audio.sr - (audio.ctx.outputLatency || 0) * audio.sr
  const snd = soundingAt(audio.sched, now)
  if (snd === null) return
  const info = snd.phrase.info
  if (info.index !== shownPhrase) {
    shownPhrase = info.index
    const fam = FAMILIES[info.family]
    const slotName = { Aq: 'theme', Aa: 'answer', B: 'contrast', R: 'reprise', C: 'breath', Dev: 'development', T: 'crossing', baseline: 'random baseline' }[info.slot.replace('~', '')] || info.slot
    const style = info.pulse ? styleTitle(info) : 'Symphonic'
    ui.now.textContent = `${fam.name} · ${slotName}${info.slot.endsWith('~') ? ' (varied)' : ''}${style !== 'Symphonic' ? ' · ' + style : ''}`
    if (info.arrive && tutorial !== null) announce(tutorial, now / audio.sr, arrivalLine(info, info.arrive))
    if (info.dropped && tutorial !== null) explainRoom(tutorial, now / audio.sr)
    // The rest at the end of a turn is the natural place to stop: the journey is saved there.
    if (info.peak) turnPeak = info
    if (info.gates) { saveLastJourney(); keepPiece(info) }
    if (info.gates && info.gates.some((g) => g.fit) && tutorial !== null) explainFit(tutorial, now / audio.sr)
    if (info.bloom && !audio.director.baseline) {
      if (tutorial !== null) announce(tutorial, now / audio.sr, `${BLOOMS[info.bloom].line}${bloomsFound.includes(info.bloom) ? '' : ` New: peak ${bloomsFound.length + 1} of ${BLOOM_IDS.length}.`}`)
      rememberBloom(info.bloom)
    }
    if (info.ready && info.ready !== readyShown && !bloomsFound.includes(info.ready) && tutorial !== null) announce(tutorial, now / audio.sr, 'Two layers doubled. The peak will be something new.')
    readyShown = info.ready || null
    syncCards()
    renderConductor()
    if (!ui.audition.classList.contains('hidden')) renderAudition(snd)
  }
}

function renderAudition(snd) {
  if (audio === null) {
    ui.auditionInfo.textContent = 'Tap to begin, then use the controls below.'
    return
  }
  const d = audio.director
  const s = snd || soundingAt(audio.sched, audio.ctx.currentTime * audio.sr)
  const lines = []
  if (s) {
    const i = s.phrase.info
    const p = s.phrase.plan
    const fam = FAMILIES[i.family]
    lines.push(`phrase ${i.index}  bar ${p.startBar}  ${fam.name} (${fam.realm})  ${p.bpm} BPM  ${p.mode}`)
    lines.push(`slot ${i.slot}  role ${p.formRole}  intent ${i.intent || '-'}`)
    lines.push(`transforms ${i.transforms.join(', ') || '-'}`)
    lines.push(`chords ${i.chords.join('  ')}`)
    if (i.arrangement) lines.push(`arrangement bass ${i.arrangement.bass} pad ${i.arrangement.pad} arp ${i.arrangement.arp} counter ${i.arrangement.counter}`)
    lines.push(`tension ${p.tension.join(' ')}`)
  }
  if (!d.baseline) {
    lines.push(`pending ${d.pending || '-'}  travel ${d.travelTarget || '-'}  levels F${d.levels.foundation} T${d.levels.texture} O${d.levels.ornament}`)
    lines.push(`validation fallbacks ${d.diagnostics.length}`)
  } else lines.push('BASELINE: scale-constrained random notes and chords, same instruments')
  lines.push(`seed ${SEED}  ensemble ${ENSEMBLE === 'brass' ? 'brass band' : 'orchestra'}`, `pulse ${pulseNow}  band ${bandNow}  colour ${dialectNow}`)
  ui.auditionInfo.textContent = lines.join('\n')
}

// The Audition menus follow the cards that gates have changed.
function syncCards() {
  const d = audio.director
  if (d.baseline) return
  ui.pulse.value = pulseNow = d.pulse
  ui.band.value = bandNow = d.band
  ui.colour.value = dialectNow = d.dialect
}

function buildAuditionControls() {
  for (const [r, role] of ROLES.entries()) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = role
    b.addEventListener('click', () => {
      if (audio === null) return
      audio.muted[r] = audio.muted[r] ? 0 : 1
      audio.node.port.postMessage({ type: 'mute', role: r, muted: !!audio.muted[r] || !ui.synthOn.checked })
      b.classList.toggle('off', !!audio.muted[r])
    })
    ui.mutes.appendChild(b)
  }
  for (const id of FAMILY_ORDER) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = `→ ${FAMILIES[id].name}`
    b.addEventListener('click', () => {
      if (audio !== null && !audio.director.baseline && requestTravel(audio.director, id)) renderConductor()
    })
    ui.families.appendChild(b)
  }
  ui.midiDownload.addEventListener('click', downloadMidi)
  ui.midiLive.addEventListener('click', enableLiveMidi)
  ui.synthOn.addEventListener('change', () => setBuiltInSynth(ui.synthOn.checked))
  ui.economy.addEventListener('change', () => setEconomy(ui.economy.checked))
  ui.recorded.addEventListener('change', () => setRecorded(ui.recorded.checked))
  ui.seed.value = String(SEED)
  ui.baseline.checked = BASELINE
  ui.ensemble.value = ENSEMBLE
  ui.pulse.value = pulseNow
  ui.pulse.addEventListener('change', () => {
    pulseNow = ui.pulse.value
    if (audio !== null && !audio.director.baseline) setPulse(audio.director, pulseNow)
  })
  ui.band.value = bandNow
  ui.band.addEventListener('change', () => {
    bandNow = ui.band.value
    if (audio !== null && !audio.director.baseline) setBand(audio.director, bandNow)
  })
  ui.colour.value = dialectNow
  ui.colour.addEventListener('change', () => {
    dialectNow = ui.colour.value
    if (audio !== null && !audio.director.baseline) setDialect(audio.director, dialectNow)
  })
  ui.hideScene.checked = sceneHidden
  ui.restart.addEventListener('click', () => {
    const q = new URLSearchParams()
    q.set('seed', String(Number(ui.seed.value) || 1))
    q.set('family', startFamily)
    if (ui.baseline.checked) q.set('baseline', '1')
    if (ui.ensemble.value === 'brass') q.set('ensemble', 'brass')
    if (pulseNow !== 'straight') q.set('pulse', pulseNow)
    if (bandNow !== 'orchestra') q.set('band', bandNow)
    if (dialectNow !== 'romantic') q.set('colour', dialectNow)
    q.set('audition', '1')
    location.search = q.toString()
  })
  ui.hideScene.addEventListener('change', () => {
    sceneHidden = ui.hideScene.checked
    ui.canvas.style.visibility = sceneHidden ? 'hidden' : 'visible'
  })
  ui.canvas.style.visibility = sceneHidden ? 'hidden' : 'visible'
  if (PARAMS.get('audition') === '1') ui.audition.classList.remove('hidden')
}

// ---------- Frame loop ----------

function frame(t) {
  requestAnimationFrame(frame)
  if (!paceFrame(pacer, t)) return
  if (bench === null) { drawPicture(t); return }
  const from = performance.now()
  drawPicture(t)
  scriptMs = performance.now() - from
}

function drawPicture(t) {
  if (lastFrameT > 0) {
    const dt = t - lastFrameT
    frameMs[frameHead] = dt
    frameHead = (frameHead + 1) % FRAME_RING
    if (frameFilled < FRAME_RING) frameFilled++
    if (dt > LONG_FRAME_MS) longFrames++
  }
  const frameDt = lastFrameT > 0 ? t - lastFrameT : 0
  lastFrameT = t
  let count = 0
  if (audio !== null && world !== null && audio.ctx.state === 'running') {
    if (!sceneHidden) {
      if ((bench === null || benchAuto(bench)) && updateGfx(gfx, frameDt)) saveGfxRung()
      // The bench waits for the recorded instruments: loading them takes time of its own.
      if (bench !== null && !bench.done && gpu !== null && sampleStatus.state !== 'loading') {
        const tm = gpu.timing
        if (tm !== null) tm.enabled = true
        const fresh = tm !== null && tm.seq !== gpuSeq
        if (fresh) gpuSeq = tm.seq
        if (updateBench(bench, frameDt, fresh ? tm.fieldMs : -1, fresh ? tm.mainMs : -1, scriptMs) && tm !== null) tm.enabled = false
      }
    }
    const a = audio
    const ahead = a.ctx.currentTime * a.sr
    const heard = (a.ctx.currentTime - (a.ctx.outputLatency || 0) - (a.ctx.baseLatency || 0)) * a.sr
    input.active = pointerDown || t - lastMouseMove < 300
    input.held = pointerDown && t - pointerDownAt > 350
    updateTilt(tilt, Math.min(0.1, frameDt / 1000))
    input.tilt = tilt.on && tilt.enabled
    input.roll = input.tilt ? tilt.roll : 0
    const ok = soundingInto(a.sched, ahead, snd)
    worldPhrase.compiled = ok ? snd.phrase : null
    worldPhrase.start = snd.start
    worldPhrase.fpt = snd.fpt
    const d = a.director
    const offerGate = !d.baseline && d.phrasesInFamily >= 6 && !d.travelTarget
    const layer = d.baseline ? null : releaseTarget(d)
    world.release = layer === null ? -1 : INTENTS.indexOf(layer)
    world.aspect = ui.canvas.width / Math.max(1, ui.canvas.height)
    updateWorld(world, heard, ahead, ok ? worldPhrase : null, offerGate, input)
    if (ok) updatePerformance(orchestraLights, worldPhrase, ahead, a.sr)
    if (!d.baseline) {
      handleWorldActions(heard / a.sr)
      // The rate of success sets the mood the composer plans the next phrase with.
      setMood(d, world.mood)
      // How they play decides what the gates offer; the path they ride returns a turn later.
      updateManner(manner, world)
      setManner(d, manner.ready ? manner.share : null)
      setRide(d, world.rideAt, world.ride)
      // Recipe inputs: an answer of 3+ notes in the quiet bar, and a held swell.
      if (world.respStart >= 0 && world.respCount >= 3) setAnswer(d)
      setSwell(d, world.held || world.dynamics > 0.78)
      sendLean(t)
    }
    if (starfield !== null) updateStarfield(starfield, world)
    if (tutorial !== null) {
      updateTutorial(tutorial, heard / a.sr, world)
      showHint()
      if (tutorial.finished && tutorial.active) {
        tutorial.active = false
        try { localStorage.setItem(TUTORIAL_KEY, '1') } catch {}
      }
      if (tutorial.known !== knownSaved) {
        knownSaved = tutorial.known
        if (PARAMS.get('tutorial') !== '0') try { localStorage.setItem(KNOWN_KEY, String(knownSaved)) } catch {}
      }
      if (tutorial.lessonsDone && tutorial.lessons) {
        tutorial.lessons = false
        try { localStorage.setItem(LESSONS_KEY, '1') } catch {}
      }
    }
    // Live dynamics from the conductor's height and hold.
    if (Math.abs(world.dynamics - lastDynSent) > 0.02 && t - lastDynAt > 60) {
      lastDynSent = world.dynamics
      lastDynAt = t
      accentBatch[0] = ahead
      accentBatch[1] = 0
      accentBatch[2] = world.dynamics
      accentBatch[3] = 0
      accentBatch[4] = CONTROL_PLAYER
      accentBatch[5] = 0
      accentBatch[6] = 0
      a.node.port.postMessage({ type: 'events', events: accentBatch, count: 1 })
    }
    count = writeInstances(world, heard, instances, MAX_SPRITES, palette, t / 1000)
    count = writePerformance(orchestraLights, heard, a.sr, instances, count, MAX_SPRITES, palette, t / 1000)
  }
  if (gpu !== null && !sceneHidden) {
    resizeCanvas()
    updateLook(t)
    let info = null
    let bpm = 80
    let progress = 0
    let bars = 4
    const running = audio !== null && audio.ctx.state === 'running'
    const heardS = running ? audio.ctx.currentTime - (audio.ctx.outputLatency || 0) - (audio.ctx.baseLatency || 0) : t / 1000
    if (running && soundingInto(audio.sched, heardS * audio.sr, sndAt)) {
      info = sndAt.phrase.info
      bpm = sndAt.phrase.bpm
      progress = sndAt.tick / sndAt.phrase.lengthTicks
      bars = sndAt.phrase.bars
    }
    let ci = info
    if (CUE_FORCE && info !== null) {
      cueInfo.index = info.index
      cueInfo.emotion = info.emotion
      cueInfo.technique = CUE_FORCE
      ci = cueInfo
    }
    updateCues(cues, heardS, ci, progress, bars)
    // On the way to a world is not yet there.
    if (info !== null && info.slot !== 'T') rememberWorld(info.family)
    // A discovery is named when its phrase is heard, and remembered for good.
    if (info !== null && info.discovered && info.index !== announcedPhrase) {
      announcedPhrase = info.index
      rememberDiscovery(info.recipe)
      if (tutorial !== null) announce(tutorial, heardS, RECIPES[info.recipe].line)
    }
    if (running || audio === null) sceneryMs += Math.min(100, Math.max(0, frameDt))
    updateAwakening(awakening, Math.min(0.1, frameDt / 1000), info, progress, world)
    updateSynesthesia(synesthesia, Math.min(0.1, frameDt / 1000), info !== null ? sndAt.phrase : null, sndAt.tick, awakening.value, ABSTRACT_FIXED)
    if (scenery.menu !== (audio === null)) { scenery.menu = audio === null; scenery.growthOverride = scenery.menu && !PARAMS.has('grow') ? 0.9 : PARAMS.has('grow') ? Number(PARAMS.get('grow')) : -1; scenery.started = false; scenery.count = 0 }
    // The journey rushes on transitions, and runs faster while the player flows.
    updateScenery(scenery, sceneryMs, info, bpm, world !== null ? world.dynamics : 0.5, 3 * awakening.rush + (world !== null ? paceFor(world.flow) - 0.55 * world.hush : 0) + styleView.surge)
    const off = OFF_FIXED | (bench !== null ? benchOff(bench) : 0)
    const rung = gfxRung(gfx)
    const sceneryCount = SCENERY_ON && (off & OFF_SCENERY) === 0 ? writeScenery(scenery, sceneryInst, MAX_SCENERY, rung.thin) : 0
    skyData[0] = t / 1000
    skyData[2] = ui.canvas.width / ui.canvas.height
    skyData[3] = world !== null ? world.dynamics : 0.5
    // Cues bend the realm colours: hue (lift), light (riser, pedal), warmth (amen).
    // Return (recipe): the place the theme comes home to has changed its colours.
    const hue = cues.hue + (world !== null ? RETURN_HUE * world.back : 0)
    for (let i = 0; i < 3; i++) hueRotateInto(look, i * 3, hue, graded, i * 3)
    const glowMax = Math.max(graded[3], graded[4], graded[5])
    for (let c = 0; c < 3; c++) {
      graded[3 + c] = (graded[3 + c] + (GOLD[c] * glowMax - graded[3 + c]) * cues.warm) * cues.light
      skyData[4 + c] = Math.max(0, graded[c])
      skyData[8 + c] = Math.max(0, graded[3 + c])
      skyData[12 + c] = Math.max(0, graded[6 + c])
      skyData[16 + c] = scenery.weights[c]
    }
    menuNow = audio === null ? 1 : Math.max(0, menuNow - Math.min(0.1, frameDt / 1000) / 4)
    const awakeShown = Math.max(awakening.value, 0.85 * menuNow)
    // Unawakened, the place is muted: colour drains toward grey (the beings keep theirs).
    const mistAmt = 1 - Math.max(0, Math.min(1, (awakeShown - 0.12) / 0.48))
    const sat = 1 - 0.72 * mistAmt
    // The rate of success colours the world: failing greys and dims it, flowing
    // makes it vivid and bright (the same mood the music follows).
    const mood = world !== null ? world.mood : 0
    const moodSat = 1 + 0.35 * mood
    const moodLight = 1 + 0.2 * mood
    for (let k = 4; k < 16; k += 4) {
      const lum = 0.3 * skyData[k] + 0.59 * skyData[k + 1] + 0.11 * skyData[k + 2]
      for (let c = 0; c < 3; c++) skyData[k + c] = (lum + (skyData[k + c] - lum) * sat * moodSat) * (k === 8 ? moodLight : 1)
    }
    skyData[19] = scenery.travel
    skyData[24] = awakeShown
    skyData[25] = awakening.rush
    for (let k = 0; k < 3; k++) {
      const o = k * 3
      const lum = 0.3 * synesthesia.colours[o] + 0.59 * synesthesia.colours[o + 1] + 0.11 * synesthesia.colours[o + 2]
      for (let c = 0; c < 3; c++) skyData[28 + k * 4 + c] = Math.max(0, (lum + (synesthesia.colours[o + c] - lum) * moodSat) * moodLight)
    }
    for (let k = 28; k < 40; k += 4) graceColour(skyData, k)
    skyData[35] = world !== null ? world.flow : 0 // the streak: tunnel pulse (kiai)
    skyData[39] = world !== null ? world.cx : 0 // the tunnel leans as the player steers
    // Opening (recipe): the tunnel opens onto the place for the reprise's last bar.
    skyData[31] = synesthesia.abstract * (1 - 0.85 * (world !== null ? world.open : 0))
    updateLandmarks(info, Math.min(0.1, frameDt / 1000))
    for (let c = 0; c < 3; c++) skyData[20 + c] = landmarks[c]
    skyData[23] = rung.detail
    for (let c = 0; c < 4; c++) { skyData[44 + c] = scenery.weights[3 + c]; skyData[48 + c] = landmarks[3 + c] }
    skyData[26] = off & 3 // sky feature bits: colour field, place
    // The horizon leans with the steering and along the path (small: comfort first).
    const steer = world !== null ? world.cx : 0
    leanNow += (-0.09 * steer - leanNow) * (1 - Math.exp(-Math.min(0.1, frameDt / 1000) * 1.6))
    skyData[27] = leanNow + 0.045 * Math.sin(scenery.travel * 1.7) - 0.14 * leanOf(input.roll) + styleView.lilt // and with the phone, as through a window
    updateStyleView(styleView, Math.min(0.1, frameDt / 1000), info, info !== null ? sndAt.tick : 0, scorePulse(), instances, count, skyData[27], skyData[2], ui.canvas.height, skyData, 28)
    skyData[1] = styleView.light
    skyData.set(styleView.data, STYLE_AT)
    // The conductor lights what it passes.
    skyData[40] = steer
    skyData[41] = world !== null ? world.cy : 0
    skyData[42] = world !== null ? 0.35 + 0.65 * world.dynamics : 0
    // The peak of a turn opens the sky, and it closes slowly over the phrase.
    const peakTo = info !== null && info.peak ? 1 - 0.75 * progress : 0
    peakNow += (peakTo - peakNow) * (1 - Math.exp(-Math.min(0.1, frameDt / 1000) * (peakTo > peakNow ? 5 : 1.2)))
    skyData[43] = peakNow
    gpu.samples = bench !== null && benchFull(bench) ? 4 : (off & OFF_SMOOTH) === 0 ? rung.msaa : 1
    gpu.mirror = (off & OFF_MIRROR) === 0
    let grade = null
    // A milestone flashes the picture briefly, on its frame.
    const msAge = running && world !== null ? heardS - world.milestoneAt / audio.sr : 9
    const msFlash = msAge >= 0 && msAge < 0.9 ? 0.12 * (1 - msAge / 0.9) : 0
    if ((off & OFF_GRADE) === 0 && (cues.flash > 0.003 || msFlash > 0 || cues.vignette > 0.01 || cues.dim < 0.995 || (world !== null && world.hush > 0.01))) {
      gradeData[0] = skyData[2]
      gradeData[1] = Math.min(1, cues.flash + msFlash)
      // Stillness closes the picture around the light.
      const hush = world !== null ? world.hush : 0
      gradeData[2] = cues.vignette + (0.7 - cues.vignette) * hush * 0.8
      gradeData[3] = cues.dim * (1 - 0.22 * hush)
      for (let c = 0; c < 3; c++) gradeData[4 + c] = 0.35 + 0.65 * skyData[8 + c] / Math.max(1e-3, glowMax * cues.light)
      grade = gradeData
    }
    let starCount = 0
    if (starfield !== null && running && (off & OFF_STARS) === 0) {
      starCount = writeStars(starfield, heardS * audio.sr, starInst, MAX_STARS, 0.6 + 0.4 * palette[12], 0.6 + 0.4 * palette[13], 0.6 + 0.4 * palette[14], skyData[1], awakening.value, t / 1000, 0.35 + 0.65 * synesthesia.abstract)
    }
    drawFrame(gpu, skyData, sceneryInst, sceneryCount, instances, (off & OFF_BEINGS) === 0 ? count : 0, skyData[2], t / 1000, grade, starInst, starCount, (off & OFF_STYLE) === 0 ? styleView : null)
  }
}

function percentile(sorted, n, q) {
  return sorted[Math.min(n - 1, Math.floor(q * n))]
}

function renderDiag() {
  if (ui.panel.classList.contains('hidden')) return
  const missing = []
  if (!caps.secure) missing.push('secure context')
  if (!caps.adapter) missing.push('WebGPU')
  if (!caps.worklet) missing.push('AudioWorklet')
  const lines = []
  lines.push(missing.length ? `DEVICE CHECK: FAIL (missing ${missing.join(', ')})` : 'DEVICE CHECK: OK (WebGPU + AudioWorklet available)')
  lines.push(`secure context  ${caps.secure ? 'yes' : 'no'}`)
  lines.push(`WebGPU          ${caps.adapter ? 'yes' : 'no'}${caps.gpuError ? ' — ' + caps.gpuError : ''}`)
  if (caps.adapter) {
    lines.push(`  adapter       ${caps.adapterInfo}`)
    lines.push(`  features      ${caps.features}`)
    lines.push(`  maxTexture2D  ${caps.maxTex}`)
  }
  lines.push(`AudioWorklet    ${caps.worklet ? 'yes' : 'no'}${caps.audioError ? ' — ' + caps.audioError : ''}`)
  lines.push(`orchestra       ${sampleStatus.state === 'ready' ? `recorded (VSCO 2 CE, ${sampleStatus.loaded} instruments)` : sampleStatus.state === 'loading' ? `loading recordings ${sampleStatus.loaded}/${sampleStatus.total || '?'}` : sampleStatus.state === 'none' ? 'synthesized (no sample pack found)' : 'synthesized'}`)
  if (audio !== null) {
    const c = audio.ctx
    lines.push(`  state ${c.state}, ${c.sampleRate} Hz, base ${(1000 * (c.baseLatency || 0)).toFixed(1)} ms, output ${c.outputLatency === undefined ? 'n/a' : (1000 * c.outputLatency).toFixed(1) + ' ms'}`)
    lines.push(`  phrases ${audio.sched.phrasesStarted}`)
    if (audioStats !== null) {
      const s = audioStats
      lines.push(`  voices max ${s.maxActive}, stolen ${s.stolen}, late ${s.late}, dropped ${s.dropped}, pending max ${s.maxPending}, non-finite ${s.nonFinite}`)
    }
  }
  const n = frameFilled
  if (n > 10) {
    frameSorted.set(frameMs)
    const view = frameSorted.subarray(0, n)
    view.sort()
    lines.push(`frame ms        p50 ${percentile(view, n, 0.5).toFixed(1)}  p95 ${percentile(view, n, 0.95).toFixed(1)}  p99 ${percentile(view, n, 0.99).toFixed(1)}  (last ${n})`)
    lines.push(`long frames     ${longFrames} over ${LONG_FRAME_MS} ms since load`)
  }
  lines.push(`refresh         ${pacer.refreshMs > 0 ? (1000 / pacer.refreshMs).toFixed(0) + ' Hz' : 'measuring'}, drawing ${pacer.every === 1 ? 'every one' : `1 in ${pacer.every}`}`)
  lines.push(`display         dpr ${window.devicePixelRatio}, css ${innerWidth}x${innerHeight}, render ${ui.canvas.width}x${ui.canvas.height} (scale ${gfxRung(gfx).scale})`)
  lines.push(`awakening       ${AWAKE_STAGES[awakeStage(awakening.value)]} ${awakening.value.toFixed(2)} (target ${awakening.target.toFixed(2)})${awakening.pinned ? ', fixed by ?awake' : ''}; rush ${awakening.rush.toFixed(2)}; stars ${starfield !== null ? starfield.count : 0}; abstraction ${synesthesia.abstract.toFixed(2)}${ABSTRACT_FIXED >= 0 ? ' (fixed)' : ''}`)
  if (world !== null) {
    const f = world.flowStats
    lines.push(`flow            combo ${world.combo} (best ${world.bestCombo}${world.record ? ', beating it' : ''}), pace +${Math.round(100 * paceFor(world.flow))}%, mood ${world.mood.toFixed(2)}, challenge ${world.challenge.toFixed(2)}; caught ${f.caught} (perfect ${f.perfect}, from above ${f.above}, below ${f.below}), missed ${f.missed}`)
    const ps = world.playStats
    lines.push(`conducting      cued ${ps.cued}, self-entries ${ps.selfEntries}; responses ${ps.responses} (${ps.responseNotes} notes); sway ${world.sway.toFixed(2)} (${world.swayLayers} layers), sweeps ${ps.sweeps}, breakdowns ${ps.stills}; milestones ${ps.milestones}; riding ${world.riding.toFixed(2)}${world.pathOn ? '' : ' (no path: resting)'}`)
  }
  if (audio !== null && !audio.director.baseline) {
    const dd = audio.director
    const recent = dd.log.slice(-4).map((x) => `${x.slot}${x.intent ? ':' + x.intent : ''}`).join(' ')
    lines.push(`recipes         atlas ${dd.unlocked.join(', ') || 'empty'}${ATLAS_OFF ? ' (?atlas=0)' : ''}${RECIPE_FORCE ? `, forced ${RECIPE_FORCE}` : ''}; levels f${dd.levels.foundation} t${dd.levels.texture} o${dd.levels.ornament}; pending ${dd.pending || '-'}; answer ${dd.answer ? 'yes' : 'no'}, swell ${dd.swell ? 'yes' : 'no'}; planned ${recent}; journey ${dd.inputs.length} phrases`)
  }
  lines.push(`graphics        ${gfxRung(gfx).name} (rung ${gfx.rung} of 0..${GFX_RUNGS.length - 1}, ${gfx.auto ? 'automatic' : 'held'}): ${gfx.reason}; ${gfx.downs} down, ${gfx.ups} up${gfx.auto ? `; last window ${Math.round(gfx.lastShare * 100)}% slow` : ''}`)
  if (OFF_FIXED !== 0) lines.push(`features off    ${OFF_NAMES.filter((_, i) => OFF_FIXED & (1 << i)).join(', ')}`)
  if (bench !== null) {
    lines.push(`GPU timestamps  ${gpu !== null && gpu.timing !== null ? 'yes' : 'not offered by this browser (frame intervals only)'}`)
    for (const l of benchLines(bench)) lines.push(l)
  }
  lines.push(`browser         ${navigator.userAgent}`)
  ui.diag.textContent = lines.join('\n')
}

function showNote(text) {
  ui.overlay.classList.remove('gone')
  ui.start.hidden = true
  ui.note.textContent = text
}

// ---------- Main menu: version, updates, tutorial ----------

// BUILD_INFO is injected by the build ({ commit, date }); the published site
// carries the same in version.json, so Update can tell whether a newer build exists.
const BUILD = typeof BUILD_INFO !== 'undefined' ? BUILD_INFO : { commit: 'dev', date: '' }
ui.version.textContent = `build ${BUILD.commit}${BUILD.date ? ' · ' + BUILD.date : ''}`
let updateTo = null

ui.update.addEventListener('click', async () => {
  if (updateTo !== null) {
    // Load the new build past every cache: a fresh query string for the page.
    const q = new URLSearchParams(location.search)
    q.set('v', updateTo)
    location.replace(`${location.pathname}?${q}${location.hash}`)
    return
  }
  ui.update.disabled = true
  ui.update.textContent = 'Checking…'
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) throw new Error(String(r.status))
    const v = await r.json()
    if (v.commit && v.commit !== BUILD.commit) {
      updateTo = v.commit
      ui.update.textContent = `Update to ${v.commit}`
    } else ui.update.textContent = 'Up to date'
  } catch {
    ui.update.textContent = 'No update info here'
  }
  ui.update.disabled = false
})

ui.relearn.addEventListener('click', () => {
  try {
    localStorage.removeItem(TUTORIAL_KEY)
    localStorage.removeItem(LESSONS_KEY)
    localStorage.removeItem(KNOWN_KEY)
  } catch {}
  ui.relearn.textContent = 'Tutorial on next play'
})

const tiltLabel = () => { ui.tilt.textContent = tilt.enabled ? 'Tilt on' : 'Tilt off' }
tiltLabel()
ui.tilt.addEventListener('click', () => {
  tilt.enabled = !tilt.enabled
  tiltLabel()
  try { localStorage.setItem(TILT_KEY, tilt.enabled ? 'on' : 'off') } catch {}
})
ui.pieces.hidden = pieces.length === 0 && bloomsFound.length === 0 && PIECE === null
ui.pieces.addEventListener('click', () => { if (SHARED && PIECE !== null) openPiece(null); else showAtlas(ui.atlas.classList.contains('hidden')) })
if (bloomsFound.length > 0) ui.pieces.textContent = `Your peaks: ${bloomsFound.length} of ${BLOOM_IDS.length}`
// A touched light shows its world behind the menu at once.
if (PIECE === null && !SHARED) {
  drawWorlds(ui.worlds, worldsReached, startFamily, (id) => {
    startFamily = id
    scenery.start = REALMS.indexOf(FAMILIES[id].realm)
    scenery.started = false
    scenery.count = 0
    look.set(LOOKS[id]) // the place changes at once, so its colours do too
  })
}
if (PIECE !== null) {
  ui.start.textContent = 'Listen'
  ui.note.textContent = PIECE.title
}
if (SHARED) {
  ui.note.textContent = PIECE === null ? 'This link is damaged or incomplete, so its piece cannot be played. You can play your own.' : `Someone sent you a piece: ${PIECE.title}.${PIECE.changed ? ' It was made with another version of the game, so it may sound different.' : ''}`
  if (PIECE !== null) {
    ui.pieces.hidden = false
    ui.pieces.textContent = 'Play your own'
    ui.relearn.hidden = true
  }
}

// ---------- Boot ----------

ui.start.addEventListener('click', async () => {
  ui.start.disabled = true
  try {
    listenToTilt() // first: an iPhone allows asking only straight from the tap
    await startAudio()
    ui.overlay.classList.add('gone')
    showAtlas(false)
    ui.pause.hidden = false
    world = createWorld({ seed: SEED, sampleRate: audio.sr })
    manner = createManner()
    if (PEAK_SOON) world.ring = 1
    world.dialSoon = PARAMS.get('dial') === '1' // review aid: a dial in every phrase that has room
    starfield = createStarfield({ sampleRate: audio.sr })
    // Buttons remain only as a developer fallback (?buttons=1); play happens in the world.
    if (PARAMS.get('buttons') === '1') {
      ui.conductor.classList.remove('hidden')
      renderConductor()
    }
    tutorial = createTutorial({ active: !audio.director.baseline && PIECE === null && tutorialWanted(), lessons: !audio.director.baseline && tutorialWanted(LESSONS_KEY), known: audio.director.baseline ? 15 : knownCaptions() })
    knownSaved = tutorial.known
    // ?diag=1 and ?bench=1 open the diagnostics once the game runs; before, they would cover the Play button.
    if (PARAMS.get('diag') === '1' || bench !== null) {
      ui.panel.classList.remove('hidden')
      renderDiag()
    }
    world.first = tutorial.active
  } catch (err) {
    caps.audioError = String(err && err.message ? err.message : err)
    showNote(`Audio could not start: ${caps.audioError}`)
  }
})

for (const intent of INTENTS) intentButtons[intent].addEventListener('click', () => onIntent(intent))

// Steering: a finger anywhere (or a mouse) moves the conductor light.
ui.canvas.addEventListener('pointerdown', (e) => {
  pointerDown = true
  pointerDownAt = performance.now()
  ui.canvas.setPointerCapture(e.pointerId)
  pointerToWorld(e)
})
ui.canvas.addEventListener('pointermove', (e) => {
  if (pointerDown || e.pointerType === 'mouse') {
    pointerToWorld(e)
    if (e.pointerType === 'mouse') lastMouseMove = performance.now()
  }
})
const release = () => {
  pointerDown = false
}
ui.canvas.addEventListener('pointerup', release)
ui.canvas.addEventListener('pointercancel', release)
ui.travel.addEventListener('click', onTravel)

// Pause and resume: the output fades over about 30 ms before the context is
// suspended, and fades back in after it resumes, so neither cuts a waveform.
// The transport is frozen while suspended, so the music continues on its
// committed timeline. A newer request cancels an older one still fading.
let pauseSeq = 0

async function suspendFaded() {
  const seq = ++pauseSeq
  const g = audio.out.gain
  const now = audio.ctx.currentTime
  g.cancelScheduledValues(now)
  g.setValueAtTime(g.value, now)
  g.setTargetAtTime(0, now, PAUSE_FADE_TAU)
  await new Promise((resolve) => setTimeout(resolve, PAUSE_FADE_MS))
  if (seq === pauseSeq) await audio.ctx.suspend()
}

async function resumeFaded() {
  const seq = ++pauseSeq
  await audio.ctx.resume()
  if (seq !== pauseSeq) return
  const g = audio.out.gain
  const now = audio.ctx.currentTime
  g.cancelScheduledValues(now)
  g.setValueAtTime(g.value, now)
  g.setTargetAtTime(1, now, PAUSE_FADE_TAU)
}

ui.pause.addEventListener('click', () => {
  if (audio === null) return
  audio.paused = !audio.paused
  ui.pause.textContent = audio.paused ? 'Resume' : 'Pause'
  showAtlas(audio.paused)
  ui.tilt.hidden = !audio.paused || !tilt.on
  if (audio.paused) { saveLastJourney(); suspendFaded() } else resumeFaded()
})

window.addEventListener('pagehide', saveLastJourney)

document.addEventListener('visibilitychange', () => {
  if (audio === null || audio.paused) return
  if (document.hidden) { saveLastJourney(); suspendFaded() } else resumeFaded()
})

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || (e.key === ' ' && e.target instanceof HTMLButtonElement)) return
  if (e.key === '1') onIntent('foundation')
  else if (e.key === '2') onIntent('texture')
  else if (e.key === '3') onIntent('ornament')
  else if (e.key === 't') onTravel()
  else if (e.key === ' ') ui.pause.click()
})

ui.diagToggle.addEventListener('click', () => {
  ui.panel.classList.toggle('hidden')
  renderDiag()
})

ui.auditionToggle.addEventListener('click', () => {
  ui.audition.classList.toggle('hidden')
  renderAudition(null)
})

ui.copy.addEventListener('click', () => {
  if (navigator.clipboard) navigator.clipboard.writeText(ui.diag.textContent).catch(() => {})
})

buildAuditionControls()
renderAudition(null)
ui.panel.classList.add('hidden')

setInterval(() => {
  updateNowPlaying()
  if (!ui.audition.classList.contains('hidden') && audio !== null) renderAudition(null)
}, UI_INTERVAL_MS)

initGpu()
  .then((g) => {
    gpu = g
  })
  .catch((err) => {
    caps.webgpu = false
    caps.gpuError = String(err && err.message ? err.message : err)
    ui.panel.classList.remove('hidden')
  })
  .finally(() => {
    renderDiag()
    setInterval(renderDiag, 500)
    requestAnimationFrame(frame)
  })
