# Sway, Sweep, Stillness and the dim being (Infinite Score, increment 4)
Milestone: Infinite Score (director, 2026-12-15: "Yes, start them")   Status: built; listening, visual and playtest gates pending. Review: [2026-12-15-sway-sweep-stillness.md](../reviews/2026-12-15-sway-sweep-stillness.md). Parent: [infinite-score.md](infinite-score.md). Follows [gates.md](gates.md); the listening gates of increments 1 to 3 are still open.

## Player experience
Weave from side to side and drums gather around your weaving. Draw your light through a string of small rings and they answer together as a run, in the order you touched them. Stop, and the band stops with you: only the harmony and the melody stay. Move, and it comes back in. And once you have built the music up, a dim being offers to take a layer away again.

## Musical effect
| Element | You do | The music does | When |
|---|---|---|---|
| **Sway** | Weave left and right about once every beat or two, in Swing, Four on the floor or Half-time | Up to three layers join, one per bar: hats between the beats, ghost notes, then fills. They leave one per bar when you stop | bar line |
| **Sweep** | Draw through a string of up to eight rings | They play as one run. **Height is pitch, your order is the order**, so the same string swept back runs the other way. Harp glissando (Orchestra), vibraphone run (Combo), sixteenth arpeggio (Machine), with a light drum fill in a beat style. All eight end on an accent | next beat |
| **Stillness** | Stop steering for two bars after you have been playing | Bass, drums, arpeggio and counter-melody drop out; harmony and melody stay. Moving brings them back with a pickup | bar line |
| **Dim being** | Steer into it, like any being | Takes away the layer you have built up most, for four phrases, or until you choose that being again | phrase boundary |

- **Sway is not judged.** Any steady weaving counts; the music supplies the timing. Gliding along the path never counts as swaying.
- **Sweep** comes at most every third phrase, on the second bar. The path pauses for it, no section waits in that phrase, and it never shares a phrase with the quiet bar. Rings not touched just fade.
- **Stillness does not punish listening.** It needs real steering first, and ends by itself after four bars. Someone who puts the phone down hears one breakdown, then the full music.
- **Dim being:** it appears only when there is something of yours to take. Steering toward it already hushes that layer, so you hear the choice before making it.
- Sway, Sweep and Stillness are live playing, like the harmony voice: they sit on top of the score and are not stored in the journey. The dim being changes the score, so it is stored and replays exactly.

## World effect
- Sway: a ring spreads from your light on each beat while layers play.
- Sweep: small rings on a curve; a touched one fills with light, then each flares on its own note.
- Stillness: the journey slows and the picture dims to your light; it opens again on the return.
- Dim being: a hollow, broken ring in the colour of the layer it takes.
- One caption for each, the first time only, remembered between sessions.

## Pillar check
- **Every touch is a compositional act:** layers, a run you shape, an arrangement you thin.
- **Nothing sounds wrong:** runs use the sounding chord; drums use the pulse's own grid; no timing is scored.
- **Restraint:** two of the four take something away.

## Budget
Estimated: 8 KiB minified (measured: 14.7), at most 8 more sprites, at most about 12 more short voices.

## Proof and test
- Music (`tests/plays.test.mjs`): drums only on the pulse's grid and never doubling the score's own hits; runs are chord tones in range, follow the touch order and fit every band, pulse and realm; releasing a layer validates in every style, lasts four phrases, replays exactly; a journey without these elements is identical to before.
- World: weaving brings layers in one per bar and they leave; gliding and idling bring none; a sweep fires once, on a beat, ahead of the audio clock; stillness starts on a bar line after two bars, ends on movement or after four bars, never happens to someone who has not played, at a fork or in the quiet bar.
- Audio check: added drums and runs present in the audio and in level; the breakdown really removes bass and drums, and they return to their level.
- Browser: each element once, console clean, screenshot.

## Kill criterion
- If Sway reads as a rhythm test, the layers follow flow instead.
- If Stillness surprises people who rest their finger, it needs a lifted finger.
