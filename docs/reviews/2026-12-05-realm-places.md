# Review packet — Realm places (visual plan step 2), 2026-12-05

Card: [realm-places.md](../design-cards/realm-places.md). The director said "Proceed" on step 2 of the visual plan: real places per realm.

## What changed

- **`src/game/scenery.js`** (new, pure and deterministic). It holds a ring of scenery pieces in spawn order:
  - **New pieces** appear at the far end in the realm that is sounding.
  - **A realm change** therefore turns into a journey: the old place passes by while the new one comes from the horizon.
  - **The first phrase** sets the place at once.
  - **Travel speed** follows the phrase tempo, plus a little from the player's dynamics.
  - **Growth** is `phrasesInFamily / 6`; in the Cathedral, chosen Texture intents add to it.
- **Places:**
  - **Genesis:** sparse luminous dust and, as the theme returns, far filaments of light that rise and bud.
  - **Forest:** bioluminescent branching trees on both banks (one to three forks with growth, lantern tips, swaying) and a glowing river winding to the horizon.
  - **Cathedral:** a nave of pointed glass arches over the play area. They grow from bare pillars to arches to tracery and a rose window. Crystal shards hang at the sides, over a polished tile floor.
- **`src/gpu/renderer.js`:**
  - The sky now has two realm-shaped ridge layers with rim light, low mist, and a ground plane in the same perspective as the beings (dunes, river or tiles), fogged with distance.
  - A new instanced draw of up to 64 premultiplied-alpha scenery quads, between the sky and the beings.
  - Realm weights crossfade the ground and ridges.
- **`src/main.js`:**
  - Feeds the scenery from the phrase that is heard.
  - URL `?grow=0..1` fixes the growth for review; `?scenery=0` turns scenery off for A/B timing.
- **Shader bugs found and fixed in this session:**
  - An `exp()` overflow above the ridges produced NaN, which showed as a black band.
  - `smoothstep` with reversed edges is undefined in WGSL. It is replaced by a portable `sstep` (also in the sprite shader, which already used it that way).
  - A gamma curve applied to each glowing layer separately made overlapping arches add up to white. Light is now added linearly.

## Results

| Check | Result |
|---|---|
| Unit tests | 154 pass. The 10 new scenery tests: view filled at once; deterministic per seed; speed follows tempo (60 vs 120 BPM gives 2.0×); pieces approach and are written far to near; after a realm change the new realm is further away and the old one passes; the forest grows (more trees, larger, higher growth); Texture choices unfold the cathedral; the centre lanes stay clear; instances are finite and bounded; the first phrase sets the place even after idling |
| Browser (desktop Chromium, 375×812 phone viewport and 1280×720) | All three realms render with no console errors. Screenshots were taken of the grown Forest, the Cathedral and Genesis (with the three beings readable in front of the scenery), and of the Forest in landscape |
| Bundle | `index.html` 258,554 bytes raw (gzip 78,510). That is 101% of the 250 KiB budget, which is for minified size. No minifier exists yet; it is visual plan step 4 |

## Unverified

- **Frame timing on any device.** The pane was hidden, so the browser throttled drawing. The phone risk is overdraw from near, large quads (the arches and near trees). Compare `?scenery=0` against the default on the Poco.
- **Realm transitions in the browser.** The journey is covered by a unit test but was not watched.
- **Look and feel:** your visual gate (rubric 5.2). In particular:
  - whether the Cathedral nave is too busy in portrait;
  - whether the Genesis ground is too grey;
  - whether the forest's fog is too dense.

## For the director

1. Run `npm run serve`, then open the following. Each one starts the realm fully grown:
   - http://localhost:5173/?family=river&grow=1
   - http://localhost:5173/?family=vault&grow=1
   - http://localhost:5173/?family=lumen&grow=1
2. Without `grow`, watch a realm grow as its theme recurs.
3. Visual rubric 5.2: does each realm read as a place rather than floating primitives? Are the beings still the brightest things?
4. Next: step 3, music-driven visual events (riser light, hit flash, lift sky shift, melancholy dimming).
