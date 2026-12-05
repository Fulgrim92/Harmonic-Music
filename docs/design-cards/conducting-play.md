# Conducting play: a challenge that fits you, cues, call and response, and the pull to keep playing
Milestone: C (director: "Yes, build them / make the play elements more engaging and addicting", accepting ideas 3, 1 and 2)   Status: built; listening and playtest gates pending. Review: [2026-12-05-conducting-play.md](../reviews/2026-12-05-conducting-play.md)

## Player experience
You stop catching and start conducting.

- **A challenge that fits you (adaptive density).** When you flow, the music hands you more: more of the melody becomes lights, they spread wider, and at high flow the counter-melody joins as a second stream of lights. When you struggle it thins to the strong notes, so you can find your footing. It changes at phrase boundaries, never mid-phrase, and nothing on screen says "difficulty".
- **Cue the sections.** Four sections sit at the corners of your space:
  - counter-melody top left, arpeggios top right, strings (pad) bottom left, percussion bottom right. (Inner voices were planned, but they are rarely present, so the pad replaced them.)
  - In each phrase one of them waits, quietly, with its light breathing. Point your light at it on a bar line (bar 2 or 3) and it enters full, with an accent and a burst of light.
  - If you don't, it comes in softly on its own at bar 3. The music never waits for you, and never goes empty.
- **Call and response.** Every few phrases, in the last bar, the lead falls silent and the space waits for you. Move your light up and down: each eighth note becomes a note in the chord, higher as you reach higher. Then the orchestra answers you: your shape returns in the strings an octave lower over the next phrase's harmony.
- **The pull to keep playing** (mastery, anticipation and surprise; no punishment, timers or fear of missing out):
  - *Almost:* a near miss shows a faint ring where the light was, so you see how close you came.
  - *Milestones:* at 8, 16, 32 and 64 in a row, the orchestra plays a flourish chosen by the seeded PRNG (harp glissando, glockenspiel cascade or a swell with a cymbal), and the picture flashes. You never know exactly which one comes.
  - *Personal best:* passing your best streak of the session (from 8 up) rings a high chime, and your trail turns gold until the streak ends.
  - *Decisions count:* cues and responses feed the same mood as caught notes, so conducting well builds the music toward triumph.

## Musical effect
- **Presence control** (`CONTROL_PRESENCE` = 253, new in the DSP core): a per-section level owned by the player, ramped like expression and multiplied onto it. The score's own expression is untouched.
  - The waiting section sits at 0.25 (quieter and darker).
  - A cued section goes to 1.15; one that enters by itself goes to 0.7.
  - At every phrase start all sections reset to 1, and the next waiting one is set.
- **Cue accent:** a well-timed cue also plays one note of the chord in that section's register, on the bar line.
- **Response:**
  - The lead's presence drops to 0.1 for the last bar and returns at the next phrase.
  - The player's notes are tones of the chord sounding at each eighth note, MIDI 60–84 by height, on the flute.
  - The echo is the same rhythm, an octave lower, re-fitted to the chord at each echo note, on the violins, at velocity 50.
- **Density:** which lead notes become lights (minimum gap 0.5 s at the lowest challenge, 0.16 s at the highest). At challenge ≥ 0.65 a second stream joins: the counter-melody, or the arpeggios where there is none. The score itself does not change.
- **Flourishes:** chord tones only, scheduled ahead of the audio clock.

## Pillar check
- **The score is the source:** cues sit on the score's bar lines and wait on the score's own sections; responses use the heard chord; density chooses among real score notes.
- **Fluid, not buttons:** every new act is steering.
- **Restraint:** one waiting section per phrase; a response at most every third phrase; flourishes only at milestones.
- **Healthy engagement:** no penalty beyond a quieter moment; the session never asks you to come back.

## Budget
- **Engine:** four Float64Arrays of 8 for presence, plus one multiply per section per block. No allocation.
- **World:** a fixed response buffer of 16 notes; section cue state in scalars; no allocation per frame.
- **Sprites:** the 4 section lights at most and 1 response halo.

## Proof and test
- `tests/conducting.test.mjs`:
  - **Presence:** hushing a section lowers its rendered level and raising it restores it, rendered offline in Node; the score's expression events still apply on top.
  - **Density:** a scripted, always-successful player reaches high challenge and gets more lights per phrase than a failing one; counter lights appear only at high challenge.
  - **Cues:** a player at the waiting section on a cue bar gets a cue action on that bar's frame, ahead of the audio clock. An absent player gets the automatic soft entry at bar 3. One waiting section per phrase.
  - **Response:** the response bar is the phrase's last bar and comes at most every third phrase. Moving produces notes on the eighth-note grid. The echo comes one phrase-boundary later, keeping the rhythm.
  - **Engagement:** milestones fire at 8 and 16; the best streak is flagged; near misses ring.
- Browser: no console or WGSL errors; section lights and the response halo visible in a screenshot.

## Kill criterion
- If cues pull attention from the melody so much that catches collapse, keep cues only on bar 2.
- If responses sound random, snap them to the previous call's contour range before cutting them.
- If milestones feel like a slot machine, keep only the personal-best chime.
