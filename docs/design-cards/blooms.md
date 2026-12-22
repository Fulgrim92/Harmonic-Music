# Blooms: peaks with secrets, gates that answer, pieces you keep
Milestone: Infinite Score (director, 2026-12-22: "improve further")   Status: built; listening, visual and playtest gates pending. Follows [the-turn.md](the-turn.md); takes up ideas 3 to 5 of the gameplay proposal.

## Player experience
Double two kinds of layer and the ring starts to sparkle: this peak will be something new. The theme comes back as a toccata, a big band, an aurora. At the fork the larger gate answers how you just built. When you pause, the pieces you finished are there to hear again.

## Musical effect
| Doubled | Orchestra | Combo | Machine |
|---|---|---|---|
| Ground and star | Toccata: running low strings | Boogie: rolling low piano | Overdrive: racing bass line |
| Ground and crystal | Chorale: horns harmonize the theme | Big Band: flugelhorns do | Anthem: voices do |
| Crystal and star | Carillon: falling bells | Rain: fast vibraphone drops | Aurora: running sparks |

- Only at a peak the player sets off. The other accompaniment steps back so that the new voice is heard.
- The room for four layers makes it a real choice: a bloom costs the third colour, a full band costs the bloom.

## The light and the shapes
They never come together. When the light is up, shapes still come in every other phrase, so there is a last chance to finish a pair.

## Gates
After a turn the player shaped, one gate offers the card that suits its layers best (ground likes a beat, crystal space, the star quick notes). It is drawn larger. The others stay the least heard, a way to something else.

## Pieces
Each finished turn is kept as the journey that led to it, at most twelve. Listening replays the score exactly. What the player added live (touched notes, sweeps, sways) is not part of it, and the first 400 phrases of a journey are the limit.

## Pillar check
- **Nothing sounds wrong:** a bloom is only chord tones and the melody.
- **Not a score:** the atlas counts what was found, never how well.

## Budget
One or two more tracks in one phrase. No new sprites, no shader changes.

## Proof and test
`tests/blooms.test.mjs`: every bloom is reachable and valid in every place, pulse and colour. `?peak=engine`, `choir` or `bells` starts just before one.

## Kill criterion
If the blooms cannot be told apart by ear, they become three (one per pair) and the bands only change who plays.
