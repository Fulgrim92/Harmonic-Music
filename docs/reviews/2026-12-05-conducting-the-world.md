# Review packet — Conducting the world (first playable visuals), 2026-12-05

Card: [conducting-the-world.md](../design-cards/conducting-the-world.md). The director asked for "gameplay fluidly changing on the fly, not with buttons, through interactive game elements", then "how to proceed with actual visuals". This is step 1 of the visual plan.

## What changed

- **Player-facing controls:** the three choice buttons and the Travel button are gone (`?buttons=1` keeps them for development). After the start tap, a hint explains the controls once.
- **Steering:** dragging anywhere steers a point of light (the conductor). A mouse steers by hovering.
- **Choices are beings:** two bars before each phrase boundary, three of them rise from the horizon, sometimes with a gate:
  - Foundation, a low heavy orb;
  - Texture, a crystal at mid height;
  - Ornament, a high star.

  Lanes are shuffled, so shape and height are the cue. Each being previews its sound on every bar line, louder as it nears: timpani, harp, celesta, or glockenspiel for the gate. Steering into a being selects it, steering to another replaces the choice, and the selection locks 0.5 s before the boundary.
- **Melody motes:** the lead line streams in as lights whose height follows its pitch. Touching one plays a harmony tone on that exact note.
- **Live dynamics:** reaching higher and holding make the orchestra louder and brighter in real time (the engine's player-dynamics control).
- **Look:** the sky and sprite colours follow the realm and are tinted by the music's emotion; the horizon glow follows note onsets.
- **Files:** `src/game/world.js` (pure, deterministic simulation with no allocation per frame), `src/gpu/renderer.js` (sky plus one instanced sprite draw), and integration in `src/main.js`.

## Results

| Check | Result |
|---|---|
| Unit tests | 144 pass, 8 of them world tests, driven by the real director and scheduler: groups rise and preview once per bar; an idle player chooses nothing; steering chooses, replaces and commits; touched motes schedule harmony on their notes ahead of the audio clock; height and hold raise dynamics; sprites are finite and bounded; the world is deterministic |
| Browser (desktop Chromium, phone-sized viewport) | Scene renders: violet Cathedral sky, three beings approaching, motes, conductor; no console errors. Holding the centre lane at crystal height set the pending choice to Texture, which committed at the next phrase. Recorded orchestra playing with 39 voices, 0 late |
| Bundle | `index.html` 239,299 bytes raw. Within 5% of the 250 KiB target, which is for minified size; no minifier exists yet |

## Unverified

- **Frame timing.** The browser pane was hidden, so the browser throttled drawing (15 fps readings are meaningless here). Nothing is measured on the phone.
- **How it looks and feels:** your visual and playtest gates (rubrics 5.2 and 5.3).
- **Touch on a real phone,** including `setPointerCapture` and vibration.

## For the director

1. Run `npm run serve`, then open http://localhost:5173 on the PC (the mouse steers) or on the phone via `adb reverse` (README).
2. Playtest rubric 5.3: within a minute, do you understand that steering into a shape changes the music? Can you tell the three shapes apart?
3. Next visual steps: real places per realm (terrain, trees, crystal architecture, fog, light), visual events for the film techniques, phone performance, and a minifier for the bundle.
