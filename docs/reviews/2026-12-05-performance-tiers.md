# Review packet: phone performance groundwork (visual plan step 4)
Design card: [performance-tiers.md](../design-cards/performance-tiers.md). Director request: "Proceed".

## What was built
- **Lean sky shader.** Each realm block (ridges, sun, aurora, star ring, dunes, river, tiles) and each landmark runs only while its weight is above 0.001. These are uniform branches. The picture is unchanged; the sum of weighted blocks is the same as before.
- **Graphics levels** in `src/game/quality.js`:
  - high: render scale 0.75, all scenery, full sky;
  - medium: scale 0.6, half the air particles;
  - low: scale 0.5, half the air, ground detail and fireflies, no light shafts, star sparkle, aurora stripes, dune glitter or dither.
- **Automatic step-down.** After a 3 s warm-up, every 2 s window with more than 20% of frames over 20 ms drops one level, then it waits 4 s. It never steps up; spikes over 250 ms are ignored. `?gfx=0|1|2` pins a level. Diagnostics show the level and the reason.
- **Minifier** in `scripts/lib/minify.mjs`, Node built-ins only. It strips comments and whitespace from the JS, worklet, WGSL and CSS, with no renaming. `npm run build` and `npm run serve` use it; `QUALIA_MINIFY=0` turns it off.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 179 pass. New: `tests/quality.test.mjs` (5), `tests/minify.test.mjs` (4), scenery thinning (1) |
| Minifier keeps every token | Both bundles: lexed token stream identical before and after (WGSL compared after its own minification); both parse |
| Minified worklet sound | Renders 4 s of a real director score bit-identical to the unminified worklet in Node |
| Semicolon insertion | Cases with `return` + newline, lines starting `[`, `++`, a template, regex vs divide, `a - -b`: same results |
| Build size | unminified 287,450 bytes; **minified 196,448 bytes (191.84 KiB), 76.7% of the 250 KiB budget**; gzip -9 63,755; brotli 11 55,555 |
| Browser (desktop, 412×915 emulation) | Minified build runs. Forest at high (canvas 618×1373), Cathedral at low (412×915, rings without star sparkle), Genesis at medium (494×1098). No console or WGSL errors |
| Causality | All 24 intent paths still differ from doing nothing |

## Unverified
- **Any frame time.** The browser pane was hidden, so its rAF is throttled (it read about 67 ms per frame). That number says nothing about the renderer, so I report no desktop timing either.
- **The Poco.** Whether high holds 60 FPS, and which level the controller settles on in each realm.
- The automatic step-down in a real browser. It is tested only in Node with synthetic frame times.
- A phone that caps rAF at 30 FPS (battery saver) would drop to low and stay there. That is acceptable but untested.
- The visual gate: whether low still looks right to you.

## Director: what to do on the phone
Open `http://localhost:5173/?diag=1&tutorial=0` (see README, "Testing on the phone"). Play about a minute in each realm and copy the report. Repeat with `&gfx=2`, `&gfx=1`, `&gfx=0` and `&scenery=0`. The p50/p95 frame ms per run tells us where the cost is.

## Next
Depends on the Poco numbers. If high holds, nothing. If the sky is the cost, profile its blocks. If even low misses, apply the card's kill criterion.
