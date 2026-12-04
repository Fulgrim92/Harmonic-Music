# Review packet — Film-music emotion system, 2026-12-05

Card: [film-emotion.md](../design-cards/film-emotion.md). The director asked: "think of movie music to inspire us in a coherent and fluent way to change emotional switches".

## What changed

- **`src/music/emotion.js`** (new):
  - **Six emotions** (serene, melancholy, mystery, wonder, tension, triumph), each with a mode relative to the home key, a tempo nudge, a tension offset, an energy level, and optionally a register shift and a brass colour.
  - **Two story arcs per realm:** a first chapter, and a calmer one for later cycles. Player intents bend them:
    - Foundation pushes toward tension, or triumph at reprises.
    - Texture moves serene to wonder and tension to melancholy.
    - Ornament moves serene and mystery to wonder.
  - **Leitmotif transformation:** a theme changes mode while keeping its scale degrees and rhythm. The Cathedral's minor theme returns in B major in triumph.
  - **Six transition techniques:**
    - riser (rising tension, timpani roll, cymbal swell);
    - hit (crash, bass drum and timpani on the downbeat);
    - drop (subito to the melody over a soft bed);
    - lift (chromatic-mediant phrase a major third away, then home);
    - pedal (dominant held in the bass);
    - amen (plagal IV/iv–I close).
- **Director:**
  - plans each phrase's emotion one phrase ahead, so a riser can come before an arrival;
  - bridges any jump of more than half the energy range with a technique;
  - keeps triumph at least eight phrases apart and the lift at least six;
  - never lifts a theme's first statement;
  - lets emotions call for brass colours (a melancholy solo, triumphant low brass) within the colour spacing rules.
- **Orchestrator:** riser and hit percussion, drop thinning, a solo that fits by octave, doublings kept inside the lead range.
- **Validator:** `meta.emotion` and `meta.technique` allowed.
- **Listening pack:** `12-cathedral-story`.

## Results (measured on the desktop)

| Check | Result |
|---|---|
| Unit tests | 136 pass: 10 emotion tests (mode change keeps degrees and rhythm, the technique table, every large jump bridged, at least 5 emotions and 5 techniques per long run, and one defining-property test per technique) plus the earlier suites |
| Choice causality | 24 of 24 |
| Soak, 30 min | 0 late, dropped or fallbacks; peak −1.4 dBFS; 89% distinct phrases, 563 distinct 4-chord sequences (previously 509); planning 0.9 ms average |
| Story render (Cathedral) | tension, tension, melancholy and riser, triumph and hit, mystery and drop, melancholy, tension and pedal, wonder and lift, serene, serene, mystery, melancholy, tension and pedal, wonder and lift, serene |
| Strong-beat consonance | 90% (previously 94%); the mode changes and amen closes shift some melody notes onto new harmony, and the validator still passes every phrase |

## Unverified

- **Whether the switches feel fluent rather than abrupt or melodramatic.** This is the card's kill criterion.
- **Chord spelling:** in lifted keys some symbols mix sharps and flats (cosmetic; the notes are correct).

## For the director

1. Listen to `12-cathedral-story` and `07-journey-5min` (the arc is listed in `out/listen/README.md`). Check that the riser lands on the hit, that the drop feels like a cut to intimacy, and that the lift feels like wonder.
2. Taste: is one triumph per realm visit right? Should later chapters be calmer, as now, or build again?
