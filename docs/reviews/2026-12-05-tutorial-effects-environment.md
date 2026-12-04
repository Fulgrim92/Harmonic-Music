# Review packet — Tutorial, effects and a fuller environment, 2026-12-05

Card: [tutorial-and-effects.md](../design-cards/tutorial-and-effects.md). The director asked to "integrate a tutorial and improve visual quality by effects where you see fit". Mid-work, they added: "more environment to make the experience full and whole as a submerged continuation … fully immersed in the world guided by music".

## What changed

- **Tutorial (`src/game/tutorial.js`, new, pure).**
  - **Steps:** move, then touch the melody, then steer into a shape, then swell, then "You are conducting".
  - **Rings:** while a line is up, the world rings what it names (`w.emphasis`): your light, the melody lights, or the three beings.
  - **Progress:** each step ends on the action. Steps 2 to 4 give up after 35, 60 or 25 s, so nobody gets stuck. Every line stays up for at least 2.5 s, and a step pauses while a caption is on screen.
  - **Captions:** the first time each being is chosen, a caption says what it does. The first gate is explained once.
  - **Persistence:** the tutorial runs once (stored in `localStorage`). `?tutorial=1` replays it; `?tutorial=0` skips it. Baseline mode never shows it.
- **Effects (`src/game/world.js`):**
  - your light leaves a fading trail;
  - a chosen being bursts into 12 sparks on its downbeat;
  - a touched melody light sends out a ring that starts on the note itself;
  - all of these are preallocated and drawn in the existing sprite draw.
- **Environment (`src/game/scenery.js`, `src/gpu/renderer.js`):**
  - **Air in every realm:** dust (Genesis), pollen (Forest), glints (Cathedral).
  - **Ground detail beside the path:** pebbles (Genesis), reeds and ferns (Forest), floor crystals (Cathedral). The Forest also gets blinking warm fireflies on the banks.
  - **A sky feature per realm:** a low soft sun (Genesis), aurora curtains (Forest), a turning double ring of stars (Cathedral).
  - **Light shafts** from the horizon that swell with the music's pulse.
  - **Landmarks on the horizon:** a column of light, a giant tree with lanterns, a spire. When a journey nears (a gate offered, a travel chosen, or the transition phrase heard), the next realm's landmark rises on the horizon first.
  - **Music-driven light:** all scenery light brightens on note onsets.
  - **Dither** against banding.
  - **Limits:** the scenery cap rose from 64 to 96, and the sky uniform from 80 to 96 bytes.
- **Fixed in this session:**
  - The swell line could be skipped when a choice caption covered it.
  - Pieces within a scenery row had depth offsets that broke the far-to-near drawing order; each row now shares one depth.
  - The tree landmark's lanterns drew as squares.
  - The Genesis sun was too large; it now sits small and soft behind the horizon.

## Results

| Check | Result |
|---|---|
| Unit tests | 169 pass. New: 5 tutorial tests driving the real director, scheduler and world (idle player stays on step 1 with the light rung; a diligent player sees every line in order and gets a choice caption; give-up timers finish the tutorial; the gate is explained once; a finished tutorial shows only first-time captions). 1 world test (sparks are born on the chosen frame, ripples start on harmony note frames, the trail is drawn, the conductor stays last). 1 scenery test (air and near ground detail in every realm, fireflies in the Forest, under the cap). The lane-clearance and bounds tests were extended to the new kinds |
| Browser (desktop Chromium, phone viewport) | No console errors. Tutorial: the first line appeared with the light rung; after three drags it moved to the melody line, with a melody light rung. Screenshots of the Forest (aurora, shafts, reeds, giant-tree landmark), the Cathedral (star ring behind the nave, shafts) and Genesis (soft sun, light column, shafts, the three beings readable) |
| Bundle | `index.html` 283,533 bytes raw, 111% of the 250 KiB minified budget. No minifier exists yet; it is step 4 |

## Unverified

- **Not watched in the browser:** sparks, ripples, the trail, fireflies, landmark foreshadowing before a journey, and the tutorial's later steps. Tests cover them; I did not watch them.
- **Frame timing.** The pane was hidden. The sky shader is now noticeably heavier (shafts, aurora, star ring, landmarks), and there are up to 96 scenery quads. Measuring on the Poco is now urgent, with `?scenery=0` for comparison.
- **Your playtest and visual gates:** whether the tutorial lines are clear and well paced, and whether the world now feels continuous and immersive or busy.

## For the director

1. Run `npm run serve`.
2. Open http://localhost:5173/?tutorial=1 and play through the first minute without reading this packet first.
3. Look at the realms with `&family=river|vault|lumen&grow=1&tutorial=0`.
4. To see foreshadowing, play a realm until a ring (gate) appears and watch the horizon.
5. Next: phone performance and the minifier (step 4). The added sky work makes this the priority.
