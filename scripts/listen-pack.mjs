// Renders the Milestone A listening pack into out/listen/ for the director's
// review (WORKFLOW.md rubric 5.1): each family left alone, each intent from the
// same starting point, a five-minute journey, and the random baseline.
// Usage: npm run listen [-- --seed 1]
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { runOffline, toDbfs } from './lib/offline.mjs'
import { STYLES } from './lib/styles.mjs'
import { gatePlayer, forkTimes, swayPlayer, sweepPlayer, restPlayer } from './lib/player.mjs'
import { analyzePhrases } from './lib/analyze.mjs'
import { encodeWav } from './lib/wav.mjs'
import { ROOT } from './lib/build-html.mjs'
import { exportSmf } from '../src/music/midi.js'

const { values } = parseArgs({ options: { seed: { type: 'string', default: '1' } } })
const seed = Number(values.seed)

const cards = (name) => { const { pulse, band, dialect } = STYLES.find((s) => s.name === name); return { pulse, band, dialect } }
const PACK = [
  { name: '01-lumen-no-input', family: 'lumen', seconds: 100, autoTravel: false, what: 'Genesis theme family, no input: exposition then first variations' },
  { name: '02-river-no-input', family: 'river', seconds: 100, autoTravel: false, what: 'Forest theme family (continues the design doc passage), no input' },
  { name: '03-vault-no-input', family: 'vault', seconds: 100, autoTravel: false, what: 'Cathedral theme family, no input' },
  { name: '04-river-foundation', family: 'river', seconds: 60, autoTravel: false, actions: [{ at: 4, intent: 'foundation' }], what: 'Same start as 02, Foundation pressed at 0:04 (bass-driven harmonic motion, fuller bass)' },
  { name: '05-river-texture', family: 'river', seconds: 60, autoTravel: false, actions: [{ at: 4, intent: 'texture' }], what: 'Same start, Texture at 0:04 (reharmonization with colour chords, richer pad)' },
  { name: '06-river-ornament', family: 'river', seconds: 60, autoTravel: false, actions: [{ at: 4, intent: 'ornament' }], what: 'Same start, Ornament at 0:04 (melodic diminution, harp arpeggios)' },
  {
    name: '07-journey-5min', family: 'lumen', seconds: 300, autoTravel: false,
    actions: [{ at: 25, intent: 'ornament' }, { at: 60, travel: 'river' }, { at: 110, intent: 'texture' }, { at: 150, intent: 'foundation' }, { at: 185, travel: 'vault' }, { at: 230, intent: 'texture' }],
    what: 'Five-minute slice (design doc §10): Genesis → Forest → Cathedral with six player choices; the Genesis motif can return in development',
  },
  { name: '09-river-synthesized', family: 'river', seconds: 100, autoTravel: false, samples: 'off', what: 'A/B: exactly the score of 02, played by the synthesized orchestra instead of the recordings' },
  { name: '10-vault-brass-band', family: 'vault', seconds: 100, autoTravel: false, ensemble: 'brass', what: 'The Cathedral theme played by a brass band: flugelhorn and cornets, tenor horns, euphoniums, trombones, tubas, timpani' },
  { name: '11-journey-brass-band', family: 'lumen', seconds: 300, autoTravel: false, ensemble: 'brass', actions: [{ at: 25, intent: 'ornament' }, { at: 60, travel: 'river' }, { at: 110, intent: 'texture' }, { at: 150, intent: 'foundation' }, { at: 185, travel: 'vault' }, { at: 230, intent: 'texture' }], what: 'The five-minute journey of 07, same choices, played by the brass band' },
  { name: '12-cathedral-story', family: 'vault', seconds: 150, autoTravel: false, actions: [{ at: 50, intent: 'foundation' }], what: 'Film-music arc in the Cathedral: tension over a dominant pedal, melancholy with a solo, a riser into a triumphant hit (the theme in B major), then an amen back to calm' },
  { name: '13-pulse-straight', family: 'lumen', seconds: 75, autoTravel: false, actions: [{ at: 20, intent: 'ornament' }], what: 'Pulse reference: the Genesis theme as the game plays it today (Ornament at 0:20). Files 14 to 17 are this same score in another pulse' },
  { name: '14-pulse-drift', family: 'lumen', seconds: 75, autoTravel: false, pulse: 'drift', actions: [{ at: 20, intent: 'ornament' }], what: 'Drift: no beat, the melody held from note to note, bass only on chord changes, no arpeggio' },
  { name: '15-pulse-swing', family: 'lumen', seconds: 75, autoTravel: false, pulse: 'swing', actions: [{ at: 20, intent: 'ornament' }], what: 'Swing: off-beats late (2:1), walking pizzicato bass, ride and hi-hat, feathered kick' },
  { name: '16-pulse-four', family: 'lumen', seconds: 75, autoTravel: false, pulse: 'four', actions: [{ at: 20, intent: 'ornament' }], what: 'Four on the floor: kick on every beat, open hats and bass on the off-beats, snare on 2 and 4 as tension rises' },
  { name: '17-pulse-half', family: 'lumen', seconds: 75, autoTravel: false, pulse: 'half', actions: [{ at: 20, intent: 'ornament' }], what: 'Half-time: kick on 1, snare on 3, lazy hats, sparse bass' },
  { name: '18-pulse-river-swing', family: 'river', seconds: 75, autoTravel: false, pulse: 'swing', what: 'The Forest theme in swing (84 BPM)' },
  { name: '19-pulse-vault-four', family: 'vault', seconds: 75, autoTravel: false, pulse: 'four', what: 'The Cathedral theme in four on the floor (96 BPM)' },
  { name: '20-pulse-changes', family: 'river', seconds: 110, autoTravel: false, actions: [{ at: 20, pulse: 'half' }, { at: 45, pulse: 'four' }, { at: 70, pulse: 'swing' }, { at: 95, pulse: 'drift' }], what: 'One passage changing pulse at phrase boundaries: straight, half-time, four on the floor, swing, drift (no transition bars yet; those come with gates)' },
  { name: '21-style-symphonic', family: 'lumen', seconds: 75, autoTravel: false, style: 'symphonic', actions: [{ at: 20, intent: 'ornament' }], what: 'The five named styles: the same Lumen score each time. Symphonic is the game as it was (the same as 13)' },
  { name: '22-style-ambient', family: 'lumen', seconds: 75, autoTravel: false, style: 'ambient', actions: [{ at: 20, intent: 'ornament' }], what: 'Ambient: Drift, Machine, Modal' },
  { name: '23-style-jazz', family: 'lumen', seconds: 75, autoTravel: false, style: 'jazz', actions: [{ at: 20, intent: 'ornament' }], what: 'Jazz: Swing, Combo (vibraphone, electric piano, upright bass), Extended' },
  { name: '24-style-house', family: 'lumen', seconds: 75, autoTravel: false, style: 'house', actions: [{ at: 20, intent: 'ornament' }], what: 'House: Four on the floor, Machine, Modal; the pad dips on every kick' },
  { name: '25-style-lofi', family: 'lumen', seconds: 75, autoTravel: false, style: 'lofi', actions: [{ at: 20, intent: 'ornament' }], what: 'Lo-fi: Half-time, Combo, Extended' },
  { name: '26-fusion-orchestra-swing', family: 'river', seconds: 75, autoTravel: false, pulse: 'swing', dialect: 'extended', what: 'Fusion: the orchestra swinging with extended harmony' },
  { name: '27-fusion-cathedral-machine', family: 'vault', seconds: 75, autoTravel: false, pulse: 'four', dialect: 'romantic', band: 'machine', what: 'Fusion: the Cathedral theme, synthesizers and four on the floor, with the original harmony' },
  { name: '28-fusion-combo-drift', family: 'river', seconds: 75, autoTravel: false, pulse: 'drift', band: 'combo', dialect: 'modal', what: 'Fusion: the combo without a beat, modal harmony' },
  { name: '29-one-card-at-a-time', family: 'lumen', seconds: 130, autoTravel: false, actions: [{ at: 18, pulse: 'swing' }, { at: 44, band: 'combo' }, { at: 70, dialect: 'extended' }, { at: 96, band: 'orchestra' }], what: 'One card changes at a time, as gates will do it: the orchestra starts to swing, the combo takes over, the harmony extends, the orchestra returns' },
  { name: '30-gate-pulse', family: 'lumen', seconds: 180, autoTravel: false, gate: 'pulse', fork: 0, what: 'The end of a turn: the rest, two gates sounding from left and right, then through the Pulse gate. Starts 20 seconds before the fork' },
  { name: '31-gate-band', family: 'lumen', seconds: 180, autoTravel: false, gate: 'band', fork: 0, what: 'The same fork, through the Band gate instead' },
  { name: '32-gate-colour', family: 'lumen', seconds: 420, autoTravel: false, gate: 'dialect', fork: 1, what: 'A later fork with three gates, through the Colour gate' },
  { name: '33-gate-none', family: 'lumen', seconds: 180, autoTravel: false, gate: 'none', fork: 0, what: 'The first fork again, passing between the gates: the music stays as it is' },
  { name: '34-sway-house', family: 'lumen', seconds: 60, autoTravel: false, style: 'house', player: swayPlayer(12, 40), what: 'Sway: weaving from 0:12 to 0:40 over House. Hats, ghost notes and fills join one per bar and leave again' },
  { name: '35-sway-jazz', family: 'lumen', seconds: 60, autoTravel: false, style: 'jazz', player: swayPlayer(12, 40), what: 'The same over Jazz' },
  { name: '36-sweeps', family: 'lumen', seconds: 100, autoTravel: false, player: sweepPlayer(), actions: [{ at: 45, band: 'combo' }, { at: 70, band: 'machine' }], what: 'Sweep: full strings of eight; harp, then vibraphone, then synthesizer' },
  { name: '37-stillness', family: 'lumen', seconds: 60, autoTravel: false, style: 'house', player: restPlayer(18, 38), what: 'Stillness over House: rest from 0:18, the rhythm section drops out on a bar line, and returns with a pickup after moving at 0:38' },
  { name: '38-dim-being', family: 'river', seconds: 100, autoTravel: false, actions: [{ at: 4, intent: 'ornament' }, { at: 20, intent: 'ornament' }, { at: 45, intent: 'release' }], what: 'The dim being: Ornament twice, then the layer is taken away again from 0:45 (next phrase) for four phrases' },
  { name: '08-baseline-random', family: 'river', seconds: 60, baseline: true, what: 'Scale-constrained random baseline through the same instruments, for comparison (rubric 5.1 item 7)' },
]

const dir = resolve(ROOT, 'out', 'listen')
mkdirSync(dir, { recursive: true })
const lines = ['# Milestone A listening pack', '', `Seed ${seed}. Rendered offline by the same engine the browser runs; 48 kHz, 16-bit stereo.`, 'Listen with the screen off, on phone speakers and on headphones, and score with WORKFLOW.md rubric 5.1.', '', 'Each .wav has a matching .mid with the identical score (General MIDI programs, dynamics on CC1 and CC11, tempo map with ritardandi). Load it into a DAW with an orchestral library to hear the same composition with sampled instruments.', '']
for (const p of PACK) {
  const r = runOffline({ steer: p.gate ? gatePlayer(p.gate, p.fork) : p.player || null, plays: !!p.player, seed, seconds: p.seconds, collect: true, family: p.family, baseline: !!p.baseline, autoTravel: p.autoTravel !== false, samples: p.samples || 'auto', ensemble: p.ensemble || 'orchestra', pulse: p.pulse || 'straight', band: p.band || 'orchestra', dialect: p.dialect || 'romantic', ...(p.style ? cards(p.style) : {}), actions: (p.actions || []).slice().sort((a, b) => a.at - b.at) })
  if (p.gate) {
    // Only the passage around the fork.
    const at = forkTimes(r.phrases, p.fork)
    const [a, b] = [Math.max(0, at.from - 20), at.to + 40].map((x) => Math.round(x * r.sampleRate))
    r.left = r.left.slice(a, b)
    r.right = r.right.slice(a, b)
    r.frames = r.left.length
  }
  writeFileSync(resolve(dir, `${p.name}.wav`), encodeWav(r.left, r.right, r.sampleRate))
  writeFileSync(resolve(dir, `${p.name}.mid`), exportSmf(r.phrases.map((c) => c.plan), { title: `QUALIA ${p.name}` }))
  writeFileSync(resolve(dir, `${p.name}.json`), JSON.stringify({ seed, ...p, phrases: r.phrases.map((c) => ({ info: c.info, plan: c.plan })) }, null, 1))
  const a = analyzePhrases(r.phrases)
  let sumSq = 0
  for (let i = 0; i < r.frames; i++) sumSq += (r.left[i] * r.left[i] + r.right[i] * r.right[i]) / 2
  const timeline = r.phrases.map((c) => `${c.info.family}:${c.info.slot}${c.info.intent ? '[' + c.info.intent + ']' : ''}${c.info.pulse && c.info.pulse !== 'straight' ? '{' + c.info.pulse + '}' : ''}`).join(' → ')
  lines.push(`## ${p.name}.wav`, '', p.what, '', `- Orchestra: ${r.sampled ? `recorded (VSCO 2 CE, ${r.sampled} instruments; choir, celesta and pads synthesized)` : 'synthesized'}`, `- Peak ${toDbfs(r.samplePeak).toFixed(1)} dBFS, RMS ${toDbfs(Math.sqrt(sumSq / r.frames)).toFixed(1)} dBFS, voices max ${r.stats.maxActive}, late ${r.stats.late}`, `- Motif recurrence ${a.motifRecurrencePct}%, strong-beat consonance ${a.strongBeatConsonancePct}%, distinct phrases ${a.distinctPhrasePct}%`, `- Phrases: ${timeline}`, '')
  console.log(`out/listen/${p.name}.wav  peak ${toDbfs(r.samplePeak).toFixed(1)} dBFS, motif ${a.motifRecurrencePct}%, consonance ${a.strongBeatConsonancePct}%, ${r.phrases.length} phrases`)
}
writeFileSync(resolve(dir, 'README.md'), lines.join('\n'))
console.log('out/listen/README.md written. Listening review: pending (the agent cannot hear audio).')
