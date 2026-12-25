# Leaning and echoes: the way follows how you play
Milestone: Infinite Score, increment 6 (director, 2026-12-25: "Try to improve everything based on the initial design vision")   Status: built; listening and playtest gates pending. Parent: [infinite-score.md](infinite-score.md). Changes the offers of [gates.md](gates.md) and [blooms.md](blooms.md).

## Player experience
You just play your way. If you weave with the beat, the way ahead opens toward swing or a dance floor; if you rest low, toward slow and half-time music. And a melody you rode in the last turn comes back in this one, far off to one side, played by whoever plays now.

## Musical effect
- **Leaning.** Over a turn the game adds up seconds of four manners: long calm arcs (or riding the path), weaving, low and still, reaching high (sweeps and answers count too). At the fork one gate is the card that suits them most, together with the layers you built (half weight); one is a neighbour, a card that shares a named style with the first; the third is a surprise, the least heard. A card that has played a lot loses weight, so one way of playing does not circle between two styles.
- Someone who played less than 20 seconds in a turn gets the gates as before.
- **Echoes.** The world notes which half bars of each melody were ridden. In the development phrases of the next turn the longest rides return, one per phrase, each once: moved to the key of the day, on the tones of the chord of the day, an octave lower, entering where the melody leaves room. Horn, flugelhorn or voices, by band.
- **The gates' root.** A gate now spells the chord from its real root, with the third, fifth and seventh that are sounding.

## World effect
None of its own: the gate that leans is the larger one, as before, and the echo's notes light up in the chord sky like every inner voice.

## Pillar check
- **Every touch is a compositional act:** riding a path now has a consequence a turn later.
- **Nothing sounds wrong:** the echo never meets the melody at a semitone, and nothing is judged.
- **Restraint:** one echo per phrase; none while the player has taken the texture layer away.

## Budget
About 5 KiB minified; at most one more track with a dozen notes. No new sprites.

## Compatibility
A journey stores the card that was taken, so what the gates offered does not matter to a replay. Ridden half bars are one new optional number per phrase; journeys without it get no echo. In a link they are flag 64 and one byte per phrase.

## Proof and test
`tests/leaning.test.mjs`: scripted players of each manner get a gate that suits them; everything but the echo is unchanged in the same journey; a link made before this change plays the same notes.

## Kill criterion
- If players cannot tell the echo from the band in a listening test, it gets a bar of its own or goes.
- If the leaning gate feels like being put in a box, the surprise becomes the larger one.
