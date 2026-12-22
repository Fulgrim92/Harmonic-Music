// What a turning point sounds like in each band (docs/design-cards/sound-smith.md).
// Recipes in the format of the Sound Smith, the director's effects tool from
// Equilibrium Eternal (scripts/sfx/smith.py there), with only its synthesized
// layers: a layer has one job, a kind, a start `at` (s), a level `db`, and
// rises over `attack`, stays for `hold` and falls by 60 dB in `decay` seconds.
// A pair or list in lo/hi sweeps that edge over the sound.
//
// strike: lands on the downbeat. gather: air drawn in before it, silent again
// SMITH_GATHER seconds after it starts. Written in D (SMITH_ROOT); the score
// (src/music/strikes.js) transposes them to the chord's root,
// so every tuned layer is a root, an octave or a natural overtone of it.
// take: which of the noise's random takes to keep, chosen by `npm run smith`.
export const SMITH_RECIPES = {
  // Orchestra: light that lands like a mallet (the tool's "holy").
  strike_light: { take: 5, glue: 2.6, length: 1.2, layers: [
    { role: 'snap', kind: 'noise', db: 3, lo: 1600, hi: 9000, attack: 0.0004, decay: 0.014 },
    { role: 'knock', kind: 'sine', at: 0.001, db: -1, hz: 420, to: 146.8, slide: 0.014, attack: 0.0006, decay: 0.13, drive: 0.3 },
    { role: 'sub', kind: 'sine', at: 0.003, db: -7, hz: 110, to: 73.4, slide: 0.04, attack: 0.003, hold: 0.02, decay: 0.34 },
    { role: 'root', kind: 'modal', at: 0.001, db: -8, hz: 293.7, ratios: [1, 2, 3, 4.01], decay: 1.15, soft: 0.65, damp: 0.5 },
    { role: 'octave', kind: 'modal', at: 0.002, db: -7, hz: 587.3, ratios: [1, 2, 3, 4.02], decay: 1.1, soft: 0.65, damp: 0.5 },
    { role: 'halo', kind: 'noise', at: 0.02, db: -21, lo: [1200, 2500], hi: [4500, 8000], attack: 0.09, decay: 0.65 },
  ] },
  gather_light: { glue: 1.2, length: 0.8, layers: [
    { role: 'ray', kind: 'noise', db: 2, lo: [300, 500, 900], hi: [1200, 2600, 6500], attack: 0.65, decay: 0.1, curve: 1.9 },
    { role: 'root', kind: 'sine', db: -11, hz: 293.7, to: 293.7, attack: 0.64, decay: 0.11, drive: 0.2 },
    { role: 'octave', kind: 'sine', at: 0.3, db: -10, hz: 587.3, to: 587.3, attack: 0.35, decay: 0.1 },
    { role: 'suck', kind: 'noise', at: 0.38, db: -12, lo: [700, 2200], hi: [2800, 9000], attack: 0.28, decay: 0.05, curve: 2.8 },
    { role: 'warm', kind: 'noise', db: -5, color: 'brown', lo: 110, hi: [300, 650], attack: 0.64, decay: 0.1, curve: 1.7 },
  ] },
  // Combo: a hollow trunk struck, then brushes settling (the tool's "nature").
  strike_wood: { take: 4, glue: 2.6, length: 1.1, layers: [
    { role: 'snap', kind: 'tear', db: -1, count: 4, spread: 0.012, decay: 0.03, drive: 0.3 },
    { role: 'body', kind: 'modal', at: 0.0005, db: 0, hz: 146.8, ratios: [1, 2.57, 4.6, 7.1], decay: 0.24, soft: 0.6, damp: 0.7, drive: 0.3 },
    { role: 'knock', kind: 'sine', at: 0.001, db: -5, hz: 420, to: 146.8, slide: 0.012, attack: 0.0008, decay: 0.13, drive: 0.4 },
    { role: 'sub', kind: 'sine', at: 0.003, db: -6, hz: 130, to: 73.4, slide: 0.04, attack: 0.003, decay: 0.28 },
    { role: 'brushes', kind: 'grains', at: 0.04, db: -8, grain: 'grit', count: 120, spread: 0.8, skew: 1.2, lo: 2800, hi: 9000, ring: 0.008 },
    { role: 'rustle', kind: 'noise', at: 0.03, db: -16, lo: [2200, 3000], hi: [9000, 7000], attack: 0.07, decay: 1, flutter: [24, 0.9] },
  ] },
  gather_wood: { glue: 1.2, length: 0.8, layers: [
    { role: 'lash', kind: 'noise', db: 0, lo: [300, 500, 1100], hi: [1000, 2400, 6000], attack: 0.65, decay: 0.1, curve: 2.2, flutter: [13, 0.5] },
    { role: 'brushes', kind: 'grains', at: 0.05, db: -7, grain: 'grit', count: 90, spread: 0.6, skew: 0.6, lo: 2600, hi: 9000, ring: 0.008 },
    { role: 'suck', kind: 'noise', at: 0.38, db: -9, lo: [600, 2600], hi: [2500, 11000], attack: 0.3, decay: 0.05, curve: 2.8 },
    { role: 'low', kind: 'noise', db: -7, color: 'brown', lo: 100, hi: [260, 600], attack: 0.63, decay: 0.12 },
  ] },
  // Machine: force let go through crystal, current crawling after it (the
  // tool's "arcane" and "lightning").
  strike_arc: { take: 3, glue: 2.6, length: 1.1, layers: [
    { role: 'snap', kind: 'noise', db: 0, lo: 2200, hi: 12000, attack: 0.0003, decay: 0.022, drive: 0.3 },
    { role: 'zip', kind: 'sine', db: -3, hz: 2349, to: 146.8, slide: 0.012, attack: 0.0004, decay: 0.15, drive: 0.4 },
    { role: 'crystal', kind: 'modal', db: -4, hz: 587.3, ratios: [1, 2.003, 4.02, 5.43], decay: 0.34, soft: 0.35, damp: 0.5, drive: 0.15 },
    { role: 'sub', kind: 'sine', at: 0.001, db: -4, hz: 165, to: 73.4, slide: 0.035, attack: 0.002, hold: 0.01, decay: 0.32, drive: 0.2 },
    { role: 'arcs', kind: 'arc', at: 0.05, db: -13, hz: 146.8, gap: 0.05, attack: 0.002, hold: 0.08, decay: 0.5, lo: 1300, hi: 11000 },
    { role: 'bloom', kind: 'modal', at: 0.165, db: -13, hz: 1174.7, ratios: [1, 2.003, 3, 4.01], decay: 0.95, soft: 0.5, damp: 0.3, flutter: [17, 0.5] },
  ] },
  gather_arc: { glue: 1.2, length: 0.8, layers: [
    { role: 'arc', kind: 'arc', db: -6, hz: 146.8, gap: 0.03, attack: 0.62, hold: 0.03, decay: 0.1, lo: 700, hi: 11000, curve: 1.5, drive: 0.4 },
    { role: 'wind', kind: 'noise', db: -1, lo: [300, 600, 1500], hi: [1300, 2200, 4500], attack: 0.65, decay: 0.1, curve: 2, flutter: [17, 0.45] },
    { role: 'tone', kind: 'sine', db: -9, hz: 293.7, to: 587.3, slide: 0.35, attack: 0.64, decay: 0.1, drive: 0.3, flutter: [23, 0.4] },
    { role: 'suck', kind: 'noise', at: 0.42, db: -9, lo: [800, 3500], hi: [3000, 13000], attack: 0.25, decay: 0.04, curve: 3 },
    { role: 'low', kind: 'sine', db: -12, hz: 73.4, to: 146.8, slide: 0.4, attack: 0.63, decay: 0.1, drive: 0.2 },
  ] },
}
