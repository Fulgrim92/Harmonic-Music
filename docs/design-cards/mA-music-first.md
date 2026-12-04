# Milestone A — Music-first proof
Milestone: A   Status: built; listening gate pending

## Player experience
With the screen off, the player hears a calm theme open up, and can tell within one phrase that pressing **Foundation**, **Texture** or **Ornament** changed the piece. Over a few minutes the music travels from one realm's key and character into the next without stopping, and the opening theme comes back changed.

## Musical effect
- **Three theme families**, each authored as five four-bar phrases (antecedent, consequent, contrasting B, reprise with cadence, connective) in scale degrees:
  - *Lumen* (Genesis): E♭ major, 76 BPM, glass piano, open sixths, plagal minor-iv ending.
  - *River* (Living Forest): D Dorian, 84 BPM. The §6.1 passage is its antecedent, continued back to D; harp ostinato.
  - *Vault* (Crystalline Cathedral): B minor, 96 BPM, arpeggiated grandeur, Picardy B major close.
- **Local director**: a seeded form grammar per movement (exposition → variations → development → reprise → connective → transition). It remembers which motif transformations it used and applies at most two per phrase: diminution, sequence, inversion, fragmentation, reharmonization, register shift or breath. Every melodic change is repaired so strong beats land on chord tones.
- **Arranger**: voice-led pad voicings, bass patterns (pedal → pulse → walk), harp arpeggios and a counter-line written into the lead's gaps, with seeded microtiming. It withdraws layers for breath.
- **Intents** commit at the next phrase boundary:
  - *Foundation* → rhythmic bass, more tension (changes the bass line and active roles).
  - *Texture* → pad plus reharmonization with color chords (changes the chord sequence).
  - *Ornament* → harp arpeggios plus melodic diminution (changes the lead contour).
- **Transitions** between families: a four-bar bridge through the chord sharing the most tones with both keys, then the dominant of the new key. The new family's motif is foreshadowed on harp before it arrives.

## World effect
None yet (Milestone B). Phrase plans carry tension, form role, chords and transition cues for the renderer to read later.

## Pillar check
Serves "every touch is a compositional act" and "nothing sounds wrong": every intent is musically admissible, and doing nothing yields varied development. Avoids "a layer-stacker" because the arranger caps prominent layers and periodically withdraws one.

## Budget
32 voices, damped-phasor modal piano (no `Math.sin` per sample), Karplus–Strong harp, phasor-additive pad, 3-partial bass, 8-line FDN reverb. Measured with the soak test.

## Proof and test
- `npm test`: theory, validator, families, director, arranger and engine tests.
- `npm run render`: listening previews per family, per intent path and for the random baseline.
- `npm run causality`: two paths from the same seed must differ in roles, chords or lead contour.
- `npm run soak`: 30 minutes with intents and transitions: queues bounded, diversity reported.
- Director listening gate: WORKFLOW.md rubric 5.1.

## Kill criterion
If listening rates melody memorability or coherence at 2 or lower against the random baseline, revise the theme families before building any visuals.
