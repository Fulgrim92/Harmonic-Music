# Discovery recipes, the atlas and a saved journey
Milestone: C (gate C2 and C6 failed; director: "Yes, start", on building the pause/resume fix, then discovery recipes with saved progress)   Status: built; listening, visual and playtest gates pending. Review: [2026-12-05-discovery-recipes.md](../reviews/2026-12-05-discovery-recipes.md)

## Player experience
Three discoveries, each a **combination of things you already do**. None is random: doing the combination always works, and the first time it happens it is *discovered*: one line names it, and it goes into your atlas for good.

| Recipe (design §9 row) | You do | You hear | You see |
|---|---|---|---|
| **Counterpoint** (Pad + counterpoint) | Have both the crystal (texture) and the star (ornament) in the music, by choosing the second while the first still sounds | The next phrase grows a true second melody: the counter-line imitates the lead in canon, voice-led against it | Two strands of light weave around each other down the tunnel, crossing as the voices cross |
| **Mirror** (Motif + inversion) | Answer in the quiet bar (3+ notes) while the star (ornament) sounds | The next phrase states the melody upside down (inverted contour, harmony repaired), and the violins echo your answer upside down too | The melody lights come from the mirrored side, and the echo mirrors your shape |
| **Opening** (Suspension + resolution) | Have the low orb (foundation) in the music and hold the swell (reach high or hold your finger) as a reprise begins | The reprise is written with prepared suspensions that resolve into each next chord | Over the reprise's last bar the kaleidoscope tunnel opens, and the place behind it shows through like a vista, then closes again |

- **Discovery:** the first time, the hint line says, for example, "Discovered: Counterpoint. Strings and star became two voices." The world's effect plays as always.
- **The atlas, on the pause screen:** pausing shows a short list. Discovered recipes show their name and what you did. Undiscovered ones show only a clue (for example "Two voices are waiting to be woven: strings and a star."). No menu, no buttons, no numbers.
- **Repertoire (reuse in later journeys):** a discovered recipe stays in the composer's repertoire. In development phrases the composer may use it on its own now and then (about one development phrase in three), so what you taught it comes back. You can always make it happen again yourself.
- **Saved across sessions:** discovered recipes persist in `localStorage` (`qualia.atlas`, versioned). `?atlas=0` starts with an empty atlas without touching the saved one (review aid).

## Musical effect
All three are made from existing, validated tools; nothing new in the DSP core.
- **Counterpoint:** the `canon` idiom (Bach) is forced on that phrase (any other counter-category idiom is dropped). The arranger's counter line is already on while texture and ornament both sound.
- **Mirror:** the `inversion` transform is forced on the phrase's skeleton (then `repairLead`, as for every transform). The world's echo of the answer is mirrored in height.
- **Opening:** the `suspension` idiom is forced on the reprise.
- At most one recipe per phrase, never in transition or connective phrases. Priority: the one the player just completed, else repertoire.
- Repertoire draws come from a separate seeded stream, so a player with an empty atlas hears exactly what they heard before this increment.

## Save and replay (C2)
The director now records, per phrase, every input that the plan depends on: the pending intent, the travel request, the mood, the answer flag and the swell flag, plus the atlas at the start of the journey. `saveJourney(d)` returns a versioned JSON-safe object (seed, family, options, atlas at start, inputs per phrase); `replayJourney(saved, phrases)` rebuilds a director and replays the inputs. The replayed compiled events must be identical. The last journey is kept in `localStorage` (`qualia.journey`, capped at 400 phrases). Replay, remix and JSON export or import UI are not part of this increment.

## Pillar check
- **The score is the source:** each world effect reads the committed phrase's `info.recipe`.
- **Coherent combinations, not random rewards** (design §9): every trigger is a deliberate combination; the repertoire use is the only chance element, and it only plays what you discovered.
- **Restraint:** three recipes, one per phrase at most, and the same recipe never within 3 phrases of its last use (added after measuring: a player alternating crystal and star got counterpoint in 36% of phrases; now 20%, once per completed pair); the opening lasts one bar.
- **Fluid, not buttons:** discovering is playing; the atlas is a list on the pause screen, not a menu.

## Budget
- Director: a few scalars and one log entry per phrase (already kept).
- World: two flags; the braid is 24 trail sprites while a counterpoint phrase sounds.
- Main: one multiply on the abstraction uniform; the atlas list is built only when pausing.

## Proof and test
- `tests/recipes.test.mjs` (music proof, offline):
  - each recipe triggers from its combination and not without it; the counterpoint phrase carries the canon idiom, the mirror phrase the inversion transform, the opening reprise the suspension idiom; all plans pass validation;
  - each recipe's phrase differs structurally from the same seed without the combination;
  - with an empty atlas, output is bit-identical to a director that has never heard of recipes (no inputs set);
  - a discovered recipe returns by itself in development phrases, and never when the atlas is empty;
  - the atlas round-trips through JSON and rejects malformed or oversized input.
- `tests/journey.test.mjs`: a journey with intents, travel, mood swings, answers and swells is saved, serialised to JSON, reloaded and replayed; the compiled events and their order are identical.
- World: the mirror flips the melody lights and the echo; the braid appears only in a counterpoint phrase.
- Browser: no console errors; a forced recipe (`?recipe=counterpoint|mirror|opening`, review aid) shows its effect in a screenshot.

## Kill criterion
- If the canon makes the texture muddy, keep the counter-line but drop the forced canon.
- If the mirror sounds wrong more often than surprising, keep only the mirrored echo.
- If the opening breaks immersion, shorten it to a half bar before cutting it.
