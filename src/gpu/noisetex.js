import { createRng, rngNext } from '../music/rng.js'

// Baked value noise for the colour field (design card
// docs/design-cards/lean-colour.md). Computed once at startup from the seeded
// PRNG; the shader reads it with filtered texture lookups instead of hashing
// noise per pixel. Pure: no DOM, no GPU objects; renderer.js uploads it.

export const NOISE_SIZE = 256
export const NOISE_PERIOD = 32 // lattice cells across the texture; the noise tiles at this period

function latticeAt(lat, period, i, j) {
  const wi = ((i % period) + period) % period
  const wj = ((j % period) + period) % period
  return lat[wj * period + wi]
}

// Returns Float32Array(size * size), row-major, values in [0, 1]. Texel (i, j)
// holds the noise at lattice position ((i + 0.5), (j + 0.5)) * period / size,
// the texel centre, so a sampler with repeat addressing reproduces the noise at
// p via uv = p / period.
export function bakeNoise(seed = 1, size = NOISE_SIZE, period = NOISE_PERIOD) {
  const rng = createRng(seed ^ 0x9015e)
  const lat = new Float32Array(period * period)
  for (let k = 0; k < lat.length; k++) lat[k] = rngNext(rng)
  const out = new Float32Array(size * size)
  const per = period / size
  for (let j = 0; j < size; j++) {
    const py = (j + 0.5) * per
    const iy = Math.floor(py)
    const fy = py - iy
    const wy = fy * fy * (3 - 2 * fy)
    for (let i = 0; i < size; i++) {
      const px = (i + 0.5) * per
      const ix = Math.floor(px)
      const fx = px - ix
      const wx = fx * fx * (3 - 2 * fx)
      const a = latticeAt(lat, period, ix, iy)
      const b = latticeAt(lat, period, ix + 1, iy)
      const c = latticeAt(lat, period, ix, iy + 1)
      const d = latticeAt(lat, period, ix + 1, iy + 1)
      out[j * size + i] = (a + (b - a) * wx) + ((c + (d - c) * wx) - (a + (b - a) * wx)) * wy
    }
  }
  return out
}

// The random numbers behind the world shaders' noise: LATTICE_SIZE squared cells of
// four independent bytes. n1() and n2() (src/gpu/common.js) let the sampler blend
// between neighbours, rand4() reads a cell. On a phone one lookup is far cheaper
// than the sines of a computed hash.
export const LATTICE_SIZE = 256

export function bakeLattice(seed = 1) {
  const rng = createRng(seed ^ 0x1a77)
  return Uint8Array.from({ length: LATTICE_SIZE * LATTICE_SIZE * 4 }, () => Math.floor(rngNext(rng) * 256))
}

// IEEE half-float bits for values in [0, 1] (no infinities or NaN needed here).
export function halfBits(x) {
  if (!(x > 0)) return 0
  if (x >= 65504) return 0x7bff
  let e = Math.floor(Math.log2(x))
  if (e < -14) return Math.round(x / 2 ** -24) // subnormal
  let m = Math.round((x / 2 ** e - 1) * 1024)
  if (m === 1024) { m = 0; e++ }
  return ((e + 15) << 10) | m
}

export function halfValue(h) {
  const e = (h >> 10) & 31
  const m = h & 1023
  if (e === 0) return m * 2 ** -24
  return (1 + m / 1024) * 2 ** (e - 15)
}

export function toHalfArray(values) {
  const out = new Uint16Array(values.length)
  for (let k = 0; k < values.length; k++) out[k] = halfBits(values[k])
  return out
}
