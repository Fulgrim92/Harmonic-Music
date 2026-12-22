import { BLOOMS, BLOOM_KINDS, bloomClue } from '../music/blooms.js'
import { CARD_TITLES } from '../music/gates.js'
import { BANDS } from '../music/band.js'
import { RECIPES, RECIPE_IDS } from '../music/recipes.js'
import { collection } from './pieces.js'

// The atlas on the pause screen and the menu: the nine peaks, the finished
// pieces to hear and send, and the discoveries (docs/design-cards/collection-and-sharing.md).
// DOM only; main.js gives it the state and does what is asked.

const make = (tag, className, text) => {
  const e = document.createElement(tag)
  if (className) e.className = className
  if (text) e.textContent = text
  if (tag === 'button') e.type = 'button'
  return e
}

// state: { found, pieces, bandNow, recipes, listening }, the last one the piece being heard or null.
// act: { close, play, open(piece), link(piece) -> text, file(piece, onProgress) -> File, send(file) -> text }
export function drawAtlas(root, { found, pieces, bandNow, recipes, listening }, act) {
  root.replaceChildren()
  const button = (text, run, parent = root) => {
    const b = make('button', '', text)
    b.addEventListener('click', () => run(b))
    parent.append(b)
    return b
  }

  // Send a piece: a link at once, a file after it has been made. A phone shares
  // only straight from a tap, so the finished file waits for a second one.
  const sendRow = (piece, parent) => {
    const row = make('div', 'send')
    const said = make('p', 'said')
    said.setAttribute('role', 'status')
    button('Send link', async () => { said.textContent = await act.link(piece) }, row)
    let file = null
    let busy = false
    const fileButton = button('Make audio file', async (b) => {
      if (file !== null) { said.textContent = await act.send(file); return }
      if (busy) return
      busy = true
      b.setAttribute('aria-disabled', 'true') // not disabled: that would drop the keyboard's place
      said.textContent = ''
      try {
        file = await act.file(piece, (x) => { b.textContent = `Making it… ${Math.round(100 * x)}%` })
        b.textContent = 'Send audio file'
        said.textContent = 'The audio file is ready.'
      } catch (err) {
        b.textContent = 'Make audio file'
        if (err.name !== 'AbortError') said.textContent = 'The audio file could not be made on this device. The link still works.'
      }
      busy = false
      b.removeAttribute('aria-disabled')
    }, row)
    fileButton.className = 'file'
    row.append(said)
    parent.append(row)
    return row
  }

  if (act.close) button('Close', act.close)
  if (listening !== null) {
    root.append(make('h2', '', listening.title))
    sendRow(listening, root)
    button(listening.shared ? 'Play your own' : 'Back to playing', act.play)
  }

  root.append(make('h2', '', `Peaks ${found.length} of ${BANDS.length * Object.keys(BLOOM_KINDS).length}`))
  const grid = make('div', 'peaks')
  const line = make('p', 'clue')
  line.setAttribute('role', 'status')
  let hear = null
  for (const band of BANDS) grid.append(make('b', '', CARD_TITLES[band]))
  for (const c of collection(found, pieces, bandNow)) {
    const known = c.state === 'found'
    const b = make('button', `peak ${c.state}`)
    b.setAttribute('aria-label', known ? BLOOMS[c.id].name : `Not found yet, ${CARD_TITLES[c.band]}${c.state === 'clue' ? `. ${bloomClue(c.id)}` : ''}`)
    b.setAttribute('aria-pressed', 'false')
    const shapes = make('span', 'shapes')
    if (c.state !== 'gate') for (const kind of BLOOM_KINDS[c.pair]) shapes.append(make('i', kind))
    b.append(shapes, make('span', '', known ? BLOOMS[c.id].name : '?'))
    b.addEventListener('click', () => {
      for (const o of grid.querySelectorAll('.on')) { o.classList.remove('on'); o.setAttribute('aria-pressed', 'false') }
      b.classList.add('on')
      b.setAttribute('aria-pressed', 'true')
      line.textContent = known ? BLOOMS[c.id].line : c.state === 'clue' ? bloomClue(c.id) : `${CARD_TITLES[c.band]}: a gate leads there. Then its peaks can be found.`
      if (hear !== null) hear.remove()
      hear = null
      if (known && c.piece !== null) {
        hear = make('div')
        button('Hear it again', () => act.open(c.piece), hear)
        line.after(hear)
      }
    })
    grid.append(b)
  }
  line.textContent = found.length === 9 ? 'All nine found.' : 'Touch a light to see what sets it off.'
  root.append(grid, line)

  if (pieces.length) {
    root.append(make('h2', '', 'Your pieces'))
    for (const p of pieces) {
      const row = make('div', 'piece')
      button(p.title, () => act.open(p), row)
      let open = null
      const share = button('Share', () => {
        // Hidden, not removed: a file being made or ready stays.
        if (open === null) open = sendRow(p, row)
        else open.hidden = !open.hidden
        share.setAttribute('aria-expanded', String(!open.hidden))
      }, row)
      share.setAttribute('aria-expanded', 'false')
      root.append(row)
    }
  }

  root.append(make('h2', '', 'Discoveries'))
  for (const id of RECIPE_IDS) {
    const known = recipes.includes(id)
    const p = make('p', known ? '' : 'clue')
    p.append(make('b', '', known ? RECIPES[id].name : '?'), ' ', known ? RECIPES[id].how : RECIPES[id].clue)
    root.append(p)
  }
  root.scrollTop = 0
}
