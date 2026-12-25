# Gates and turns (Infinite Score, increment 3)
Milestone: Infinite Score (director, 2026-12-15: "Yes, start the gates")   Status: built; listening, visual and playtest gates pending. Review: [2026-12-15-gates.md](../reviews/2026-12-15-gates.md). Parent: [infinite-score.md](infinite-score.md). Follows [bands-and-colours.md](bands-and-colours.md); the listening gates of [pulse.md](pulse.md) and Bands and Colours are still open.

## Player experience
At the end of a turn the music takes a breath and the way ahead forks. Two or three rings come toward you, and each already sounds: one ticks in swing, one hums with synthesizers. Steer toward one and it grows clearer while the others step back. Fly through it and the same theme goes on in that new style. Pass between them and the music stays as it is.

## Musical effect
- **A turn** is 10 to 16 phrases (about two to three and a half minutes) and ends in the existing connective phrase (`C~`), which already rests: no melody path. Such a rest also asks for nothing else: no waiting section, no quiet bar, no beings, no travel ring. If a journey was cut short by early travel, the director adds a rest after the next reprise once a turn has lasted 12 phrases. A journey without early travel keeps its form exactly.
- **Offers:** every gate swaps **one** card. The first rest offers two gates (a Pulse and a Band); later ones offer three (Pulse, Band, Colour). Each offers a card that is not playing now, the least heard first, ties from a seeded stream. Since increment 6 this holds only for someone who hardly plays; see [leaning.md](leaning.md).
- **The leak:** for two bars each gate plays its card from its own side of the stereo field, quiet and with more hall, on the sounding chord and the sounding beat. A Pulse gate plays its drum pattern, a Band gate its instruments, a Colour gate its way of spelling the chord. The three kinds layer into one texture. The gate your light is nearest is the clearest.
- **Commitment:** steering chooses, and can change its mind, until half a second before the phrase boundary. The next phrase is planned with the new card.
- **The transition bar** is the first bar of the new phrase. A new Band enters while the old band's harmony holds one more bar underneath. New drums keep time only for that bar, then play a fill into bar 2.
- **Tempo:** a Pulse has its own tempo feel: four on the floor +12%, swing +6%, half-time and drift −6%, straight unchanged. It glides there by at most 4% per phrase (the emotions of the film system move the tempo on their own as before). *This refines the parent design, which put the whole ramp in one bar: a ramp inside a bar would pull the bar grid that previews, cues and answers rely on.*
- **Melody, form and journey** stay the same whatever is chosen.

## World effect
- A gate is a ring with a sign inside, in the colour of its kind. **Pulse:** the bar drawn as a circle with a bead on each stroke, each lighting as it sounds. **Band:** soft halos, small warm lamps, or thin sharp lines. **Colour:** petals, three, five or four, as many as the chord has voices.
- Passing through, the ring opens around you. The line at the bottom names what changed, or the style if it has a name ("Jazz"), and the place name at the top keeps showing it.
- The gate as a window onto the other style's light, the sky rings and the constellation are increment 5.

## Pillar check
- **Hear it before you choose it:** two bars of leak before a gate can be reached; steering is listening.
- **Nothing sounds wrong:** only validated cards are offered; missing every gate is a real choice and changes nothing.
- **Restraint:** one card per gate, one fork per turn, nothing else to do in that phrase.
- **Not a menu:** no text to read before choosing; the sound and the sign carry it.

## Budget
Estimated: 6 KiB minified (measured: 12.0); at most three more sprites; at most about a dozen quiet voices during two bars of a thin phrase. Measured in the review.

## Proof and test
- Music (`tests/gates.test.mjs`): without early travel the form is unchanged and rests come every 10 to 16 phrases; with early travel a rest still comes by phrase 16 of a turn; offers are never the current card, one per kind, and every card gets offered in a long journey; choosing changes only that card; not choosing gives the same events as a journey that never had gates; the gate's own tempo steps stay within 4%; transitions validate from every card to every other in every family; replay is exact.
- Leak: every note is a chord or key tone in its instrument's range; a Pulse gate's strokes lie on that Pulse's real grid; the leak comes from its side (measured in rendered audio) and stays under the music.
- World: each gate is heard in at least two bars before it arrives; steering in, changing one's mind and passing between give the right result; an idle player goes through none; no beings, path, section or quiet bar in that phrase.
- Browser: fly through a gate, hear the next phrase planned with the card, console clean, screenshot.

## Kill criterion
- If the fork feels like a menu, offer two gates always and lengthen the turn.
- If the leaks are mud on a phone speaker, only the nearest gate sounds.
