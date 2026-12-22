// The phone's rotation (docs/design-cards/dial.md). Pure: main.js listens to
// the sensor and passes its angles in.

export const TILT_FULL = 0.44 // radians (25 degrees) at which leaning has its full effect
const TILT_DEAD = 0.09 // 5 degrees: a hand is never quite level
const TILT_MAX = 1.05 // 60 degrees
const TILT_FLOOR = 0.35 // lying nearly flat, "up" is weak on the screen: it is not trusted beyond this
const TILT_TAU = 0.07 // seconds of smoothing against the hand's tremor
const RAD = Math.PI / 180

// How far the picture is turned clockwise from level, in radians. beta, gamma:
// degrees from a deviceorientation event; screenAngle: screen.orientation.angle.
// Uses only where "up" is, so it works upright, reclined and lying in the hand,
// and needs no compass.
export function rollOf(beta, gamma, screenAngle = 0) {
  const b = beta * RAD
  const g = gamma * RAD
  const ux = -Math.cos(b) * Math.sin(g)
  const uy = Math.sin(b)
  const s = screenAngle * RAD
  const x = ux * Math.cos(s) - uy * Math.sin(s)
  const y = ux * Math.sin(s) + uy * Math.cos(s)
  return Math.max(-TILT_MAX, Math.min(TILT_MAX, Math.atan2(-x, Math.max(TILT_FLOOR, y))))
}

// on: a sensor has answered. roll: smoothed, radians, clockwise positive.
export function createTilt() {
  return { on: false, enabled: true, target: 0, roll: 0 }
}

export function tiltEvent(tilt, beta, gamma, screenAngle) {
  if (typeof beta !== 'number' || typeof gamma !== 'number' || !Number.isFinite(beta + gamma)) return
  tilt.target = rollOf(beta, gamma, screenAngle)
  if (!tilt.on) tilt.roll = tilt.target
  tilt.on = true
}

export function updateTilt(tilt, dt) {
  tilt.roll += (tilt.target - tilt.roll) * (1 - Math.exp(-dt / TILT_TAU))
}

// Leaning for the picture and the sound: -1 (left) .. 1 (right), 0 near level.
export function leanOf(roll) {
  const a = Math.max(0, Math.abs(roll) - TILT_DEAD) / (TILT_FULL - TILT_DEAD)
  return Math.sign(roll) * Math.min(1, a)
}

// Leaning tips the balance: left brings the low instruments forward, right the
// high ones. The other side steps back, never away.
export const LEAN_LOW = ['bass']
export const LEAN_HIGH = ['arp', 'inner', 'counter']
export const lowGain = (lean) => 1 - 0.6 * Math.max(0, lean)
export const highGain = (lean) => 1 - 0.6 * Math.max(0, -lean)
