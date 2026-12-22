# Review: collection and sharing
Card: [collection-and-sharing.md](../design-cards/collection-and-sharing.md)

## What changed
Pause (or "Your peaks" in the menu) shows the nine peaks as a grid. Every piece has **Share**: a link, or an audio file. A link opens the menu with "Someone sent you a piece" and **Listen**.

## Evidence (desktop)
- 368 tests pass; causality passes. The page was driven in Chromium at 393 x 851: clues, link, audio file, a friend's fresh browser, a damaged link, resuming while a file is made. WebGPU was not running there.
- The exported file decodes at full length, does not clip, and matches the engine's own samples (synthesized instruments).
- An independent code review found two serious faults (discoveries lost their order in links; listening could add discoveries) and several smaller ones; both serious ones are fixed and tested.

## Unverified
Android's share sheet and which apps take the file; export speed and memory on the Poco; the file with recorded instruments; how anything sounds or looks in the running game.

## Questions for the director
1. Does the grid make you want the next peak, or do the clues give too much away?
2. Does the friend's link play the piece you remember?
3. Does the audio file sound like the game?
