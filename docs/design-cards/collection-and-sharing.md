# A collection to finish, a piece to send
Milestone: Infinite Score (director, 2026-12-22: "do all")   Status: built; visual, listening and phone gates pending. Builds on [blooms.md](blooms.md).

## Player experience
Nine lights wait on the pause screen. The ones you found glow and play again when you touch them; the others show what to double, or which band to look for. A piece you like goes to a friend as a link that plays it in the game, or as an audio file.

## The collection
- Three by three: the pair of shapes down, the band across. A found peak plays its newest piece.
- A clue is given for the bands that play or that already gave a peak. The others point to a gate.
- Twelve pieces are kept. The newest piece of each found peak never makes room for another.

## The link
- A piece is its seed and what was chosen, a few hundred characters behind the `#`. That part of an address is never sent to a server, and nothing in it says who made it.
- The composer in the game turns it back into the same notes. When a later version composes differently, a fingerprint of the notes in the link shows it, and the listener is told.
- Listening to a shared piece finds nothing for the collection: a peak has to be set off.
- The tables in `src/game/share.js` only ever grow at the end, or old links change their meaning.

## The audio file
Rendered on the phone by the game's own engine, Opus in Ogg (WAV where the browser cannot encode). It keeps the piece whatever later versions do. What was added live (touched notes, sweeps, leaning) is in neither.

## Pillar check
- **Not a score:** it counts what was found, never how well or how fast.

## Budget
No cost while playing: links and files are made only on the pause screen and the menu, and resuming cancels a file in progress. Page size: see DECISIONS.md.

## Proof and test
`tests/share.test.mjs`: a link gives back the same notes; damaged links are refused; a fixed link pins the format. `tests/export.test.mjs`: the file is what the engine plays.

## Kill criterion
If nobody opens the pause screen to look for the next peak, the collection moves into the rest at the end of a turn.
