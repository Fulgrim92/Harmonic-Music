# Review: seven worlds
Card: [seven-worlds.md](../design-cards/seven-worlds.md)

## What changed
Four new worlds with their own music and place, a journey through all seven and home again, and a row of lights on the start screen to begin in any world reached.

## How to look
`npm run serve`, then `?family=knot`, `abyss`, `weave` or `home`. The start row appears once two worlds were reached.

## Evidence (desktop)
- 408 tests pass. Causality passes. A 20-minute simulated session passes all seven worlds with nothing late, dropped or repeated by the validator.
- 20 seeds of 120 phrases each: every phrase valid. 60 phrases in the old three worlds, several styles: every note as before.
- Audio check, recorded orchestra, 30 s per render:

| World | Pass | Warn | Fail |
|---|---|---|---|
| Knot | 235 | 7 | 0 |
| Abyss | 230 | 12 | 0 |
| Weave | 233 | 8 | 1 |
| Home | 238 | 3 | 1 |

- The two failures look like limits of the measurement, not wrong notes. Home, half time: swing reads 41.8%, which is the expected 58.3% counted from the other side; the timing of every hit found passes. Weave, swing: 100 of 104 drum hits found; the live cathedral, measured the same way, gives 98 of 101.
- Abyss warns that its melody is hard to read (16 of 19 held notes). The live cathedral reads 18 of 27.
- Abyss is quieter in the light styles than in its own (lofi 7.3 dB, jazz 5.0 dB). That is worth a listen.
- The minified page ran in Chromium on a software GPU: menu, choosing a world, first phrase; no console errors. Stills of all worlds and of the crossings were looked at.

## Unverified
Phone speed, and whether preparing the later worlds is felt while the first one plays. How anything sounds, looks or moves in the running game.

## Questions for the director
1. Does each world feel like its own place, with its own music?
2. Is the return of the first theme in Transcendence noticed, and does it move you?
3. Is 19 minutes the right length for the whole way?
