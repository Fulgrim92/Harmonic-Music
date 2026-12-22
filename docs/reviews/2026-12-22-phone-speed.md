# Review packet: Phone speed

Design card: [phone-speed.md](../design-cards/phone-speed.md). Nothing in the music, the rules of play or the touch mapping changed.

## How to try it
On the phone: `?bench=1&family=river` (the forest has the most geometry), press Play, wait about a minute, then **Copy report**. `?diag=1` shows the refresh rate, how many refreshes are drawn and the quality rung. `?fps=max` draws every refresh.

## Evidence (desktop, software GPU; none of it is a phone result)
| Check | Result |
|---|---|
| Tests | 372 pass |
| Same picture | 15 scenes drawn by the old and the new renderer: mean difference at most 0.36 of 255; at most 1.2% of pixels differ by more than 3. Seen: edge pixels, and a few leaves with another tint |
| Loading an instrument | 120 s of sound took about 115 ms in one piece; now slices of about 4 ms, same result bit for bit |
| Quality ladder | in the running game a far too slow GPU goes from the top rung to the lowest in one step |
| Bench | runs to the end with GPU times for all nine steps |
| Bundle | 277,228 bytes minified (270.73 KiB), from 368,310; gzip about 99 KiB |
| Renamed code | same syntax tree and bindings as the readable build, checked with acorn and eslint-scope |

## Found on the way
- `?bench=1` and `?diag=1` could not be started on a phone-sized screen: the report covered the Play button. It now opens after Play.
- Gaps over 250 ms were always ignored, so a device slower than 4 pictures a second never stepped down.

## Not verified (needs the director)
- **Speed on the Poco.** The software GPU shows no clear gain from the drawing changes (differences are within its noise), so their size is unknown until the bench runs on the phone.
- Whether 60 pictures a second feels as good as 120.

## Known limit (disproved by the phone, see the second pass)
In the forest the geometry costs a lot, and lowering the resolution does not reduce it. If the bench shows `no scenery` far below `all on`, simpler trees on the low rungs are the next step.

## Second pass: after the first phone measurement
**Director's phone** (Adreno 6xx, 60 Hz, 590x1104, forest, top rung), GPU ms per picture: all on 28.8 and 24.7 (again), no colour field 22.3, no place 15.3, no scenery 40.8, no reflections 28.2, no smoothing 16.0. The steps ran at different moments of the music and partly while the instruments loaded, so single rows are rough ("no scenery" cannot truly cost more).

**What it says:** four-sample antialiasing (about 10 ms) and the sky and ground (about 12 ms) are the cost. Reflections are not. The guess above that the forest's geometry is the problem was wrong for this phone.

**What changed**
- **Edge smoothing in the last pass** (FXAA style) replaces four samples on every rung but the very top. Touch devices start one below the top.
- **Sky and ground:** random numbers come from a baked table instead of sines, haze is worked out once per picture, the tunnel is skipped where it adds nothing. Hills, clouds, stars and crowns keep their style but have new shapes.
- **Bench:** three short rounds instead of one long pass, waits for the instruments, adds the script's time and four-sample antialiasing as a step, and ends with the quality the device settles on. About 75 s.

**Checked (desktop, software GPU):** 375 tests; 15 scenes side by side; the same scenes draw about 7 to 14% faster there; the built game and the bench steps run without errors (the bench's last, automatic part was only run to its end in the tests). **Not verified:** the Poco; the look of the new smoothing in motion.
