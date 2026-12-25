# Six recipes: Echoes, Undertow, Return
Milestone: C   Status: built; listening, visual and playtest gates pending. Review: [2026-12-25-six-recipes.md](../reviews/2026-12-25-six-recipes.md). Completes [discovery-recipes.md](discovery-recipes.md).

## Player experience
Three more things to find by combining what you already do. Each is named once, joins the atlas, and has a clue until then.

| Recipe (design §9 row) | You do | You hear | You see |
|---|---|---|---|
| **Echoes** (Plucked arpeggio + echo) | Have the star twice, then answer the quiet bar | The harp plucks an arch each bar, and every pluck repeats in time, softer | Arches of light rise one behind another, one per repeat |
| **Undertow** (Bass + rhythmic displacement) | Bring the low orb and the star together | The bass leaves the beat and reaches the next chord early; everything else keeps the meter | Each off-beat bass note pulls the path down and closes a ring on the ground |
| **Return** (Earlier theme + new harmony) | Have the crystal and hold the swell as a reprise begins | The same melody, note for note, over other chords, home at the end | The colours of the place turn, and the landmark of the place you came from rises again |

## Musical effect
- **Echoes** (`echoes`, accompaniment idiom): four quarter notes a bar; three repeats a dotted eighth apart, each at 0.62 of the last. A repeat that would clash with a new chord stays silent.
- **Undertow** (`offbeat`, bass idiom): one downbeat, then only off-beat eighths; the last of each bar is the next chord's root. Over a pedal point the note stays and only the rhythm moves. Not in Drift, which has no beat to pull against.
- **Return** (`newHarmony`, transform): no melody note changes; every chord but the last tonic gets another root that carries the melody's strong notes. No other variation is applied to that phrase.
- Echoes and Undertow are written after the pulse has shaped the phrase, so the pulse cannot thin them out.
- Acts that complete two recipes (Mirror and Echoes, Opening and Return) give the undiscovered one first, then take turns.
- The repertoire uses Echoes and Undertow in development phrases; Return only comes when the player brings it.

## Old pieces
A journey now stores the composer's rules (`rules: 2`). One without them replays by the first rules, with three recipes. A link uses bit 16 of its flags for this.

## Pillar check
The score is the source: every picture reads the committed phrase. The path is pulled only at a distance, never where a note is caught, so the aim stays true.

## Budget
Up to 45 more sprites in an Echoes phrase, of 192. No new shader, voice or patch.

## Proof and test
`tests/six-recipes.test.mjs`, including fingerprints of eight journeys taken from the build before this one.

## Kill criterion
- Echoes clutters the melody: two repeats instead of three.
- Undertow sounds like a mistake rather than a pull: keep the early root, put the rest back on the beat.
- Return is not recognised as the theme: change only the middle chords.
