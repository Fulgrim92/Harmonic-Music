# Review packet: Discovery recipes, the atlas and a saved journey (gate C2 and C6)
Design card: [discovery-recipes.md](../design-cards/discovery-recipes.md). Gate packet: [2026-12-05-milestone-C-gate.md](2026-12-05-milestone-C-gate.md) (C2 and C6 failed).

## What was built
- **Three recipes** (`src/music/recipes.js`), each a combination of the player's own acts, made from existing validated tools:
  - **Counterpoint:** choosing the crystal while the star sounds, or the reverse. The phrase gets the `canon` idiom; two strands of light weave down the tunnel while it sounds.
  - **Mirror:** answering the quiet bar (3+ notes) while the star sounds. The next phrase gets the `inversion` transform; the melody lights come from the mirrored side and the violins echo your answer upside down.
  - **Opening:** the low orb plus a held swell (finger down or dynamics above 0.78) into a reprise. The reprise gets the `suspension` idiom; over its last bar the tunnel opens onto the place (abstraction × 0.15 at the peak) and closes again.
- **Discovery:** the first time a recipe is heard, the hint line names it ("Discovered: Counterpoint. Strings and star became two voices.") and it is saved to the atlas (`qualia.atlas`, versioned JSON).
- **The atlas** on the pause screen: discovered recipes by name and what you did; the others only as a clue.
- **Repertoire (reuse):** discovered recipes return by themselves in about one development phrase in three, from a seeded stream separate from the phrase's own.
- **Restraint:** one recipe per phrase; never in transition or connective phrases; the same recipe never within 3 phrases.
- **Save and replay (C2):** the director records every planning input per phrase (pending intent, travel request, mood, answer, swell) plus the atlas at the start. `saveJourney` gives a versioned, checked JSON object; `replayJourney` rebuilds the score. The last journey is saved to `qualia.journey` when pausing, hiding or leaving the page.
- **Review aids:** `?recipe=<id>`, `?atlas=0`; a `recipes` line in the diagnostics (atlas, levels, pending, answer, swell, planned slots, journey length).

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 240 pass. New: `tests/recipes.test.mjs` (8), `tests/journey.test.mjs` (2), `tests/recipes-world.test.mjs` (3) |
| **Music proof: recipes** | Each recipe triggers only from its whole combination; the phrase carries canon, inversion or suspension and differs from the same seed without it; 480 busy phrases over 12 seeds and three realms all pass validation and reach all three recipes |
| **Unchanged without a recipe** | 3,600 phrases (5 seeds × 3 realms × idle, foundation-only, texture-only and mood-and-travel inputs) compared against the previous commit's director: 0 differ |
| Frequency (offline, a player completing every combination every 5 phrases, 1,200 phrases) | Counterpoint 240, mirror 153, opening 93 phrases. Before the 3-phrase gap counterpoint was 426 |
| **Save and replay (C2)** | Three 70-phrase journeys with random intents, cancels, travel, mood swings, answers and swells (one starting with an atlas): saved, JSON-serialised, replayed; every phrase's events, order and info identical. 100 phrases save in under 20,000 characters; 9 kinds of malformed journeys are refused |
| World | Mirror flips melody lights in mirror phrases; the braid (24 sprites) shows only while a counterpoint phrase sounds; the opening rises and falls over the last bar with no step above 0.05 per frame |
| `npm run check` | Exit 0: causality 24/24; 5-minute soak clean (late, dropped and non-finite 0; 100% distinct phrases) |
| Browser (desktop) | Live: star, then crystal one phrase later → "Discovered: Counterpoint…" when the reprise was heard, and the atlas saved. Pause shows the atlas (one name, two clues). The journey was saved on leaving the page (6 phrases, 586 bytes). No console errors |
| Visual fix found by looking | The braid first sat as tiny dots at the vanishing point (perspective crowds far depths); its beads now spread toward the player and are larger |
| Build | 246,315 bytes minified, **96.2%** of the 250 KiB budget (was 92.6%) |

## Not verified (needs the director)
- **Listening:** does the canon sound like a second voice rather than clutter; does the mirror sound surprising rather than wrong; do the suspensions resolve convincingly; is the repertoire return recognisable?
- **Visual:** does the braid read as two weaving voices (screenshot sent from desktop); the opening was not captured on screen (it lasts one bar).
- **Playtest:** are the clues enough to find the recipes; do discoveries feel earned?
- **Not built:** replay, remix and JSON export or import in the UI (the journey is saved and replayable in code only); saved artwork.
- **Size:** 3.8 KiB of budget is left. The next increments need a size plan (for example renaming in the minifier) before adding much more.
