# Smithed turning points (the Sound Smith from Equilibrium Eternal)
Milestone: Infinite Score (director, 2026-12-22: "See if we can use the sound tool … and use this for the style")   Status: built; listening gate pending. Review: [2026-12-22-sound-smith.md](../reviews/2026-12-22-sound-smith.md). Follows [bands-and-colours.md](bands-and-colours.md) and [gates.md](gates.md).

## Player experience
When the music arrives somewhere, you feel it land, in the material of whoever is playing: light for the orchestra, wood for the combo, electricity for the machine. Just before, the air is drawn in.

## What is taken from the tool
The Sound Smith (`scripts/sfx/smith.py` in cardcraft-eternal) builds an effect from layers with one job each, on one downbeat, and measures the result against rules for punch. Taken over:
- **Its synthesis**, rewritten in JavaScript (`src/audio/smith.js`): tones, noise, struck bodies, grains, arcs, whip cracks, and the tape-like glue.
- **Its recipes**: "holy", "nature", "arcane" and "lightning", reduced to their synthesized layers and to one root note, so they can follow the harmony (`src/audio/smith-recipes.js`).
- **Its rules**, as an automated check (`npm run smith`, `tests/smith.test.mjs`).

**Not taken: the recordings.** Design doc §1 allows samples from VSCO 2 CE only, and the Sonniss licence does not allow passing its sounds on loose, while Qualia's pack is a public folder of single sounds.

## Musical effect
Percussion written into the score; melody, harmony, form and every other note stay as they were.

| Sound | When | Pitch |
|---|---|---|
| **strike** | the first beat of a big arrival (`hit`); more softly where a new style card begins | the root of the chord |
| **gather** | the last 0.5 to 1 s before a big arrival (`riser`); more softly before a new realm. Ends exactly on the bar line, also through a slowing bar | the root of the last chord |

None in a drop, and none for the brass band.

## World effect
None added.

## Pillar check
- **The score is the source:** they are score events, saved, replayed and exported to MIDI.
- **Restraint:** only at moments the form already marks. Risk: effects that sound like an arcade game. Avoided by tuning them, keeping them under the music, and never tying them to a touch.

## Budget
Six sounds, rendered once at startup, one at a time. No download, no engine change. Two more tracks at most (validator limit 23 → 25).

## Proof and test
`tests/smith.test.mjs`: the tool's rules, determinism, the exact end of a gather, timing through the engine, and where the score uses them. `npm run audio-check` for the whole mix.

## Kill criterion
The director hears an effect laid over the music instead of the music arriving.
