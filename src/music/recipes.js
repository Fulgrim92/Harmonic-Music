// Discovery recipes (design doc §9; docs/design-cards/discovery-recipes.md):
// combinations of the player's own acts that become a composition technique and
// a world phenomenon. Pure: no DOM, no clock.

export const RECIPE_IDS = ['counterpoint', 'mirror', 'opening', 'echoes', 'undertow', 'return']

export const RECIPES = {
  counterpoint: {
    name: 'Counterpoint',
    clue: 'Two voices are waiting to be woven: strings and a star.',
    how: 'The crystal and the star together: the counter-line answers the melody in canon.',
    line: 'Discovered: Counterpoint. Strings and star became two voices.',
    idiom: 'canon',
  },
  mirror: {
    name: 'Mirror',
    clue: 'Answer the quiet bar while the star still shines.',
    how: 'An answer in the quiet bar with the star: the melody returns upside down.',
    line: 'Discovered: Mirror. Your answer turned the melody upside down.',
    transform: 'inversion',
  },
  opening: {
    name: 'Opening',
    clue: 'Hold the swell over deep ground as the theme comes home.',
    how: 'The low orb and a held swell into a reprise: suspensions resolve and the world opens.',
    line: 'Discovered: Opening. Held tension resolved, and the world opened.',
    idiom: 'suspension',
  },
  echoes: {
    name: 'Echoes',
    clue: 'Let the star shine twice, then answer the quiet bar.',
    how: 'An answer in the quiet bar with two stars: the harp repeats in time, arch behind arch.',
    line: 'Discovered: Echoes. The harp repeats in time, arch behind arch.',
    idiom: 'echoes',
  },
  undertow: {
    name: 'Undertow',
    clue: 'Deep ground and a star pull against each other.',
    how: 'The low orb and the star together: the bass leaves the beat and pulls at the ground.',
    line: 'Discovered: Undertow. The bass left the beat, and the ground pulls.',
    idiom: 'offbeat',
  },
  return: {
    name: 'Return',
    clue: 'Hold the swell over the crystal as the theme comes home.',
    how: 'The crystal and a held swell into a reprise: the same melody over new harmony.',
    line: 'Discovered: Return. The same melody came home to a changed place.',
    transform: 'newHarmony',
  },
}

// The recipe the player's acts complete for this phrase, or null. intent: the
// intent committed with this phrase; levels: after committing it; answer: the
// player answered (3+ notes) in the last quiet bar; swell: they hold the swell.
export function triggeredRecipe(slotBase, intent, levels, answer, swell) {
  if (slotBase === 'T' || slotBase === 'C') return null
  if ((intent === 'texture' && levels.ornament > 0) || (intent === 'ornament' && levels.texture > 0)) return 'counterpoint'
  if (answer && levels.ornament > 0) return 'mirror'
  if (slotBase === 'R' && levels.foundation > 0 && swell) return 'opening'
  return null
}

// Every recipe the player's acts complete for this phrase, the first three in
// the order above. Journeys composed by the first rules know only that one.
export function completedRecipes(slotBase, intent, levels, answer, swell) {
  if (slotBase === 'T' || slotBase === 'C') return []
  const out = []
  const first = triggeredRecipe(slotBase, intent, levels, answer, swell)
  if (first !== null) out.push(first)
  if (answer && levels.ornament >= 2) out.push('echoes')
  if ((intent === 'foundation' && levels.ornament > 0) || (intent === 'ornament' && levels.foundation > 0)) out.push('undertow')
  if (slotBase === 'R' && levels.texture > 0 && swell) out.push('return')
  return out
}

// One of the completed recipes: one not discovered yet, else the one heard
// longest ago. at: phrase index of each recipe's last use.
export function chooseRecipe(completed, unlocked, at) {
  let best = null
  for (const id of completed) {
    if (!unlocked.includes(id)) return id
    if (best === null || (at[id] ?? -99) < (at[best] ?? -99)) best = id
  }
  return best
}

// Undertow needs a beat to pull against; Drift has none.
export const recipeFits = (id, pulse) => id !== 'undertow' || pulse !== 'drift'

// Repertoire: in development phrases the composer may use a discovered recipe
// on its own. r: a draw in [0, 1) from a stream separate from the phrase's own.
export const REPERTOIRE_CHANCE = 0.35
export function repertoireRecipe(slotBase, unlocked, r) {
  if (slotBase !== 'Dev' || unlocked.length === 0 || r >= REPERTOIRE_CHANCE) return null
  return unlocked[Math.min(unlocked.length - 1, Math.floor((r / REPERTOIRE_CHANCE) * unlocked.length))]
}

// The atlas as stored: { v: 1, found: [ids in discovery order] }. Anything
// malformed, unknown or oversized reads as an empty atlas.
export const ATLAS_VERSION = 1
const ATLAS_MAX_CHARS = 2000
export function parseAtlas(text) {
  if (typeof text !== 'string' || text.length > ATLAS_MAX_CHARS) return []
  let o
  try { o = JSON.parse(text) } catch { return [] }
  if (!o || o.v !== ATLAS_VERSION || !Array.isArray(o.found)) return []
  const out = []
  for (const id of o.found) if (RECIPE_IDS.includes(id) && !out.includes(id)) out.push(id)
  return out
}
export function atlasJson(found) {
  return JSON.stringify({ v: ATLAS_VERSION, found: found.filter((id) => RECIPE_IDS.includes(id)) })
}
