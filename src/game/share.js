import { journeyError, JOURNEY_VERSION, JOURNEY_MAX_PHRASES } from '../music/director.js'
import { FAMILY_ORDER } from '../music/families.js'
import { EVENT_STRIDE } from '../shared/ids.js'

// A finished piece as text for a link (docs/design-cards/collection-and-sharing.md).
// It holds the seed and what was chosen, never the player. Pure.

// The format's own tables. Links already sent depend on them: append only.
const SHARE_VERSION = 1
const SHARE_PENDING = [null, 'foundation', 'texture', 'ornament', 'release']
const SHARE_FAMILIES = ['lumen', 'river', 'vault', 'knot', 'abyss', 'weave', 'home']
const SHARE_PULSES = ['straight', 'drift', 'swing', 'four', 'half']
const SHARE_BANDS = ['orchestra', 'combo', 'machine']
const SHARE_DIALECTS = ['romantic', 'extended', 'modal']
const SHARE_RECIPES = ['counterpoint', 'mirror', 'opening', 'echoes', 'undertow', 'return']
const SHARE_MAX_CHARS = 12000
const SHARE_MAX_PHRASES = 100 // of the piece itself; a turn has about ten
export const SHARE_KEY = '#piece='

const allWorlds = (j) => j.worlds === FAMILY_ORDER.length
const styleBytes = (x) => [SHARE_PULSES.indexOf(x.pulse || 'straight'), SHARE_BANDS.indexOf(x.band || 'orchestra') * 8 + SHARE_DIALECTS.indexOf(x.dialect || 'romantic')]

// A fingerprint of the notes, to tell when a later composer plays a link differently.
export function scorePrint(phrases) {
  let h = 0x811c9dc5
  const add = (x) => { h = Math.imul(h ^ Math.round(x * 100), 0x01000193) }
  for (const p of phrases) {
    add(p.bpm)
    for (let i = 0; i < p.eventCount * EVENT_STRIDE; i++) add(p.events[i])
  }
  return h >>> 0
}

// The piece as text, or null when it holds something the format has no room for.
export function encodePiece({ journey: j, from, to }, print) {
  const out = []
  const num = (n) => { for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128); out.push(n) }
  const inputs = j.inputs.slice(0, to + 1)
  // Moods come in hundredths; pieces kept before that need all their digits.
  const exact = inputs.some((x) => Math.round(x.mood * 100) / 100 !== x.mood)
  // The ridden half bars, for journeys that have any.
  const rides = inputs.some((x) => x.ride)
  out.push(SHARE_VERSION)
  num(j.seed)
  out.push((j.autoTravel ? 1 : 0) | (j.ensemble === 'brass' ? 2 : 0) | (j.build ? 4 : 0) | (exact ? 8 : 0) | (j.rules === 2 ? 16 : 0) | (allWorlds(j) ? 32 : 0) | (rides ? 64 : 0), SHARE_FAMILIES.indexOf(j.family))
  num(j.movementPhrases)
  // The discoveries in the order they were made: the composer picks by position.
  out.push(...styleBytes(j), j.atlas.length, ...j.atlas.map((id) => SHARE_RECIPES.indexOf(id)))
  num(from)
  num(to)
  for (let k = 0; k < 4; k++) out.push((print >>> (8 * k)) & 255)
  let last = styleBytes(j)
  for (const x of inputs) {
    const style = styleBytes(x)
    const turned = style[0] !== last[0] || style[1] !== last[1]
    if (rides) out.push(x.ride || 0)
    out.push(SHARE_PENDING.indexOf(x.pending) | (x.answer ? 8 : 0) | (x.swell ? 16 : 0) | (x.peak ? 32 : 0) | (turned ? 64 : 0) | (x.travel !== null ? 128 : 0))
    if (exact) out.push(...new Uint8Array(new Float64Array([x.mood]).buffer))
    else out.push(Math.round(x.mood * 100) + 100)
    if (turned) out.push(...style)
    if (x.travel !== null) out.push(SHARE_FAMILIES.indexOf(x.travel))
    last = style
  }
  if (out.some((b) => !(b >= 0 && b <= 255))) return null
  const text = btoa(out.map((b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  // Only what comes back the same is worth sending.
  const back = decodePiece(text)
  return back !== null && encodesAll(j, inputs, back) ? text : null
}

function encodesAll(j, inputs, back) {
  const b = back.journey
  const card = (x, y) => (x.pulse || 'straight') === y.pulse && (x.band || 'orchestra') === y.band && (x.dialect || 'romantic') === y.dialect
  return ['seed', 'family', 'autoTravel', 'movementPhrases', 'ensemble', 'idioms', 'recipe', 'rules'].every((k) => j[k] === b[k]) && !!j.build === b.build && allWorlds(j) === allWorlds(b) && card(j, b) && j.atlas.join() === b.atlas.join() &&
    inputs.every((x, i) => ['mood', 'pending', 'travel', 'answer', 'swell'].every((k) => x[k] === b.inputs[i][k]) && !!x.peak === !!b.inputs[i].peak && (x.ride || 0) === (b.inputs[i].ride || 0) && card(x, b.inputs[i]))
}

// Text from a link: { journey, from, to, print }, or null when it is damaged.
export function decodePiece(text) {
  if (typeof text !== 'string' || text.length > SHARE_MAX_CHARS || !/^[\w-]+$/.test(text)) return null
  let bytes
  try { bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)) } catch { return null }
  let at = 0
  let bad = false
  const byte = () => { if (at >= bytes.length) { bad = true; return 0 } return bytes[at++] }
  const num = () => {
    let n = 0
    for (let k = 1, i = 0; i < 8; i++, k *= 128) {
      const b = byte()
      n += (b & 127) * k
      if (b < 128) return n
    }
    bad = true
    return 0
  }
  const pick = (list, i) => { if (i >= list.length) bad = true; return list[i] }
  const style = () => { const p = byte(); const c = byte(); return { pulse: pick(SHARE_PULSES, p), band: pick(SHARE_BANDS, c >> 3), dialect: pick(SHARE_DIALECTS, c & 7) } }

  if (byte() !== SHARE_VERSION) return null
  const seed = num()
  const flags = byte()
  const family = pick(SHARE_FAMILIES, byte())
  const movementPhrases = num()
  const start = style()
  const count = byte()
  if (count > SHARE_RECIPES.length) return null
  const atlas = Array.from({ length: count }, () => pick(SHARE_RECIPES, byte()))
  const from = num()
  const to = num()
  let print = 0
  for (let k = 0; k < 4; k++) print += byte() * 256 ** k
  if (bad || from > to || to - from >= SHARE_MAX_PHRASES || to >= JOURNEY_MAX_PHRASES || (flags & ~127) !== 0) return null
  const build = (flags & 4) !== 0
  const inputs = []
  let now = start
  for (let i = 0; i <= to && !bad; i++) {
    const ride = flags & 64 ? byte() : 0
    const b = byte()
    let mood = 0
    if (flags & 8) {
      const raw = new Uint8Array(8)
      for (let k = 0; k < 8; k++) raw[k] = byte()
      mood = new Float64Array(raw.buffer)[0]
    } else mood = (byte() - 100) / 100
    if (b & 64) now = style()
    const travel = b & 128 ? pick(SHARE_FAMILIES, byte()) : null
    inputs.push({ pending: pick(SHARE_PENDING, b & 7), travel, mood, answer: (b & 8) !== 0, swell: (b & 16) !== 0, ...now, ...(build ? { peak: (b & 32) !== 0 } : {}), ...(ride ? { ride } : {}) })
  }
  if (bad || at !== bytes.length) return null
  const journey = {
    v: JOURNEY_VERSION, seed, family, autoTravel: (flags & 1) !== 0, movementPhrases, idioms: null, ensemble: flags & 2 ? 'brass' : 'orchestra', recipe: null,
    ...start, build, ...(flags & 16 ? { rules: 2 } : {}), ...(flags & 32 ? { worlds: FAMILY_ORDER.length } : {}), atlas, inputs, complete: true,
  }
  return journeyError(journey) === null ? { journey, from, to, print } : null
}
