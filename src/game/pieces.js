import { journeyError } from '../music/director.js'
import { BLOOMS, BLOOM_IDS, BLOOM_PAIRS } from '../music/blooms.js'
import { BANDS } from '../music/band.js'

// Finished pieces (docs/design-cards/blooms.md): each turn that reached its peak
// is kept as the journey that led to it and the phrases it spans, and can be
// heard again. Pure: main.js does the storing.

export const PIECES_MAX = 12
const PIECES_MAX_CHARS = 1500000

// journey: saveJourney's result; from, to: the turn's phrases, the rest included.
// Null when the journey can no longer be replayed from its start.
export function makePiece({ journey, from, to, bloom, peak, place, style, at }) {
  if (!journey.complete || journey.inputs.length <= to || from > to) return null
  return { id: at, title: pieceTitle({ bloom, peak, place, style }), bloom: bloom || null, from, to, journey: { ...journey, inputs: journey.inputs.slice(0, to + 1) } }
}

export function pieceTitle({ bloom, peak, place, style }) {
  const name = bloom ? BLOOMS[bloom].name : peak === 'set' ? 'Full band' : 'Quiet turn'
  return [name, place, style].filter(Boolean).join(' · ')
}

// The newest first; the oldest make room, but never the last piece of a peak.
export function addPiece(pieces, piece) {
  const all = [piece, ...pieces]
  while (all.length > PIECES_MAX) {
    let i = all.length - 1
    while (i > 0 && all[i].bloom && all.findIndex((p) => p.bloom === all[i].bloom) === i) i--
    all.splice(i > 0 ? i : all.length - 1, 1)
  }
  return all
}

// The nine peaks, row by row: a pair of shapes down, a band across. state:
// 'found' (piece: the newest that has it, or null), 'clue' or 'gate', for a
// band that has neither played nor given a peak.
export function collection(found, pieces, bandNow) {
  return BLOOM_PAIRS.flatMap((pair) => BANDS.map((band) => {
    const id = `${band}-${pair}`
    const state = found.includes(id) ? 'found' : band === bandNow || found.some((f) => f.startsWith(`${band}-`)) ? 'clue' : 'gate'
    return { id, band, pair, state, piece: pieces.find((p) => p.bloom === id) || null }
  }))
}

// Anything malformed is left out.
export function parsePieces(text) {
  if (typeof text !== 'string' || text.length > PIECES_MAX_CHARS) return []
  let list
  try { list = JSON.parse(text) } catch { return [] }
  if (!Array.isArray(list)) return []
  return list.filter((p) => p && Number.isSafeInteger(p.id) && typeof p.title === 'string' && p.title.length <= 120 &&
    journeyError(p.journey) === null && Number.isInteger(p.from) && Number.isInteger(p.to) && p.from >= 0 && p.from <= p.to && p.to < p.journey.inputs.length).slice(0, PIECES_MAX)
    // Pieces kept before the collection carry their peak only in the title.
    .map((p) => ({ ...p, bloom: BLOOM_IDS.includes(p.bloom) ? p.bloom : BLOOM_IDS.find((id) => p.title.startsWith(`${BLOOMS[id].name} · `)) || null }))
}
