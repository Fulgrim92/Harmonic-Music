# Film-music emotion system
Milestone: A/C (director request: "think of movie music to inspire us in a coherent and fluent way to change emotional switches")   Status: built; listening gate pending

## Player experience
The music has a story. It drifts from serene to wonder, darkens into mystery, builds into tension, breaks into triumph, and settles into melancholy or peace. The changes never feel like a track skip: you feel a swell coming before the big moment, or the orchestra suddenly falls away to a single flugelhorn. The theme you know comes back changed by what happened.

## Musical effect
**Six emotions,** each a set of targets: mode relative to the realm's home key, tempo nudge, intensity tier, register, and a preferred colour.

| Emotion | Mode | Tempo | Texture |
|---|---|---|---|
| serene | home | −4 BPM | thin, warm |
| wonder | major, colour chords | ±0 | high strings, glockenspiel |
| mystery | minor | −2 BPM | low register |
| tension | minor | +4 BPM | dominant pedal, tremolo |
| triumph | major | +6 BPM | tutti, low brass |
| melancholy | minor | −8 BPM | solo instrument, sparse |

**Theme transformation (leitmotif technique, as in John Williams and Howard Shore):** themes are stored in scale degrees, so the same motif changes mode without changing its shape. Major becomes minor for melancholy, minor becomes major for triumph, and the contour and rhythm stay recognizable.

**Transition techniques,** each a phrase-level rule:

| Technique | Used for | What it does | Inspired by |
|---|---|---|---|
| riser | into triumph | the phrase before climbs (tension rising to 1, timpani roll, cymbal swell into the bar line); the arrival opens with a tutti hit (crash, bass drum) | Hans Zimmer, James Horner builds |
| drop | from a loud state into melancholy or serene | the next phrase opens subito piano on a solo instrument | common film practice: the sudden intimate cut |
| lift | into wonder | a one-phrase chromatic-mediant shift (tonic up or down a major third, sharing a common tone with the previous chord), then home again | Williams, Hisaishi: the "awe" modulation |
| pedal | into tension | the bass holds the dominant under changing harmony | suspense scoring generally |
| amen | into serene after tension or triumph | the phrase closes plagally (IV–I or iv–I) | Horner, hymn practice |

**Arc:** each realm has a narrative arc of target emotions by form slot:
- Genesis: serene, wonder.
- Forest: mystery, wonder.
- Cathedral: tension, triumph, serene.

Player intents bend it: Foundation pushes toward tension and triumph, Texture toward wonder and melancholy, Ornament toward wonder.

**Smoothing:** a jump between distant emotions always goes through a transition technique, and there is never more than one change per phrase.

## World effect
The emotion and technique are phrase metadata (light, colour and camera in Milestone B can follow them).

## Pillar check
- "Nothing sounds wrong": every transformed phrase passes the same validator.
- "Restraint": triumph and risers are rare, and the arc returns to calm.

## Budget
Planning only; under 10 ms per phrase on desktop.

## Proof and test
- Mode transformation keeps contour and rhythm.
- Each technique has its defining property (riser rises and ends with a swell, hit opens with a crash, drop opens soft and thin, lift shares a common tone and returns, pedal holds the dominant, amen ends IV–I).
- A distant jump always uses a technique.
- Long runs visit several emotions.
- All plans valid; causality and soak pass.

## Kill criterion
Drop it if listening finds the switches feel abrupt or melodramatic. Then reduce the arc to two or three emotions per realm.
