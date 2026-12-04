// Seeded PRNG (mulberry32). State lives in a Uint32Array so it can be saved,
// cloned and advanced without allocation.

export function createRng(seed) {
  const state = new Uint32Array(1)
  state[0] = seed >>> 0
  return state
}

// Returns a float in [0, 1).
export function rngNext(state) {
  let t = (state[0] = (state[0] + 0x6d2b79f5) >>> 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
