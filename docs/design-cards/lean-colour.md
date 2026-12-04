# Lean colour: the abstract picture at a phone's price
Milestone: E groundwork (director: "Integriere all", the six techniques borrowed from shipped mobile games)   Status: built; phone measurement and visual gate pending

## Player experience
Nothing new to see, except one thing: the colour field is darker in the lanes where the beings arrive and in the distance where they first appear, so they stand out at full abstraction. Everything else aims to look the same as before and cost less. On a phone that is struggling, the picture now sharpens again once it recovers, instead of staying soft for the rest of the session.

## What changes
1. **Replace, don't layer.** At full abstraction, the place under the colour field is no longer computed. Between abstraction 0.85 and 0.97 the place gives way to a plain gradient (sky above, fogged ground below); above 0.97 only the gradient is drawn under the field. Below 0.85 nothing changes. This is a uniform branch, so it is free when it is not taken.
2. **Pre-baked noise.** At startup the game computes a 256×256 tileable value-noise texture once, from the seeded PRNG (`src/gpu/noisetex.js`, no downloaded asset). The field reads it with filtered texture lookups instead of computing hashed noise per pixel: 4 lookups at high and medium, 2 at low, instead of 4 noise evaluations of 4 hashes each.
3. **Smooth part at low resolution, sharp part at full.** The field's two flow values (f, g) are rendered in their own pass into a small `rg16float` texture: half resolution on each axis, and only one half of the mirrored picture. The ground's reflection reads the same texture. That is about 9% of the screen's pixels (desktop arithmetic, not a measurement). The sky pass then makes the colour zones and the thin contour lines per screen pixel from the filtered values, so the lines stay sharp.
4. **Readability through brightness.** The field is dimmed by 40%, scaled by abstraction, in two places (director: "do both"):
   - on the ground, inside the play lanes (|X| < 1.05, soft edges), so the lanes read as a calm, darker road through the colour;
   - in the far part of the play space, where the beings first appear: a soft window around the vanishing point, covering depths beyond about 0.3 of the way to the horizon (from the world's projection).

   *This changes the look and needs your eye.*
5. **Budgets in ms, toggles to measure them.**
   - `?off=field,place,scenery,stars,beings,grade` turns features off, any combination.
   - `?bench=1` runs a 42 s benchmark: seven steps of 6 s (all on, then each of field / place / scenery / stars / beings off, then all on again to catch thermal drift). It measures 4 s of each step after a 2 s settle, pins the graphics level, and shows a table in the diagnostics: frame p50/p95, share of frames over 20 ms and, where the browser offers GPU timestamps, GPU ms of the field pass and the main pass.
   - Frame intervals under vsync hide headroom (a frame that takes 9 ms and one that takes 16 ms both report 16.7). GPU timestamps do not, so the bench uses them when `timestamp-query` is available, and says so when it is not.
6. **Resolution that recovers.** The three levels become a ladder of six rungs (scale 0.75, 0.67 high; 0.6, 0.55 medium; 0.5, 0.45 low). Resolution drops first; scenery thinning and sky detail follow only on the lower rungs. A slow window steps down one rung. Three calm windows in a row (at most 2% slow frames) step back up one rung, at most once per back-off period: 8 s at first, doubling up to 120 s each time a step up is followed by a step down within 10 s. `?gfx=0|1|2` still pins rungs 1, 3 and 5 (the old levels).

### Frame budget (targets for the Poco at 60 Hz, not measurements)

| Part | Target GPU ms |
|---|---|
| Field pass | ≤ 1 |
| Sky (place + field colour) | ≤ 4 |
| Scenery + stars | ≤ 2.5 |
| Beings, grade | ≤ 2 |
| Whole frame (p95 frame interval) | ≤ 16.7 |

The bench fills in the measured column.

## Musical effect
None.

## Pillar check
- **Readability:** improved by item 4; the beings, motes and conductor are unchanged.
- **Gradual:** the place still dissolves smoothly; the hand-over to the gradient is a smoothstep, never a pop.
- **Honesty:** the bench prints what it measured, labelled with the device and level; the targets above stay targets until it runs on the Poco.

## Budget
- **GPU memory:** noise texture 128 KiB; field texture about (W/4 × H×0.34) × 4 bytes.
- **CPU:** noise baked once at startup. The field texture is recreated only when the canvas size changes.
- **Frame loop:** the bench and controller allocate nothing per frame (histograms are preallocated). GPU timestamp readback allocates a promise per readback, so it runs only during `?bench=1`.

## Proof and test
- `tests/noisetex.test.mjs`: deterministic, values in 0..1, tileable across the edge, smooth between neighbours, and half-float packing round-trips within 1e-3.
- `tests/quality.test.mjs`: steps down on slow frames, recovers on calm ones, backs off after a failed step up, pins with `?gfx`, ignores spikes and warm-up.
- `tests/bench.test.mjs`: the step sequence and its off-bits, percentiles from the histogram match a sorted reference within one bin, spikes ignored, results reported per step.
- Browser: no WGSL or console errors at every rung and with every toggle; screenshots at abstraction 0.15, 0.6, 0.9 and 1, compared with the synesthesia screenshots; a bench run on desktop to show the table works (desktop numbers labelled desktop).

## Kill criterion
If the low-res field shows visible blockiness or kinks in the contour lines, render it at full resolution on the high rungs before giving up the pass. If the step-up oscillates visibly in a playtest, go back to step-down only.
