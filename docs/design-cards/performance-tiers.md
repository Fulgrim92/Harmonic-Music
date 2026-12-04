# Phone performance: lean sky, quality levels, minified build
Milestone: E groundwork (visual plan step 4; the director approved it with "Proceed")   Status: built; phone measurement pending. The levels and the step-down-only rule are superseded by the six-rung ladder in [lean-colour.md](lean-colour.md)

## Player experience
The game should hold 60 FPS on the Poco X3 NFC (Adreno 618) without the player touching a setting. If the phone cannot keep up, the picture gets a little simpler on its own, a step at a time, and then stays put. The music is never touched by this: graphics quality and audio quality are separate.

## What changes
1. **Lean sky (no visual change).** The sky shader computed all three realms' features in every pixel, even with a realm's weight at 0. Each realm block and each landmark now runs only when its weight is above 0.001 (a uniform branch, the same for every pixel, so it costs nothing on the GPU). Outside journeys this cuts the realm work to about a third.
2. **Three quality levels.**

   | Level | Render scale | Scenery pieces | Sky detail |
   |---|---|---|---|
   | 2 high (default) | 0.75 of the device pixels (DPR capped at 2) | 96 | everything |
   | 1 medium | 0.6 | 64 (air particles thinned) | everything |
   | 0 low | 0.5 | 48 (air particles and ground detail thinned) | no light shafts, star-ring sparkle, aurora stripes, dune glitter or dither |

3. **Automatic step-down.** A pure controller (`src/game/quality.js`) reads the measured frame intervals. Every 2 s it checks the window; if more than 20% of frames took longer than 20 ms (missing 60 FPS), it drops one level and waits 4 s before judging again. Frames over 250 ms (tab switch, loading) are ignored, and so is the first 3 s after start. It never steps back up in a session, so it cannot flicker between levels.
4. **Override.** `?gfx=0|1|2` fixes the level and disables the controller. The diagnostics overlay shows the level and why it changed.
5. **Minified build.** A dev-only minifier (`scripts/lib/minify.mjs`, Node built-ins only) removes comments and whitespace from the JS, the worklet, the WGSL shaders and the CSS. It does not rename anything. Line breaks are kept wherever the code relies on automatic semicolon insertion. The build reports the exact minified size against the 250 KiB budget.

## Musical effect
None. The quality controller touches only the renderer and the scenery count. Audio economy stays the separate `?quality=0` switch.

## Pillar check
- **Readability:** the beings, motes and conductor are drawn the same at every level. Only atmosphere is thinned.
- **Honesty:** desktop numbers are labelled desktop; the Poco result is reported only when measured on the Poco.

## Budget
- The controller allocates nothing per frame; it runs once per frame on a preallocated ring.
- The sky uniform keeps its 96 bytes: the free `lm.w` slot carries the sky detail flag.

## Proof and test
- `tests/quality.test.mjs`: steady frames keep the level; sustained slow frames step down one level at a time and wait between steps; spikes over 250 ms and the warm-up are ignored; a fixed level never changes; it never steps up.
- `tests/minify.test.mjs`: the token stream of every bundle is unchanged by minification (apart from WGSL whitespace); the minified worklet renders bit-identical audio to the unminified one in Node; ASI cases (`return` + newline, lines starting with `(` `[` or a template) keep their line breaks.
- Browser check: all three levels render without WGSL or console errors.
- **Director/phone:** open `/?diag=1` on the Poco in each realm and note the frame ms p50/p95 and the level the controller settles on.

## Kill criterion
If the Poco cannot hold 60 FPS at level 0, stop adding visuals and profile the sky shader per block (with `?scenery=0` as a split) before anything else.
