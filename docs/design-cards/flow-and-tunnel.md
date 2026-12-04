# Flow and the kaleidoscope tunnel
Milestone: C (director: "add elements reverse engineered from osu into it. also make the background feel more immersive as 3d mesh virtual reality as if we blend into it as a kaleidoscope", then "add a combo element influencing the pace" and "make it more deliberate on how we influence the music")   Status: built; listening, visual and playtest gates pending. Review: [2026-12-05-flow-and-tunnel.md](../reviews/2026-12-05-flow-and-tunnel.md)

## Player experience
**The melody becomes a rhythm game you play by flowing, not tapping.** We borrow the timing grammar of circle-clicking rhythm games (approach circles, accuracy, combo, sliders, cursor trail, kiai time), not their look. There are no numbers, letters or judgement text, and everything is in QUALIA's own light language.

- **Approach rings:** as each melody light nears, a thin ring closes onto it and lands exactly on its note. You can see *when*, not only *where*.
- **Accuracy:** how centred your light is on the note at that moment decides how it sounds and looks.
  - **Centred (perfect):** a louder harmony note, a double ring and a small burst of sparks.
  - **Near:** a normal note and ring.
  - **Edge:** a softer note.
- **Ribbons (sliders):** melody notes close together in time are joined by a thread of light, a path to follow through the air.
- **Combo** (consecutive caught notes) is never shown as a number; you hear it and feel it:
  - **Music:** 4 in a row adds a second harmony voice, and 8 adds an octave double, on whichever side you chose (see the table below).
  - **Pace:** the journey speeds up with the combo, up to 60% faster at 16 in a row. Scenery, air and the tunnel's rings rush toward you. A miss lets the pace ease back over a few seconds, never snap.
  - **Light:** your trail grows longer and brighter. At high combo the tunnel flashes on every beat (kiai).
- **A miss** (a melody note passes without your light) resets the combo. There is no penalty sound and nothing else is lost.

**The background becomes a space you are inside.** As abstraction rises, the flat colour field becomes a six-sided kaleidoscope tunnel around you:
- the chord's colours flow along its walls, mirrored at every face;
- a glowing wireframe mesh outlines it: rings stream toward you with the journey, lines run along the faces, and the corners are brighter;
- the walls breathe with note onsets, the tunnel rolls slowly, and it leans as you steer;
- it converges where the beings come from, so they fly out of its heart toward you.

## Musical effect: what each choice does
Every way the player meets a melody light is a decision with its own audible result, so the music is played on purpose, not by accident (`src/game/flow.js`, `harmonyVoices`):

| You decide | By | You hear |
|---|---|---|
| **Which voice** | meeting the light from above or from below (your light's height against the note's at the catch) | above: a chord tone above the melody, bright (celesta from MIDI 72, harp below that). Below: a chord tone below the melody, warm (harp) |
| **How it is played** | how centred you are | centred (accuracy ≥ 0.6): marcato, velocity up to 76. Off-centre: legato, softer (down to 52) |
| **How rich** | keeping the combo | combo ≥ 4: the next chord tone further out on the same side joins. Combo ≥ 8: the first voice doubles an octave further out (up above, down below), quiet |
| **How loud the orchestra plays** | height and holding (unchanged) | live dynamics |
| **What the next phrase is** | choosing a being (unchanged) | the director's intents |

- Every voice is a tone of the chord sounding on the note's frame. Voices stay within MIDI 36–96, on the side the player chose, and never cross the melody.
- **Velocity:** 52 + 24 × accuracy for the first voice; ×0.8 and ×0.6 for the others.
- **Pace is not music:** the journey speed follows the combo; tempo, the score and note timing do not. The audio transport remains the only clock.

## Pillar check
- **The score is the source:** rings close on the note frames, ribbons follow the melody's own timing, and voices are chord tones of the heard chord.
- **Fluid, not buttons:** catching is still steering; accuracy rewards being there early and centred.
- **Not gamified:** no numbers, grades or text. Combo shows only as music, pace and light.
- **No recreation:** genre mechanics only; QUALIA's own shapes, colours and sounds.

## Budget
- **Sprites:** approach rings appear for at most the motes in their last 0.9 s (usually 1 to 3). Ribbons use two dots per link, only for links nearer than half-way. The sprite cap stays 128.
- **Tunnel:** the field pass now runs in tunnel-wall coordinates (same texture size). The sky adds an atan, a tan and two `fwidth` lines per pixel, all in the existing uniform branch.
- **World:** combo, flow and ribbon links live in the world's typed arrays; nothing is allocated per frame.
- **Sky uniform:** the free `c1.w` (flow) and `c2.w` (lean) slots are used, so its size is unchanged.

## Proof and test
- `tests/flow.test.mjs`:
  - voices are chord tones on the chosen side of the melody (above or below);
  - 1 / 2 / 3 voices at combo 0 / 4 / 8;
  - velocity rises with accuracy;
  - the pitch cap holds;
  - the pace boost rises with combo and eases back after a miss without jumping.
- `tests/world.test.mjs` additions (scripted conductor on a real director phrase):
  - a centred catch reports accuracy near 1 and an edge catch a lower one;
  - combo counts consecutive catches and resets on a miss;
  - approach-ring instances exist only in a mote's last 0.9 s and close to the mote's size at its note;
  - ribbons link only notes under 0.45 s apart.
- Browser: the tunnel at abstraction 0.6 and 1 in two realms, with no WGSL or console errors.

## Kill criterion
- If playtesters chase the combo and stop listening, remove the pace link before the voices.
- If the tunnel makes the beings hard to read, drop the mesh before the tunnel mapping.
- If the pace makes anyone queasy, cap it at +30%.

## Addendum: emotion from the rate of success, and feedback (director, same session)
"the tone of the music (emotion) shall be measured based on our successful interactions. if we fail a lot its depressed, if we succeed it conducts a buildup orchestral symphonic masterpiece…" and "we need feedback mechanisms based on our decisions and rate of success during the play".

- **Mood** (`src/game/flow.js`): a running rate of success over about the last ten judged notes, from −1 to 1. A catch scores its accuracy, a miss −1. Misses count only while the player is playing; while idle, the mood drifts back to neutral.
- **The composer reads it** (`setMood`, `moodEmotion` in `src/music/emotion.js`). Emotions form a ladder: melancholy, mystery, serene, wonder, tension, triumph.
  - Mood ≥ 0.2 lifts the realm's arc toward wonder, ≥ 0.45 toward tension, ≥ 0.7 toward triumph.
  - Mood ≤ −0.15 pulls it toward mystery, ≤ −0.5 toward melancholy.
  - It moves at most one rung per phrase, so it is always a build or a decline. The existing techniques (riser, hit, drop, pedal) carry the crescendos.
  - While flowing, triumph may return every 4 phrases instead of 8, with tension holding the build between arrivals.
  - Neutral mood changes nothing.
- **The world reads it too:** colour saturation and glow rise with mood and fall with failure.
- **Feedback on three timescales:**
  - note: rings, double ring and sparks, a haptic tick on a centred catch, and a miss that greys and sinks;
  - streak: voices, pace, trail, kiai;
  - rate: the music's emotion, and the world's colour and light.

