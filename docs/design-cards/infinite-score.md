# The Infinite Score: one theme, endless styles, chosen by how you play
Milestone: after C (director, 2026-12-06: "more play elements based on the references which fit the infinite theme … more variety in the music itself to be switched up based on the play elements. This can include all genres of music … a fitting experience visually")   Status: **proposal, nothing built**. Needs the director's decisions in the last section before any code.

## The idea in one paragraph
The journey is a **spiral without an end**. Each turn of the spiral plays the same living themes again, but in a new musical style, and the style is the result of how you played the turn before. A style is not a new soundtrack. It is three independent **cards** laid over the same score: a **Pulse** (the rhythm and feel), a **Band** (who plays) and a **Colour** (the harmony dialect). A known genre is one combination of the three; every other combination is a fusion that also works. A handful of authored cards gives hundreds of styles, and the theme you know stays recognisable through all of them. That is what makes it infinite instead of random.

## Why cards and not a list of genres
- **Continuity:** a gate changes one card at a time, so two thirds of the music carries over. The soundtrack never restarts (design §3).
- **Variety for little data:** 5 Pulses × 3 Bands × 3 Colours is 45 styles from 11 authored cards. A full catalogue of 10 × 7 × 6 would be 420.
- **Discovery:** named genres are combinations to find, like recipes. Fusions are yours.
- **Nothing sounds wrong:** each card is validated alone and in combination offline; a combination that fails validation is never offered.

## The three cards

### Pulse: rhythm, tempo feel, the rhythm section's patterns
The score's harmony and melody stay; the Pulse decides how they are placed in time and what the rhythm section does.

| Pulse | What it does to the same phrase | Wave |
|---|---|---|
| **Drift** | No beat. Long tones, free entries, bass only on chord changes | 1 |
| **Straight** | What the game plays today | 1 |
| **Swing** | Off-beats late (about 2:1), walking bass, ride pattern, melody leans ahead of the bar | 1 |
| **Four on the floor** | Kick every beat, open hat between, bass on the off-beat, chords stabbed | 1 |
| **Half-time** | Backbeat on 3 only, lazy swing, sparse bass: the theme feels twice as slow at the same tempo | 1 |
| **Motor** | Running sixteenths in the accompaniment, no drums (baroque, minimalism) | 2 |
| **Shuffle / 12-8** | Three to a beat: blues shuffle, jig, slow ballad | 2 |
| **Backbeat** | Kick on 1 and 3, snare on 2 and 4, driving eighths | 2 |
| **Bossa** | Syncopated two-bar pattern in bass and comping, soft rim | 2 |
| **Breakbeat** | Double-time broken drums under the unchanged harmony | 3 |
| **One drop** | Weight on beat 3, off-beat chords, echo | 3 |
| **March** | Two-feel, snare rolls, bass on 1 and 3 | 3 |

Tempo never jumps: a gate may move it by at most about 12%, ramped over the transition bar. Bigger changes of energy come from half-time and double-time feels over the same clock.

### Band: who plays (timbre)
| Band | Lead, harmony, bass, percussion | Sound source | Wave |
|---|---|---|---|
| **Orchestra** | as today | recorded (VSCO) with synthesis fallback | 1 |
| **Combo** | electric piano, vibraphone lead, plucked upright bass, brushed kit | synthesis (new patches) | 1 |
| **Machine** | saw lead, warm analogue-style pad, sub bass, drum machine | synthesis (new patches) | 1 |
| **Brass band** | as today | existing | 2 |
| **Chamber** | solo strings, plucked keyboard, no percussion | existing strings + one new pluck | 2 |
| **Mallets and glass** | celesta, glockenspiel, harp, glass piano, soft timpani | existing | 2 |
| **Folk** | fiddle, flute, harp, frame drum | existing + one drum | 3 |
| **Guitar band** | plucked and driven guitar, electric bass, rock kit | synthesis; hardest to make convincing | 3 |

### Colour: harmony dialect and voicing
| Colour | What it does to the same chords | Wave |
|---|---|---|
| **Romantic** | what the game plays today | 1 |
| **Extended** | sevenths, ninths, rootless and shell voicings, a passing chord before cadences | 1 |
| **Modal** | suspended and added-note chords, drones, parallel motion, no leading-tone cadence | 1 |
| **Baroque** | sequences, suspensions, figured running bass (the idioms already built) | 2 |
| **Blues** | dominant sevenths on I, IV and V, blue-note grace notes in the lead | 2 |
| **Open** | fifths and octaves, pedal bass, big unisons | 3 |

### Named styles (combinations to discover; the atlas records them)
| Style | Pulse | Band | Colour |
|---|---|---|---|
| Symphonic (today's game) | Straight | Orchestra | Romantic |
| Ambient | Drift | Machine or Orchestra | Modal |
| Jazz | Swing | Combo | Extended |
| House | Four on the floor | Machine | Modal |
| Lo-fi | Half-time | Combo | Extended |
| *Wave 2:* Baroque, Minimal, Blues, Bossa nova, Synthwave, Brass march | | | |
| *Wave 3:* Drum and bass, Dub, Folk dance, Funk, Post-rock | | | |

Fusions need no name to work: Swing + Orchestra + Extended is a big-band film score; Four on the floor + Orchestra + Romantic is orchestral dance music. The first time a fusion sounds, the atlas notes it as yours.

**Honest limits:** these are the game's own themes *in the manner of* a style, not genre tracks. No vocals. Everything outside the orchestra is synthesised, so acoustic drum kits and distorted guitars are the weakest points; they are in later waves on purpose, each with a kill criterion.

## Play elements
Each is a principle already solved in the reference games (design §2), each changes the score (pillar 1), and none is scored or can fail (pillar 3).

| Play element | Principle from | What you do | What it changes in the music | When |
|---|---|---|---|---|
| **Ride the path** (built) | on-rails music games, gliding games | Glide along the melody | Legato harmony voice | each note |
| **Gates** | forked routes in endless runners; first-person depth selection | At the end of a turn the way forks into two or three gates. Steer through one, or through none | Swaps **one card**. None keeps the style and varies the theme | phrase boundary, after a one-bar transition |
| **Leaning** (what the gates offer) | worlds whose soundtrack follows where you go | Just play your way. Long calm arcs, rhythmic weaving, stillness, height | Nothing at once. It decides **which cards the next gates offer** (see below) | once per turn |
| **Sway** | embodied timing without scoring | In a style with a beat, weave left and right in time with the ground pulses | Percussion layers enter one by one (hat, ghost notes, fills) and leave again when you stop | bar boundary |
| **Sweep** | lock-on-and-release shooters that quantise every shot | Sweep through a cluster of up to eight motes; they light and wait | They fire together as a run in the style: a harp glissando, a walking fill, a drum fill, a synth arpeggio | next beat |
| **Beings** (built) | layer-and-combine music toys | Choose foundation, texture or ornament | The same three layers, played by the current Band in the current Pulse. A fourth, dim being **takes a layer away** | phrase boundary |
| **Stillness** | negative space in contemplative games | Stop steering for two bars | A breakdown: rhythm section drops out, pad and one voice remain. Moving again brings it back with a pickup | bar boundary |
| **Quiet-bar answer** (built) | call and response | Draw an answer in the quiet bar | Your shape becomes the **riff** of the next phrase in the current style (bass line in House, horn answer in Jazz, violins in Symphonic) | next phrase |
| **Bloom** | ordinary actions building to an audiovisual climax | Flow gathered over the turn fills a slow ring around the horizon | One tutti reprise per turn: full band, key lifted, the world's one big transformation (design §3: at most one per movement) | the turn's reprise |
| **Echoes** | knowledge that returns in loop-based exploration games | Nothing: it is a consequence | A turn later, the path you rode returns as a faint second line and the band quotes your earlier answer in the new style | development phrases |

### How leaning chooses the offers
The game watches four slow averages over a turn, all of them things the player already does:

| You tended to | The gates lean toward |
|---|---|
| glide in long, calm arcs | Drift, Straight; Orchestra; Modal |
| weave rhythmically, sway often | Swing, Four on the floor, Backbeat; Combo, Machine |
| stay low and still | Half-time, Drift; thinner bands |
| ride high, sweep often, answer the quiet bar | Extended, Baroque; denser pulses |

One gate is always what your playing leaned toward, one is a neighbour, and (when three are shown) one is a surprise from a seeded stream. Every gate is heard for at least two bars before it can be reached (design §3 choice economy): its card leaks into the music from the gate's side of the stereo field, filtered and quiet. Missing all gates is a valid choice.

## The shape of the infinite journey
- **A turn** is one movement of about 12 to 16 phrases: arrive in the new style, sparse → build → bloom → cadence → gates. The existing phrase form (question, answer, contrast, reprise, connective, transition) is unchanged inside it.
- **A rest** follows every bloom: a cadence and one connective phrase with no asks. It is the natural place to stop; the journey is saved there.
- **The spiral:** the realm (the place and its theme family) changes by travel as today. The style changes by gates. Both are independent, so the same forest can be heard as a symphony, a jazz club or a dance floor.
- **Return:** every few turns the first theme comes back in the current style. That is the anchor that makes endlessness feel like a journey and not a shuffle.

## Visual design: one world, re-lit by the music
The art direction stays one thing: light on night blue, drawn from the score. A style never swaps the world for another; it changes how the same world is lit and how it moves. Each card owns one visual dimension, following the design's own score-to-world table (§8).

| Card | Visual dimension | Examples |
|---|---|---|
| **Pulse** | **Motion.** How the world moves in time | Drift: slow tides, no pulses. Swing: staggered, late pulses and a gentle lilt of the camera. Four on the floor: one ring from the horizon on every beat, the ground breathing with the kick. Half-time: long, heavy swells. Breakbeat: quick scattered sparks. Flash limits and reduced motion apply to all |
| **Band** | **Material.** What light is made of | Orchestra: soft glowing bodies, warm halos. Combo: small warm points with wide blur, like lamps in haze. Machine: thin sharp lines and outlines, clean edges, a faint grid on the ground. Mallets: glassy facets and glints. Guitar band: grain and coarse sparks |
| **Colour** | **Palette and architecture** (already driven by harmony) | Romantic: full gradients. Extended: dusk hues, more colours per chord, soft asymmetry. Modal: few colours, wide symmetry, open horizon. Baroque: ordered, mirrored ornament. Blues: deep indigo with one warm accent |

The infinite theme, made visible:
- **The gate is a window.** Through each gate you see the same place in the other style's light and motion, and the path continues into it. Passing through, the new look spreads outward from the gate over the transition bar.
- **The spiral in the sky.** Each finished turn leaves one thin ring of light far above, tinted by its style. Over a long journey the sky becomes a record of where you have been. Echoes fall from those rings.
- **The dive.** After a bloom, the brightest point at the horizon grows until it holds the whole next turn, so the journey seems to go inward for ever (the Genesis signature of design §8, reused as the spiral's turn).
- **The constellation** on the pause screen replaces the atlas list: each card is a star, each discovered style a line joining three stars. Undiscovered named styles show as a faint line with a clue. No numbers.
- **The orchestra view** (built) keeps drawing what actually plays: in a beat style the drum hits become ground rings and the bass becomes the horizon's pulse.

## How it is built (music first)
- A style is data plus small pure functions in `src/music/`, applied after the director has planned the phrase and before the events are compiled: Pulse rewrites onsets and writes the rhythm section; Colour rewrites chord spellings and voicings; Band maps roles to patches. The planner, themes and validator stay the source of truth.
- The lead keeps its degree sequence in every style. Only its rhythm (swing, anticipation, augmentation) and ornaments change. This is the testable definition of "the theme stays recognisable".
- New procedural instruments in the DSP core: a drum kit (kick, snare, hats, ride, brushes), electric piano, sub and synth bass, saw lead, vibraphone. No samples beyond the approved library.
- The journey save adds the cards and gate choices to its per-phrase inputs, so replay stays exact.

## Pillar check
- **Every touch is a compositional act:** each element in the table changes notes, layers or cards.
- **Hear it before you see it, see it before you choose it:** gates leak their card for two bars; leaning is foreshadowed by what the gates show.
- **Nothing sounds wrong:** no timing is judged; cards are validated in combination; tempo is bounded.
- **The reward is the music and the world:** the sky rings and the constellation are records of music heard, not a currency.
- **Restraint:** one card per gate, one bloom per turn, a rest after it, a being that takes layers away, stillness as a breakdown.
- **Anti-pillars:** Sway and Sweep are not scored rhythm play; fewer layers is a first-class choice.

## Budget (nothing measured yet for this design)
- The build is at 245.25 KiB of the 250 KiB target (98.1%). This design cannot fit. Wave 1 adds five pulses, two bands of new instruments, two colours and four play elements.
- Frame: gates, sky rings and motes must fit the 192-sprite cap or it must be raised and measured with `?bench`.
- Audio: a drum kit adds voices; the voice budget and CPU on the Poco are unmeasured.

## Proof and test (before any visuals)
- **Listening pack for the director:** the same four phrases of Lumen rendered offline in every wave-1 style and three fusions (`npm run listen`), plus one gate transition for each card.
- Automated, in Node:
  - every wave-1 combination passes the validator for all three families;
  - the lead's degree sequence is identical across styles;
  - drum and bass events sit on each Pulse's grid, and the measured swing ratio is in range;
  - no tempo step above the limit, and no stuck or cut notes across a gate;
  - with all cards at Straight, Orchestra and Romantic, the output is identical to today's game;
  - a saved journey with gate choices replays to identical events.
- Play: a scripted player who never steers still gets a complete, valid turn and passes through no gate.

## Suggested order (each an increment with its own card and review)
1. **Pulse and the drum kit**, music only: Swing, Four on the floor, Half-time, Drift over today's band. Listening pack.
2. **Bands and Colours:** Combo, Machine; Extended, Modal. Listening pack of the five named styles and fusions.
3. **Gates and turns:** the fork, the leak preview, the transition bar, the rest and the save.
4. **Sway, Sweep, Stillness, the layer-removing being.**
5. **Visual identity per card,** the gate window, the sky rings, the dive, the constellation.
6. **Leaning, Echoes, Bloom tuning,** then wave 2 cards one at a time.

## Kill criteria
- If a Pulse makes the themes unrecognisable in the listening pack, it is dropped, not patched.
- If a synthesised Band sounds like a toy next to the recorded orchestra, it ships only as a colour inside the orchestra (for example a drum machine under strings), or not at all.
- If gates make the journey feel like a menu, show two instead of three and lengthen the turn.
- If Sway reads as a rhythm test in playtests, percussion layers follow flow instead.

## Decisions for the director
1. **Bundle size (design §1).** The 250 KiB target cannot hold this. Options: raise it (a new figure after increment 1 is measured), or keep 250 KiB and cut the scope to Pulses only.
2. **Synthesis only outside the orchestra?** The sample rule allows only VSCO 2 CE. Drum kits and electric instruments would be synthesised. The alternative is approving a second CC0 library for a kit.
3. **Scope of wave 1:** the five named styles above, or a different first five.
4. **Milestones:** this is a new milestone after C (or it replaces parts of D and E's order). C's own open gates (listening, visuals, playtest, Poco) stay open either way.
