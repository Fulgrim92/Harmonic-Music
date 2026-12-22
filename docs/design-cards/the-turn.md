# The turn: choices that count, and a peak you set off
Milestone: Infinite Score (director, 2026-12-22: "Build both together")   Status: built; listening, visual and playtest gates pending. Parent: [infinite-score.md](infinite-score.md) (Bloom). Follows [sway-sweep-stillness.md](sway-sweep-stillness.md).

## Player experience
Each turn starts with a bare band. Every second phrase you choose who joins, but there is only room for four layers, so a fifth takes the place of the oldest. Playing fills a ring on the horizon. When it is full a light rises: steer into it, the rhythm holds its breath, and the theme comes back with everything you built. Then it all falls away, the way forks, and the next piece begins.

## Why
Measured with scripted players over 20-minute journeys: 95% of picks left the arrangement as it was, every player ended with the same full set, and 34% of turns ended on their peak (0% for a player who always takes the star).

## Musical effect
| Element | What changes | When |
|---|---|---|
| **Bare start** | Melody, held chords, a held bass; drums only keep time | after each rest |
| **First pick of a shape** | Foundation: the bass moves and the full drums come in. Texture: fuller chords and high voices. Ornament: a figure | next phrase, for the whole turn |
| **Second pick** | Foundation: walking bass and a deep second voice. Texture: a counter-melody. Ornament: running figures | the same |
| **Room for four** | A fifth layer replaces the oldest. A shape already picked twice is not offered | phrase boundary |
| **The peak, set off** | The reprise in triumph, on a hit: each layer you have at its fullest, the melody doubled, and your last answer from the quiet bar | next phrase |
| **The peak, by itself** | The same reprise, gentler: the layers as they are, no hit | after 12 phrases (10 in the first turn) if the light is not taken |
| **Rest** | The layers are gone; the fork as before | after every peak |

- A turn is 10 to 14 phrases, the peak and the rest included. The light can come at the end of its 10th phrase (the 8th in the first turn).
- Triumph is kept for the peak. Outside it the music rises to tension at most.
- The reprise is kept for the peak too, except in a theme's first statement. Travel by itself waits for the rest.
- Someone who chooses nothing in a turn gets up to two layers from the composer, and the gentle peak.
- In Drift, which has no beat, Foundation adds deep held voices and Ornament sparse bells.

## World effect
- The ring: 24 lights around the horizon, in four quarters, one per layer, in that shape's colour. They light up as the ring fills and fly outward at the peak.
- The light: a gold sun alone in the sky, in a phrase with no shapes. Steering toward it hushes the rhythm; steering away brings it back.

## Pillar check
- **Every touch is a compositional act:** every offered pick now changes who plays until the turn ends.
- **Nothing sounds wrong:** the peak comes with or without you. Nothing drains the ring.
- **Not a currency:** the ring has no number, buys nothing else and is not saved.

## Budget
At most 25 more sprites (cap 192) and four more tracks in a phrase. No shader changes, so it stays independent of the visual overhaul.

## Compatibility
The rules are a director option (`build`), on in the game and off by default. Without it the output is unchanged, so journeys saved earlier replay exactly.

## Proof and test
- `tests/turn.test.mjs`; targets: at least 9 in 10 picks change who plays or what they play two phrases later; every turn peaks just before its rest; an idle turn is complete; replay is exact.

## Kill criterion
- If clearing the layers feels like losing them, one layer of the player's choice carries over.
- If the light feels like a chore, the peak comes by itself when the ring is full.
