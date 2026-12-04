# Review packet: Awakening, stars you make, journey rush
Design card: [awakening.md](../design-cards/awakening.md). Director request: "further go on on the vfx and visuals to make this as a most immersive experience with gradual progression".

## What was built
- **Awakening** (`src/game/awakening.js`). It starts at 0.12 (Mist) and rises with musical acts:
  - each phrase +0.012;
  - each harmony note +0.005, up to +0.015 per phrase;
  - each chosen being +0.02;
  - each newly reached realm +0.15.

  It moves at most 0.04/s and never falls. What it changes:
  - **Colour:** the realm colours start 72% desaturated (beings keep theirs).
  - **Fog:** close fog on the ground and scenery, and the far ridges veiled.
  - **Sky:** distant lights, glitter, shafts, aurora and star ring appear at their stages (Dawn 0.25, Bloom 0.5, Radiant 0.8).
- **Stars you make** (`src/game/starfield.js`):
  - Each harmony note launches a light from the touch on its note's frame. It arcs into the sky in 1.4 s and stays as a star.
  - Its height follows its pitch, and stars spread across the sky by the golden ratio.
  - Up to 48 stay, with the oldest dimming. They twinkle with the score's onsets.
  - They are drawn behind the scenery in one extra sprite draw from their own buffer.
- **Journey rush:** during the transition phrase the rush builds from 30% of the phrase to its arrival, then settles over 1 s. While it lasts:
  - the scenery moves up to 4× faster;
  - air particles stretch into streaks;
  - light streaks out of the horizon, and the horizon glow brightens.
- **Review aids:** `?awake=0..1` and `?rush=0..1` pin the values. Diagnostics show stage, value, target, rush and star count.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 188 pass. New: `tests/awakening.test.mjs` (6), `tests/starfield.test.mjs` (3) |
| Pacing (Node, real director and world, perfect scripted player) | Dawn 37 s, Bloom 100 s, Radiant 186 s. Idle player below Bloom after 3 min. Never falls; never faster than 0.04/s |
| Rush | 0 at the start of the transition, rises steadily to 1 at the arrival, 0.4–0.6 half a second after, 0 after 1.5 s |
| Stars | Launch from the touch on the note frame; every high note sits above every low one; 48 cap with oldest dim; finite and deterministic |
| Build | Minified 202,768 bytes, 79.2% of the 250 KiB budget |
| Browser (desktop, 412×915 emulation) | Mist (Forest, auto level), Bloom (Forest, `awake=0.55`) and Radiant with rush (Cathedral, `awake=1&rush=1`) render with no console or WGSL errors |

## Unverified
- **Stars in the browser:** my drags did not touch a melody light, so I have not seen a star live. They are covered by tests only.
- **Taste and pacing:** whether the Mist start feels inviting or dull, and whether the pacing feels right to a real player.
- **The rush in the real transition phrase.** I saw it only pinned with `?rush=1`. At full rush the horizon streaks are strong; they last only around the arrival.
- **Frame time.** The pane was hidden again, which throttles rAF; the automatic level dropped to low for that reason. The extra star draw and the mist terms are small, but unmeasured.
- The visual and playtest gates.

## Director: what to try
- Play `http://localhost:5173/?tutorial=1` from the start for 5 minutes. Watch the world wake, and look up after touching melody lights.
- To compare stages: `?awake=0.12`, `?awake=0.3`, `?awake=0.55`, `?awake=1`.
- To see the rush: `?awake=1&rush=1`, or wait for a journey.

## Open taste questions
- Should awakening carry over between sessions, or should every session start in the mist as a ritual (current)?
- Should stars persist across realms (current), or should each realm have its own sky?
