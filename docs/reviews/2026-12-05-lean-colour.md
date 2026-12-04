# Review packet: Lean colour, the abstract picture at a phone's price
Design card: [lean-colour.md](../design-cards/lean-colour.md). Director request: "Integriere all" (the six techniques borrowed from shipped mobile games).

## What was built
1. **Replace, don't layer** (`src/gpu/renderer.js`, sky `fs`):
   - The place (realm sky, ridges, landmarks, ground) moved into `place()`.
   - Between abstraction 0.85 and 0.97 it hands over to a plain gradient with a smoothstep; above 0.97 it is not computed.
   - The rush streaks moved out of it, so they still show at full abstraction.
2. **Baked noise** (`src/gpu/noisetex.js`, new):
   - A 256×256 tileable value-noise texture (period 32 cells, seeded PRNG), uploaded once as `r16float`.
   - The field reads it with 4 filtered lookups (2 on the low rungs).
3. **Low-resolution field pass** (`FIELD_WGSL`):
   - The flow values f, g go into an `rg16float` target of W/4 × H×0.34: half resolution on each axis, one mirrored half, covering the sky and the ground's reflection.
   - The sky makes zones, contour lines and veins per screen pixel from the filtered values (`fieldColour`).
   - The target is recreated only when the canvas size changes.
4. **Lane darkening:** the field is 40% darker on the ground inside the play lanes (soft edge from |X| 0.9 to 1.3), and in a soft window around the vanishing point covering the far part of the play space, where the beings first appear (added after the director's "do both").
5. **Toggles and bench** (`src/game/bench.js`, new):
   - `?off=field,place,scenery,stars,beings,grade` turns features off.
   - `?bench=1` runs seven 6 s steps with the rung held, and prints a table in the diagnostics.
   - The table uses GPU timestamps (`timestamp-query`) when the browser offers them. Reading them back allocates, so they run only during the bench.
6. **Recovering resolution** (`src/game/quality.js`, rewritten):
   - Six rungs (0.45 … 0.75); resolution drops before detail.
   - Steps up after three calm windows, at most once per back-off period: 8 s, doubling up to 120 s after each failed step up.
   - `?gfx=0|1|2` still pins the old three levels.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 202 pass. New: `noisetex` (3), `bench` (4), `quality` rewritten (7, was 5) |
| Noise | Deterministic, 0..1, tiles across the edge no rougher than inside, half floats within 1e-3 |
| Controller | Steps down under slow frames; recovers to the top rung once frames are fast again; with frames slow only on the top rung, the wait grows to at least 64 s and ten minutes have at most 16 changes; pins and spikes respected |
| Bench | Step order and off-bits, histogram percentiles within one 0.1 ms bin of a sorted reference, settle and spikes ignored, n/a without GPU timestamps |
| Build | Minified 216,615 bytes, 84.6% of the budget (+10,801 bytes: field shader, bench, noise, ladder) |
| Browser (desktop, 412×915 emulation) | Vault at abstraction 1, River at 0.6, Lumen at the Mist start on the low rung: no console or WGSL errors. A zoom on the contour lines shows no blocks or kinks at this resolution |
| **Desktop GPU** (AMD RDNA 2, Chrome, rung 5, 618×1373) | Field pass < 0.1 ms. Main pass at abstraction 0.6: 0.75 ms (0.65 without field, 0.45 without place or scenery). At abstraction 1: 0.45 ms, and `no place` changes nothing, because the place is already skipped |

The desktop frame intervals in the bench (33 ms) come from the throttled, hidden browser pane, not from the renderer. They say nothing about the phone.

## Unverified
- **Everything on the Poco.** Run `/?bench=1&gfx=2&awake=1&abstract=1` and `/?bench=1&gfx=2&awake=0.8&abstract=0.6`, wait 45 s, and copy the report. Whether Chrome on Android offers GPU timestamps is also unknown; the report says so.
- **Visual gate (director):**
  - Does the low-resolution field look as sharp as before? Compare with the synesthesia screenshots.
  - Is the hand-over from place to gradient (abstraction 0.85–0.97) invisible?
  - Do the darker lanes and the far window read as a calm road and a doorway, or as stains?
- **Playtest:** whether a step up in resolution is noticeable during play.

## Director answers
- Darken the lanes in the sky near the horizon as well as on the ground: "do both". Done. A desktop screenshot at abstraction 1 in the Vault shows a soft, darker window around the vanishing point with no hard edge; it renders without errors.
