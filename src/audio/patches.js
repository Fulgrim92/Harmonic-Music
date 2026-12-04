// Approved procedural patch parameters (design doc §7). Pure data with bounded
// ranges: an authoring tool or remote composer may propose values, but only
// values inside PATCH_BOUNDS are ever used. Index = patch id in shared/ids.js.

export const PATCH_PARAMS = [
  {
    // Glass piano: damped modal partials with slight stretch, short strike.
    name: 'glass_piano', gain: 0.5, reverb: 0.3, pan: 0.3,
    attack: 0.002, release: 0.45,
    partials: 6, inharmonicity: 0.00035, brightness: 0.55, decay: 5.5,
  },
  {
    // Harp: Karplus–Strong string, pick-position comb, warm body.
    name: 'harp', gain: 0.95, reverb: 0.32, pan: 0.5,
    attack: 0.0015, release: 1.2,
    t60: 2.6, pickPosition: 0.13, brightness: 0.55, body: 0.2,
  },
  {
    // Warm pad: two detuned additive stacks, slow swell, breathing.
    name: 'warm_pad', gain: 0.155, reverb: 0.5, pan: 0.6,
    attack: 0.6, release: 2.2,
    harmonics: 8, detuneCents: 7, tilt: 1.3, breath: 0.08,
  },
  {
    // Felt bass: fundamental-dominant, gentle saturation, short release.
    name: 'felt_bass', gain: 0.38, reverb: 0.06, pan: 0,
    attack: 0.008, release: 0.25,
    decay: 0.9, sustain: 0.55, drive: 0.35,
  },
]

export const PATCH_BOUNDS = {
  gain: [0, 1], reverb: [0, 0.8], pan: [0, 1], attack: [0, 2], release: [0.02, 3],
  partials: [1, 6], inharmonicity: [0, 0.002], brightness: [0, 1], decay: [0.3, 12],
  t60: [0.3, 8], pickPosition: [0.05, 0.5], body: [0, 0.5],
  harmonics: [1, 8], detuneCents: [0, 20], tilt: [0.6, 2.5], breath: [0, 0.3],
  sustain: [0, 1], drive: [0, 1],
}

// Clamps a proposed parameter set to the bounds; unknown keys are dropped.
export function clampPatchParams(base, proposal) {
  const out = { ...base }
  for (const [k, v] of Object.entries(proposal || {})) {
    const b = PATCH_BOUNDS[k]
    if (!b || typeof v !== 'number' || !Number.isFinite(v)) continue
    out[k] = Math.max(b[0], Math.min(b[1], v))
  }
  return out
}
