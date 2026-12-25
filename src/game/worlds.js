import { FAMILY_ORDER } from '../music/families.js'

// The worlds a player has reached (docs/design-cards/seven-worlds.md): kept
// between journeys, and each of them can begin the next one.

export const WORLD_NAMES = {
  lumen: 'Genesis', river: 'Living Forest', vault: 'Crystalline Cathedral', knot: 'Impossible Garden',
  abyss: 'Singularity', weave: 'Infinite Mind', home: 'Transcendence',
}
// One light each, in the world's own colour.
const WORLD_LIGHTS = { lumen: '#ffb98a', river: '#6ff0c4', vault: '#a99cff', knot: '#ff9e8c', abyss: '#ff7a33', weave: '#e07bff', home: '#ffd98a' }

// Stored as a JSON list of family ids; anything malformed reads as none.
export function parseWorlds(text) {
  if (typeof text !== 'string' || text.length > 400) return []
  let list
  try { list = JSON.parse(text) } catch { return [] }
  return Array.isArray(list) ? FAMILY_ORDER.filter((id) => list.includes(id)) : []
}

// The row on the start screen: a light for every world, dim until it was reached.
// It stays away until there is a choice.
export function drawWorlds(root, reached, chosen, onChoose) {
  root.hidden = reached.length < 2
  root.replaceChildren()
  if (root.hidden) return
  const line = document.createElement('p')
  line.setAttribute('role', 'status')
  line.textContent = `Begin in: ${WORLD_NAMES[chosen]}`
  const row = document.createElement('div')
  for (const id of FAMILY_ORDER) {
    const known = reached.includes(id)
    const b = document.createElement('button')
    b.type = 'button'
    b.style.setProperty('--light', WORLD_LIGHTS[id])
    b.setAttribute('aria-label', known ? `Begin in ${WORLD_NAMES[id]}` : 'A world not reached yet')
    b.setAttribute('aria-pressed', String(id === chosen))
    b.disabled = !known
    b.addEventListener('click', () => {
      for (const o of row.children) o.setAttribute('aria-pressed', String(o === b))
      line.textContent = `Begin in: ${WORLD_NAMES[id]}`
      onChoose(id)
    })
    row.append(b)
  }
  root.append(line, row)
}
