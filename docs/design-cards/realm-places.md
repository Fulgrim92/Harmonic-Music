# Realm places
Milestone: B (visual plan step 2, director: "how to proceed actual visuals" → "Proceed")   Status: built; visual gate pending

## Player experience
You no longer fly through an empty gradient. You travel forward through a place, and the place belongs to the music that is playing.
- **Genesis (Lumen):** a quiet, open horizon of light. Low dunes of pale ground, a far ridge, luminous dust hanging in the air, and very few objects, so the negative space carries the scene. As the theme returns, a few tall light filaments rise far away, the "single tone unfolding" into structure.
- **Living Forest (River):** soft hills, a glowing river winding toward the horizon, and bioluminescent branching trees on both banks with lantern lights at their tips. The forest grows as the motif recurs, from saplings to a full canopy.
- **Crystalline Cathedral (Vault):** a nave of pointed glass arches receding in depth, with nested inner arches and a rose window, and crystal shards hanging between them. The architecture unfolds as harmony gets richer: first bare pillars, then arches, then the recursive inner arches.
- **Travel between realms is a journey, not a cut.** New scenery always appears at the far end in the current realm, so after a realm change the old place passes by you and the new one approaches from the horizon over a few bars. The sky colour crossfades as before.

## Musical effect
None directly. The world reads committed score state only (family, tempo, the phrase count within the family, and the director's texture level). It never steers the music.
- **Speed:** forward travel speed follows the tempo of the phrase that is sounding, and the player's dynamics add a little more.
- **Growth:** growth per realm is `min(1, phrasesInFamily / 6)`. In the Cathedral, `levels.texture` adds to it.

## World effect
The composition follows design doc §8:
- **Background:** sky gradient, two parallax ridge silhouettes on the horizon (realm-shaped: Genesis gentle, Forest rounded hills, Cathedral distant spires) and fog bands.
- **Midground:** scenery instances such as trees, arches, shards, filaments and dust, placed deterministically by seed. They approach in true perspective (the same `project()` as the beings) and fade in from fog.
- **Foreground:** a ground plane in matching perspective (the Forest's is cut by the river), the beings and motes. The play lanes in the centre are kept clear: scenery stands at |x| ≥ 1.05, except for the arches, which span the nave over the play area.
- **Lighting:** dark silhouettes with rim light from the horizon glow, bioluminescent emission on branches and tips, glass edges catching the glow, and fog colour taken from the realm's glow.

## Pillar check
- **Score is the source:** the world grows with the theme's recurrence and harmonic richness. Speed is tempo. Nothing is random in time; placement is seeded.
- **Negative space:** Genesis stays sparse on purpose, and the centre lanes stay clear in every realm.
- **Readability:** scenery is drawn first, darker and fogged, so the beings stay the brightest things on screen.

## Budget
- One more instanced draw: up to 64 alpha-blended scenery quads, drawn far to near before the sprites.
- The sky shader gains ridges, fog and the ground.
- Pure `src/game/scenery.js` uses preallocated typed arrays and allocates nothing per frame.
- About 7 KB of extra source in the bundle. The minifier is step 4.
- **Phone risk:** overdraw from near, large quads. Mitigation: quads are clipped to their shape's bounds, and near scenery fades out below d = 0.06.

## Proof and test
`tests/scenery.test.mjs`:
- deterministic for a seed;
- objects approach (depth decreases) at a speed that follows tempo;
- scenery spawned after a realm change belongs to the new realm, while old scenery stays until it passes;
- growth raises density and scale;
- the centre lanes stay clear;
- instances are finite and bounded;
- instances are written far to near.

Then a browser check: screenshots of all three realms, no console errors.

## Kill criterion
If the director's visual review finds the places read as "floating primitives" rather than places, or if the scenery competes with the beings for attention, rework the shapes before adding any more object types.
