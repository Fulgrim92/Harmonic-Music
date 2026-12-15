# Review packet: Sway, Sweep, Stillness and the dim being (Infinite Score, increment 4)

Design card: [sway-sweep-stillness.md](../design-cards/sway-sweep-stillness.md). Built while the listening gates of increments 1 to 3 are still open.

## How to try it
- **Sway:** needs a style with a beat. Fly through such a gate, or start with `?pulse=four&band=machine&colour=modal` (House). Weave from side to side.
- **Sweep:** a string of small rings comes in the fourth phrase at the earliest, then at most every third. Draw your light through it.
- **Stillness:** play for a while, then rest for two bars. A resting finger and a lifted one both count. Move to bring the band back.
- **Dim being:** choose any being first. From then on a broken, hollow ring comes with the others.
- **Without playing:** `out/listen/34` to `38` (`npm run listen`).

## What was built
- `src/music/plays.js`: the drum layers, the runs, the breakdown and the pickup, as pure functions.
- Director: the dim being takes the layer built up most, for four phrases; stored in the journey.
- World: recognising weaving, the string of rings, resting; nothing is judged for timing.
- Engine: presence 0 is now silence. Before, a fully hushed role still played 12 dB down. All values used so far (0.1 and up) sound as before.
- One caption for each element, shown once ever.
- Fixed on the way: sparks from a chosen style gate had invalid colours.

## Evidence (desktop)
| Check | Result |
|---|---|
| Tests | 300 pass (9 new in `tests/plays.test.mjs`) |
| Old journeys | 24 journeys of 60 phrases identical to the previous version |
| Styles | every combination of realm, pulse, band and colour: runs are chord tones in range, drums on the grid, released layers really gone, no fallback |
| Gliding and idling | never cause drum layers; an idle listener never gets a breakdown |
| Audio check, Lumen | 196 pass, 0 warn, 0 fail |
| Stillness in the audio | bass and drums at least 43 dB down, back to the same level afterwards; the whole 0.6 to 3 dB quieter |
| Sweep in the audio | every note of the run rises at its own pitch |
| Sway in the audio | every added hit present; three layers 23 to 26 dB under the music, about as loud as the score's own hats |
| Browser, 375 x 812, WebGPU, scripted finger | three sway layers, one sweep, one breakdown, all four captions; no console errors; the dim being appeared but was not chosen there |
| Soak, 30 simulated minutes | no late or dropped events (without the new gestures) |
| Bundle | 292,826 bytes minified = 285.96 KiB (+14.7 KiB, estimate 8); gzip 92.04 KiB |

**Found by measuring, and fixed:** the breakdown left the bass audible; the sway drums were about 30 dB under the music; resting at the first ring fired the run too early.

## Not verified (needs the director)
- Everything heard: whether sway feels like dancing or like a test, whether the runs please, whether a breakdown feels intended.
- Whether swaying is comfortable with a thumb, and whether two bars is the right rest.
- Choosing the dim being in the browser (only tested in Node).
- The Poco.

## Known limits
- **Sway does nothing in Straight and Drift,** so not in the first two minutes of a normal journey.
- Swaying while beings arrive can choose one by accident.
- In the plain orchestra the breakdown is subtle (about 1 dB), because there is little rhythm to take away.
- These gestures are live playing and not part of a saved journey; only the dim being is.

## Questions for the director
1. Does Stillness happen when you do not mean it?
2. Should Sway also do something in the plain orchestra, for example plucked strings?
3. Is a ring string every third phrase too many together with beings, sections and the quiet bar?
