# Review packet: Flow and the kaleidoscope tunnel
Design card: [flow-and-tunnel.md](../design-cards/flow-and-tunnel.md). Director requests, in order:
- "add elements reverse engineered from osu into it. also make the background feel more immersive as 3d mesh virtual reality as if we blend into it as a kaleidoscope"
- "add a combo element influencing the pace"
- "make it more deliberate on how we influence the music"
- "the tone of the music (emotion) shall be measured based on our successful interactions…"
- "we need feedback mechanisms based on our decisions and rate of success during the play"

## What was built
**Feedback on three timescales**

| Timescale | Player act | Heard | Seen |
|---|---|---|---|
| Each note | meet a melody light | a harmony voice on the side you came from (above: bright, below: warm), marcato and louder when centred | approach ring closing on the note; ring on catch; a centred catch rings twice, bursts into sparks and gives a 6 ms haptic tick; a miss greys and sinks away |
| The streak (combo) | catch notes in a row | 4 in a row: a second voice; 8: an octave double | journey pace up to +60%, longer and brighter trail, tunnel rings flash on beats (kiai) |
| Rate of success (about the last 10 notes) | play well or badly over time | the composer's emotion steps one rung per phrase: melancholy, mystery, serene, wonder, tension, triumph. Success builds up through risers into triumph (every 4 phrases at best); failure sinks into melancholy | the world's colour and light: vivid and bright when flowing, grey and dim when failing |

**Ribbons:** notes under 0.45 s apart are joined by two beads of light, a path to follow.

**Tunnel:**
- The colour field became a six-sided kaleidoscope tunnel around the viewer, converging where the beings come from, with the chord's colours flowing along the walls.
- A mesh of light outlines it: hexagonal rings stream toward you with the journey (faster with the pace), lines run along each face, and the corners glow.
- It rolls slowly, leans with your steering, breathes with onsets, and glows at its heart.

**Files:**
- New: `src/game/flow.js`; `tests/flow.test.mjs`, `tests/mood.test.mjs`.
- Changed: `src/music/emotion.js` (`moodEmotion`, `MOOD_LADDER`), `src/music/director.js` (`setMood`, mood bend, shorter triumph gap while flowing), `src/game/world.js`, `src/main.js`, `src/gpu/renderer.js`.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 214 pass. New: mood (5), flow (4), world (3) |
| **Music proof** (Node, real composer) | Neutral mood gives exactly the same emotions and events as before. Mood +1: the first triumph comes within 6 phrases in every realm, the build never falls before it, at least 3 arrivals in 24 phrases (all opened with a hit, 2+ risers), and mean emotional energy is above a neutral run by more than 0.2. Mood −1: melancholy within 3 phrases, staying there. Recovering from −1 to +1 climbs exactly one rung per phrase to triumph. No validator diagnostics |
| Voices | Every voice is a chord tone on the chosen side of the melody, within MIDI 36–96; 1, 2, 3 voices at combo 1, 4, 8; velocity 52–76 by accuracy |
| World (scripted player, real composer) | Centred from above reports accuracy above 0.75; off-centre from below reports under 0.4 with the below flag; best combo 5 or more and mood above 0.4 when following; mood below −0.4 when always wrong; an idle listener's mood stays 0 |
| Rings and ribbons | A ring appears only in a note's last 0.9 s and has closed (under 0.07) on its note; two beads link notes 0.3 s apart; notes 1 s apart are not linked |
| Build | Minified 222,924 bytes, 87.1% of the budget |
| Browser (desktop, 412×915 emulation) | Vault at abstraction 1 and River at 0.6: tunnel, mesh and approach ring render; no console or WGSL errors |

## Fixed while checking
The first tunnel read as radial warp streaks: the noise repeated much more often around the tube than along it, and the mesh lines were too thin. The scales were rebalanced and the mesh made stronger.

## Unverified
- **Listening (director):**
  - whether the build to triumph feels earned and the melancholy fair;
  - whether above and below voices sound clearly different;
  - whether the extra voices crowd the melody.
- **Playtest:**
  - whether the 0.24 catch radius makes centred catches reachable;
  - whether the pace or tunnel causes discomfort;
  - whether players notice the mood colouring.
- **Live play in the browser:** the rings, ribbons, voices and mood were exercised only by Node tests and screenshots, not by real dragging.
- **Performance:** the tunnel adds an atan, a tan and two `fwidth` lines per pixel. Nothing is measured on the Poco: run `/?bench=1&gfx=2&awake=1&abstract=1`.
