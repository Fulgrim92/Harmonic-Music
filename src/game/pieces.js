import { journeyError } from '../music/director.js'
import { BLOOMS } from '../music/blooms.js'

// Finished pieces (docs/design-cards/blooms.md): each turn that reached its peak
// is kept as the journey that led to it and the phrases it spans, and can be
// heard again. Pure: main.js does the storing.

export const PIECES_MAX = 12
const PIECES_MAX_CHARS = 1500000

// journey: saveJourney's result; from, to: the turn's phrases, the rest included.
// Null when the journey can no longer be replayed from its start.
export function makePiece({ journey, from, to, bloom, peak, place, style, at }) {
  if (!journey.complete || journey.inputs.length <= to || from > to) return null
  const name = bloom ? BLOOMS[bloom].name : peak === 'set' ? 'Full band' : 'Quiet turn'
  return { id: at, title: [name, place, style].filter(Boolean).join(' · '), from, to, journey: { ...journey, inputs: journey.inputs.slice(0, to + 1) } }
}

// The newest first; the oldest make room.
export function addPiece(pieces, piece) {
  return [piece, ...pieces].slice(0, PIECES_MAX)
}

// Anything malformed is left out.
export function parsePieces(text) {
  if (typeof text !== 'string' || text.length > PIECES_MAX_CHARS) return []
  let list
  try { list = JSON.parse(text) } catch { return [] }
  if (!Array.isArray(list)) return []
  return list.filter((p) => p && Number.isSafeInteger(p.id) && typeof p.title === 'string' && p.title.length <= 120 &&
    journeyError(p.journey) === null && Number.isInteger(p.from) && Number.isInteger(p.to) && p.from >= 0 && p.from <= p.to && p.to < p.journey.inputs.length).slice(0, PIECES_MAX)
}
