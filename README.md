# QUALIA

A mobile-first game in which you compose a world: every choice is a musical decision, and the music decides what world you travel through. Native WebGPU, AudioWorklet synthesis, everything procedural, shipped as one self-contained `index.html`.

- Design: [QUALIA_design.md](QUALIA_design.md)
- Process: [WORKFLOW.md](WORKFLOW.md)
- Progress and decisions: [DECISIONS.md](DECISIONS.md)

Status: **Milestone 0 (harness)** built. Sound and scene are placeholders.

## Requirements

Node.js 22 or later. No `npm install`: there are no dependencies.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit tests (music core, DSP engine, bundler) |
| `npm run build` | Writes `dist/index.html` and prints exact raw, gzip and Brotli sizes |
| `npm run serve` | Dev server at http://localhost:5173, rebuilds on every reload |
| `npm run render -- --seed 1 --seconds 46` | Renders the music offline to `out/render-seed1.wav` and prints peak, RMS and voice stats |
| `npm run soak -- --minutes 30` | Simulates a long session and checks queues, timing and diversity |
| `npm run check` | Tests, build and a 5-minute soak in one go |

`dist/` and `out/` are generated and not committed.

## Testing on the phone (Poco X3 NFC)

WebGPU and AudioWorklet only work in a secure context. A phone opening `http://<your-pc-ip>:5173` is **not** a secure context, so use USB port forwarding, which makes the phone see the server as `localhost`:

1. On the phone: enable Developer options and USB debugging, connect it by USB and accept the prompt.
2. On the PC, with the dev server running (`npm run serve`), run:
   ```
   adb reverse tcp:5173 tcp:5173
   ```
   (`adb` comes with Android SDK Platform Tools.) Alternatively, open `chrome://inspect/#devices` in desktop Chrome and add `5173 → localhost:5173` under Port forwarding.
3. On the phone, open Chrome at `http://localhost:5173`.
4. The diagnostics panel shows **DEVICE CHECK: OK** or what is missing. Tap **Tap to begin**, let it play for a minute, then use **Copy report** and paste the report into `DECISIONS.md` or a chat.

If it says WebGPU is missing, check Settings → About phone → Android version (Chrome needs Android 12 or later for WebGPU) and that Chrome is up to date.
