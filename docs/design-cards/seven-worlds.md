# Seven worlds
Design doc §8, the four realms left for later milestones (director, 2026-12-25: "improve everything based on the initial design vision")   Status: built; listening, visual and phone gates pending. Builds on [realm-places.md](realm-places.md) and [luminous-depth.md](luminous-depth.md).

## Player experience
The way no longer turns back after the cathedral. It leads through a garden that cannot exist, past a black sun, into a woven mind and out into golden light, where the very first theme returns. Then the next journey begins. A world you have reached waits as a light on the start screen, and you can begin there.

## The worlds
| World | Music (`src/music/families.js`) | Place |
|---|---|---|
| Impossible Garden | Knot: F lydian, 88. The question reads the same backwards; the answer is the question upside down | A checkered path under a hanging lawn, doors and triangles that cannot be built, stairs that climb round towers |
| Singularity | Abyss: C sharp minor, 66. Deep bass, the Neapolitan chord pulls down, the close opens into major | A black sun with its disc, rings around the way, splinters, a grid that bends |
| Infinite Mind | Weave: G major, 104. Groups of 3+3+2 against threes | Braided gates, ribbons, a mountain made of itself, a woven floor |
| Transcendence | Home: E major, 70. The first theme returns; its contrast remembers river and cathedral | A golden sun with seven lights, one for each world, everything in pairs over clouds |

## Rules
- The order is `FAMILY_ORDER`; an untouched journey through all seven takes about 19 minutes.
- Pieces and links from before stay in three worlds and keep every note: the director's `worlds` option is 3 unless the game asks for 7.
- A world counts as reached when its own music sounds, not on the way there. Listening to a piece reaches nothing.
- The start row stays away until there are two worlds to choose from. A world not reached is an empty ring without a name.

## Budget
Only the first world's shaders are waited for; the others are prepared while the first one plays. The sky draws the early or the late worlds, and both only during a crossing. No mesh has more than 1,500 triangles.

## Proof and test
`tests/worlds.test.mjs`, `tests/scenery.test.mjs`, `tests/meshes.test.mjs`, and every test that runs over all families.

## Kill criterion
If a world does not feel like a new place with its own music within its first two phrases, it leaves the journey until it does.
