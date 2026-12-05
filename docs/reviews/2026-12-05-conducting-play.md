# Review packet: Conducting play
Design card: [conducting-play.md](../design-cards/conducting-play.md). Director: "Yes, build them" (adaptive density, section cues, call and response) and "make the play elements more engaging and addicting".

## What was built
- **Adaptive density (a challenge that fits you):**
  - `w.challenge` steps once per phrase halfway toward 0.35 + 0.65 × mood.
  - It sets the gap between melody lights (0.5 s down to 0.16 s) and how wide they spread.
  - From 0.65 a second stream of lights in the ornament colour joins: the counter-melody, or the arpeggios where there is none.
- **Section cues:**
  - Counter-melody, arpeggios, pad (strings) and percussion sit at the four corners.
  - One waits per phrase, hushed to presence 0.25, its light breathing faster as the cue nears.
  - Your light on it at the bar 2 or bar 3 line brings it in at 1.15, with a chord accent in its own instrument, sparks and a haptic tick. Otherwise it enters at 0.7 by itself on bar 3.
- **Presence** (`CONTROL_PRESENCE` = 253): a new player-owned level per section in the DSP core. It multiplies onto the score's expression and level, and the score's expression is untouched.
- **Call and response:**
  - At most every third phrase, while you are playing, the phrase's last full bar is yours: the lead is hushed to 0.1 and a halo surrounds your light.
  - Each eighth note where you have moved plays a chord tone by height on the flute; holding still holds the note.
  - Over the next phrase the violins answer with your rhythm and contour, an octave lower, fitted to the new chords.
  - A response of 3 or more notes counts as success.
- **The pull to keep playing:**
  - near misses leave a grey ring;
  - at 8, 16, 32 and 64 in a row, a flourish chosen by the seeded PRNG (harp glissando, glockenspiel cascade, or a string swell with a cymbal) plus a picture flash;
  - passing your session best streak rings a celesta chime and turns your trail gold until the streak ends;
  - cues and responses feed the mood, so conducting well builds toward triumph.
- **Healthy engagement by design:** no timers, no loss beyond a quieter moment, nothing that asks you to come back.

## Evidence (measured)
| Check | Result |
|---|---|
| Tests | 221 pass. New: `tests/conducting.test.mjs` (7) |
| **Music proof: presence** (offline render in Node) | A hushed section renders below 0.6× the level of the plain one; restoring returns it within 5%; the score's expression still shapes it while hushed. The minified worklet stays bit-identical to the unminified one |
| Density (real composer and world, 90 s) | Flowing (mood +1): challenge above 0.9 and over 1.4× as many lights as struggling (mood −1, challenge below 0.2). No second-stream lights while struggling |
| Cues | A player at the waiting section is cued on bar line 2 or 3, decided ahead of the audio clock, with accuracy above 0.5. An absent player gets soft self-entries, all on bar 3 |
| Response | At least 2 responses in 120 s; notes on the eighth-note grid, decided ahead; the echo reproduces the response's rhythm exactly one response-bar-length later; responses at least three phrases apart |
| Pitches | Responses are chord tones in MIDI 60–84, echoes in 48–72, flourishes all chord tones |
| Engagement | A flourish at 8 in a row; at least 3 near misses with nothing caught when steering just off; all instances finite |
| Layout | Every section corner is more than 0.38 from every being position and the gate, so a cue never chooses a being |
| Build | Minified 233,887 bytes, 91.4% of the budget |
| Browser (desktop, 412×915 emulation, live) | Started, dragged the light: the waiting section breathed in its corner, entered by itself when not cued, and misses lowered the mood (diagnostics). No console or WGSL errors. Frame times from the hidden, throttled pane are not valid |

## Fixed while checking
- The melody in Lumen is slow (0.4–2 s between notes), so a gap rule alone barely changed density. The second stream (counter-melody or arpeggios) provides it.
- Counter-melody and inner voices are often absent, so the pad (strings) replaced the inner voices in the cue rotation.
- A section waiting twice in a row got a restore and a hush on the same frame; now there is only one event.
- Responses were gated by challenge, which locked struggling players out of free expression; the gate is removed.
- Some phrases run slightly longer than a whole number of bars (4.02); the response bar now starts on the phrase's own last full bar line.
- The first corner positions were within choosing distance of the beings; they moved out.

## Unverified
- **Listening:**
  - Is a cued entry audibly fuller than a self-entry?
  - Does the hushed lead plus the flute response sound like an answer, not a hole?
  - Does the violin echo sit well under the next phrase?
  - Do flourishes feel like rewards, not noise?
- **Playtest:**
  - Are corner cues reachable while catching melody lights?
  - Do players discover cueing and responding without being told? The tutorial does not teach them yet.
  - Does the challenge feel fair?
- **Poco frame time.**
