// Realm looks, in linear light: sky top, horizon glow, ground; then sprite colours per kind
// (foundation, texture, ornament, gate, mote, conductor).
export const LOOKS = {
  lumen: [0.045, 0.075, 0.2, 1.0, 0.52, 0.27, 0.012, 0.02, 0.045, 1, 0.55, 0.25, 0.55, 0.8, 1, 1, 0.95, 0.7, 0.9, 0.7, 1, 1, 0.85, 0.6, 1, 1, 1],
  river: [0.01, 0.045, 0.065, 0.25, 0.95, 0.7, 0.006, 0.026, 0.024, 0.95, 0.6, 0.3, 0.4, 0.95, 0.85, 0.85, 1, 0.6, 0.7, 0.8, 1, 0.5, 1, 0.8, 0.9, 1, 0.95],
  vault: [0.05, 0.035, 0.19, 0.5, 0.46, 1.0, 0.03, 0.022, 0.075, 1, 0.55, 0.35, 0.7, 0.75, 1, 1, 0.9, 1, 0.95, 0.8, 0.5, 0.85, 0.8, 1, 1, 0.95, 1],
  knot: [0.1, 0.15, 0.21, 1.0, 0.52, 0.42, 0.04, 0.06, 0.06, 1, 0.6, 0.4, 0.5, 0.95, 0.95, 1, 0.9, 0.7, 0.95, 0.7, 0.85, 1, 0.8, 0.75, 1, 0.98, 0.95],
  abyss: [0.022, 0.018, 0.05, 1.0, 0.4, 0.13, 0.008, 0.007, 0.014, 1, 0.45, 0.2, 0.7, 0.7, 1, 1, 0.85, 0.6, 1, 0.6, 0.35, 1, 0.7, 0.45, 1, 0.92, 0.85],
  weave: [0.035, 0.05, 0.2, 0.9, 0.32, 0.85, 0.014, 0.016, 0.05, 1, 0.5, 0.45, 0.45, 0.85, 1, 1, 0.85, 1, 0.8, 0.65, 1, 0.9, 0.75, 1, 1, 0.95, 1],
  home: [0.09, 0.12, 0.3, 1.0, 0.6, 0.24, 0.07, 0.06, 0.09, 1, 0.65, 0.3, 0.7, 0.85, 1, 1, 0.95, 0.75, 1, 0.85, 0.6, 1, 0.88, 0.6, 1, 1, 0.96],
}

// Chord colours come from the circle of fifths as pure hues. This leans them
// toward colours of light: yellow to gold, red to rose, green to jade. In place,
// linear, at o..o+2; the order of the hues stays.
export function graceColour(c, o) {
  const r = c[o]
  const g = c[o + 1]
  const b = c[o + 2]
  const low = 1 - Math.min(1, b)
  c[o + 1] = g * (1 - 0.34 * Math.min(1, r, g) * low) + 0.1 * r * (1 - Math.min(1, g))
  c[o + 2] = b + (0.34 * Math.max(0, r - g) + 0.42 * Math.max(0, g - r) + 0.05) * low
}
