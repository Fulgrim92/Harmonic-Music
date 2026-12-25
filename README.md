# QUALIA

A mobile-first game in which you compose a world: every choice is a musical decision, and the music decides what world you travel through. Native WebGPU, AudioWorklet synthesis, everything procedural, shipped as one self-contained `index.html`.

- Design: [QUALIA_design.md](QUALIA_design.md)
- Process: [WORKFLOW.md](WORKFLOW.md)
- Progress and decisions: [DECISIONS.md](DECISIONS.md)

Status: **Milestone C (playable loop)** under review; the listening, visual and playtest gates of milestones A to C are pending with the director. Next phone session: [docs/playtest/2026-12-05-poco-checklist.md](docs/playtest/2026-12-05-poco-checklist.md).

## Requirements

Node.js 22 or later. No `npm install`: there are no dependencies.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit tests (theory, validator, director, engine, bundler) |
| `npm run build` | Writes the minified `dist/index.html` and prints exact unminified, minified, gzip and Brotli sizes (`QUALIA_MINIFY=0` keeps it readable, also for `serve`) |
| `npm run serve` | Dev server at http://localhost:5173, rebuilds on every reload |
| `npm run listen` | Renders the listening pack to `out/listen/`: eight WAVs, a matching `.mid` score for each, and a README |
| `npm run showcase` | One render per composer technique (Pärt, Bach, Debussy, Chopin, Mozart, Glass/Reich, Purcell, Beethoven) in `out/showcase/`, with MIDI |
| `npm run render -- --family river --seconds 60 --actions texture@10,travel@40` | Renders any scenario offline; also `--baseline`, `--solo lead`, `--seed N` |
| `npm run causality` | Checks that each player intent changes the score structurally |
| `npm run soak -- --minutes 30` | Simulates a long session with a virtual player (`--idle` for no input) |
| `npm run smith` | Measures the smithed sounds (strikes and gathers) against the Sound Smith's rules; WAVs and pictures in `out/smith/` |
| `npm run check` | Tests, build, causality and a 5-minute soak in one go |

`dist/` and `out/` are generated and not committed.

## How the music tells a story

Each phrase carries an emotion (serene, wonder, mystery, tension, triumph, melancholy) from its realm's story arc, bent by the player's choices. Changes between emotions use film-scoring techniques:
- a riser into a big arrival (hit);
- a sudden drop to a single instrument;
- a key lift for wonder;
- a held pedal for suspense;
- a plagal "amen" for peace.

Themes return transformed: minor and slower in melancholy, major and broader in triumph. Composer techniques (Bach, Pärt, Debussy, Chopin, Mozart, Glass and Reich, Purcell, Beethoven) shape the accompaniment and voice-leading. See `npm run showcase` and `out/listen/12-cathedral-story.wav`.

## Recorded orchestra (VSCO 2 CE)

The game plays real instrument recordings from [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/) by Versilian Studios (CC0, public domain). They cover strings, woodwinds, brass, harp, timpani, glockenspiel, piano and percussion. The choir, celesta and pads stay synthesized.

The orchestra takes on brass-band colour at structural moments: band chorales at reprises, flugelhorn solos, low brass in climaxes, and fanfares at realm crossings. For auditioning, the whole piece can also be played by the brass band alone (`?ensemble=brass`, the Audition panel, or `npm run render -- --ensemble brass`).

The recordings are not in git. Build the pack once:

1. `git clone --depth 1 https://github.com/sgossner/VSCO-2-CE.git .samples/VSCO-2-CE` (about 2.3 GB; git-ignored)
2. `npm run samples` (needs ffmpeg) writes `dist/samples/`: one Opus file per instrument plus `manifest.json` and `ATTRIBUTION.txt`.

`npm run serve` serves the pack next to the page. The game starts instantly with the synthesized orchestra and switches each instrument to its recordings as soon as it arrives. Use the **Recorded instruments** switch in the Audition panel, `?samples=0` in the URL, or `--synth` on `npm run render` to compare the two.

## Hearing it with a sampled orchestra (MIDI)

Every render writes a `.mid` file next to its `.wav`: the identical score, with a General MIDI program per instrument, dynamics on CC1 and CC11, and a tempo map with ritardandi. Drag it into a DAW with any orchestral library.

In the browser, the Audition panel has **Download score (.mid)** and **Live MIDI out**. Live output needs Web MIDI (desktop Chrome or Edge) and a MIDI port; on Windows a virtual port such as loopMIDI routes it into a DAW. Untick **Built-in orchestra** to hear only the external instruments, or tick **Economy sound** on slower phones.

## Playing it

Tap to begin, then drag anywhere to steer the point of light (on desktop, move the mouse).
- Before each phrase change, three shapes rise from the horizon. Each plays a preview of what it brings: a low orb (Foundation), a crystal (Texture) and a star (Ornament), with a ring gate now and then for travelling to the next realm.
- Steer into a shape to choose it; steer elsewhere to change your mind before it reaches you.
- The melody streams toward you as small lights; touch them to add harmony.
- Reaching higher, or holding your finger down, makes the orchestra louder and brighter.

The old buttons are available for development with `?buttons=1` (keys 1, 2, 3, T and Space also work).

URL options:
- `?audition=1` opens the audition panel and hides the scene.
- `&family=lumen|river|vault|knot|abyss|weave|home` picks the starting realm (Genesis, Living Forest, Crystalline Cathedral, Impossible Garden, Singularity, Infinite Mind, Transcendence). Realms already reached can also be picked on the start screen.
- `&seed=N` sets the seed.
- `&baseline=1` plays the random baseline for comparison.
- `&diag=1` opens diagnostics.
- `&grow=1` shows each realm fully grown (review aid; `&grow=0` shows it bare).
- `&scenery=0` turns the realm scenery off (for A/B frame timing on the phone).
- `&cue=riser|hit|drop|lift|pedal|amen` shows that film technique's visuals on every phrase (review aid; the music is unchanged).
- `&tutorial=1` replays the wordless first turn (docs/design-cards/first-two-minutes.md) and the two conducting lessons (cueing a section, answering in the quiet bar); each runs once, then is remembered. `&tutorial=0` skips them.
- `&awake=0..1` pins how awake the world is (0.12 is the misty start, 1 fully radiant); `&rush=0..1` pins the journey rush (review aids).
- `&abstract=0..1` pins how abstract the picture is (the colours always follow the sounding chord; normally abstraction follows the awakening).
- `&gfx=0|1|2` pins the graphics level (low, medium, high). Without it the game starts high, steps down a rung at a time if frames are slow, and steps back up once they recover; diagnostics show the rung and why.
- `&off=field,place,scenery,stars,beings,grade` turns features off (any combination), to see what each costs.
- `&atlas=0` starts with an empty atlas of discovery recipes and saves nothing; `&recipe=counterpoint|mirror|opening` forces that recipe on every phrase that can take one (review aids). The atlas shows on the pause screen.
- `&off=style` draws every style in the plain look; `&calm=1` calms the movement of the styles (as the system's reduced motion setting does).
- `&bench=1` runs an 80 s feature benchmark and prints a table in the diagnostics (frame p50/p95 and, where the browser offers GPU timestamps, GPU ms per pass).

## Testing on the phone (Poco X3 NFC)

WebGPU and AudioWorklet only work in a secure context. A phone opening `http://<your-pc-ip>:5173` is **not** a secure context, so use USB port forwarding, which makes the phone see the server as `localhost`:

1. On the phone: enable Developer options and USB debugging, connect it by USB and accept the prompt.
2. On the PC, with the dev server running (`npm run serve`), run:
   ```
   adb reverse tcp:5173 tcp:5173
   ```
   (`adb` comes with Android SDK Platform Tools.) Alternatively, open `chrome://inspect/#devices` in desktop Chrome and add `5173 → localhost:5173` under Port forwarding.
3. On the phone, open Chrome at `http://localhost:5173`.
4. The diagnostics panel shows **DEVICE CHECK: OK** or what is missing. Tap **Tap to begin**, let it play for a minute, then use **Copy report** (it includes frame ms p50/p95 and the graphics level the game settled on; for a clean comparison, repeat with `&gfx=2`, `&gfx=1`, `&gfx=0` and `&scenery=0`) and paste the report into `DECISIONS.md` or a chat. For a cost per feature, open `/?bench=1&gfx=2&awake=1&abstract=1`, tap to begin, wait 45 s without touching, then copy the report.

If it says WebGPU is missing, check Settings → About phone → Android version (Chrome needs Android 12 or later for WebGPU) and that Chrome is up to date.
