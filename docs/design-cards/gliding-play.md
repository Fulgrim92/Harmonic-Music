# Gliding play: the melody path, the visible orchestra and a calmer flow
Milestone: C (director, 2026-12-05: "visualise the actual playing of the music better and improve the play elements into a more beautiful flow. It is too monotonous and hectic, because the pressing does not fit the gliding collecting. Think of game concepts already solved in similar games and adopt them as principles.")   Status: in progress

## Diagnosis (from the code, not from playing)
- **The pressing:** every caught light is a separate hit judged at one instant (within 0.24 of its centre, at its note), and it answers with a short plucked harp or celesta note (0.7 s). That is a button-press loop: tap, plink, tap, plink. Steering, however, is a continuous glide. The input and the sound disagree.
- **Hectic:** up to six things can ask for attention in the same bar: melody lights (up to one every 0.16 s), a second stream of lights, approach rings closing, the three beings rising, a waiting section in a corner, the quiet bar. Combos also speed the journey up by as much as 60%. Feedback is mostly flashes: double ripples, sparks, near-miss rings, milestone flashes.
- **Monotonous:** every phrase asks for the same thing in the same way, whatever its musical role (question, answer, contrast, reprise, connective, transition). Only the lead is visible as play; the rest of the orchestra is heard but not seen.

## Principles adopted from other games (as principles; QUALIA's own look and music)
| Principle | Where it is solved | How QUALIA adopts it |
|---|---|---|
| **Paths, not points:** notes that belong together are one line you ride; a long note is a stretch you hold | slider and sustain notes in rhythm games; riding the track in music-surfing games; trails of collectables in on-rails music games | The melody of a phrase is one luminous **path**: height is pitch, the path meanders slowly in time, long notes are long bright stretches. You glide along it; there is nothing to hit. |
| **Generous capture and a soft magnet** | magnetic pick-up in on-rails music games; petals gathered by passing near them in wind-gliding games | A note counts if your light came close to the path **at any moment** in its last 0.35 s; the radius grows with your flow. Near the path, your light is gently drawn onto it. |
| **Sloppy input, exact music** | lock-on shooters that quantise every shot to the beat; block puzzlers that clear on the beat | You only steer; the harmony is always placed exactly on the score's notes, ahead of the audio clock (as now). |
| **The input sounds like the gesture** | gliding games where the music swells while you fly instead of beeping per item | Riding the path plays a **sustained, legato harmony voice** (violins, with violas and choir joining as you flow) tied from note to note. No more plucks per catch. |
| **Breathing structure** | alternating calm and intense sections in journey and flow games; levels that rest between climaxes | Each phrase's musical role sets what is asked: question, answer, reprise and development carry a path; the contrast phrase carries a path only in its first half; connective and transition phrases have **no path**: you just glide and look. The path also ends a bar and a half before the beings arrive, so choosing never competes with gliding. |
| **See every voice** | rail shooters whose world is built from the music's layers; 3D piano-roll visualisers | The whole orchestra becomes visible as it actually plays, note by note, from the compiled score: bass as wide rings at the horizon, pad and strings as a "chord sky" (each sounding chord tone a soft light; pitch class sets its place, octave its height), arpeggios and harp as falling drops, the counter-melody as a second, thinner path. |
| **Restraint in feedback** | gentle feedback in contemplative games | One soft ripple per note on the path; no approach rings, no double ripples or spark bursts, no near-miss rings; milestone flashes much weaker; the journey speeds up by at most 25% (was 60%). |

## Player experience
You glide along the melody, and the strings sing with you while you stay on it. When the phrase rests, the path ends and you drift and watch the orchestra light up the sky. As the music reaches a choice, the path has already ended and the beings have your full attention. Losing the path is never a fail: the harmony fades out, the path dims behind you, and you can rejoin at any moment.

## Musical effect
- **Harmony voice:** each caught path note plays a chord tone on your side of the melody (unchanged rule), now on **violins, legato**, lasting to the next path note (tied) or the note's own length, velocity 44 to 66 by how centred you are. At a streak of 4, violas join; at 8, the choir ("ooh") an octave out. Velocities follow the existing voice rules.
- **Counter path:** the counter-melody shows as a second path when the challenge is high or in a Counterpoint phrase (it replaces the braid). Catching it plays nothing new; it counts toward flow.
- The score itself does not change; the presence, cue and response rules do not change.

## World and visuals
- Path: up to 40 beads per frame along the path between path notes (smooth interpolation), note heads brighter, sustained notes as bright stretches. The meander is a slow function of time, not of the note index, so consecutive notes never zig-zag.
- Performance sprites (pure module `src/game/performance.js`): a pool of 48 notes taken from the sounding phrase's events at the audio clock, drawn by role as above, each living for its real duration and fading with its velocity.
- Sprite cap 128 → 192.

## Pillar check
- **The score is the source:** the path is the lead's actual notes; the chord sky is the actual chord tones sounding; nothing is drawn that the orchestra is not playing.
- **Fluid, not buttons:** no instant judgement; the sound of play is legato.
- **Restraint:** fewer simultaneous asks per bar; rest phrases; quieter feedback.

## Budget
- Bundle: the removed rings, near misses, links and braid pay for part of the new code; the rest must fit in the 3.8 KiB left. If it does not, stop and ask the director before going over 250 KiB.
- Frame: path beads and performance sprites are written into preallocated arrays; no allocation per frame. Up to 64 more sprites (desktop GPU cost to be measured with `?bench`).

## Proof and test
- **Music proof (offline, Node):** a player who follows the path position catches at least 90% of path notes; the harmony events land exactly on the lead's note frames; each harmony note is legato and lasts until the next path note; a player 0.5 away catches nothing. Connective and transition phrases spawn no path notes; contrast phrases only in their first half; no path note within 1.5 bars of a choice.
- **Performance:** every bass, pad, arp and counter note of a phrase produces exactly one performance sprite at its own frame and none before it; sprites end with the note.
- **Calm:** no approach rings or near-miss rings remain; pace is at most 25%.
- Browser: screenshots of the path and the chord sky; console clean; `?bench` on desktop.

## Kill criterion
- If gliding feels too easy to be engaging, shrink the capture radius and the magnet before bringing back point hits.
- If the chord sky clutters the picture, show only the pad's top voice before removing it.
