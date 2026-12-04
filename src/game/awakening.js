import { ACTION_HARMONY, ACTION_CHOSEN, ACTION_STRIDE } from './world.js'

// Awakening (design card docs/design-cards/awakening.md): the place starts
// muted and misty and comes alive as the player makes music. Pure: reads the
// heard phrase's info and the world's actions; no clock of its own, no
// allocation per update. Also the journey rush of a transition phrase.

export const AWAKE_START = 0.12
export const AWAKE_STAGES = ['mist', 'dawn', 'bloom', 'radiant']
const AWAKE_STAGE_AT = [0.25, 0.5, 0.8]
const AWAKE_RATE = 0.04 // the shown value moves at most this much per second
const AWAKE_PHRASE = 0.012
const AWAKE_HARMONY = 0.005
const AWAKE_HARMONY_PER_PHRASE = 0.015 // touching every light is not faster than playing along
const AWAKE_CHOICE = 0.02
const AWAKE_REALM = 0.15
const AWAKE_REALMS = ['genesis', 'forest', 'cathedral']
const RUSH_SETTLE = 1.0 // per second, after the arrival

// fixed: 0..1 pins the awakening (review aid, ?awake=). fixedRush likewise (?rush=).
export function createAwakening({ fixed = -1, fixedRush = -1 } = {}) {
  const pinned = fixed >= 0 && fixed <= 1
  const v = pinned ? fixed : AWAKE_START
  return {
    value: v, target: v, pinned, lastIndex: -1, realms: 0, phraseHarmony: 0,
    rush: fixedRush >= 0 ? Math.min(1, fixedRush) : 0, rushPinned: fixedRush >= 0,
  }
}

export function awakeStage(v) {
  let s = 0
  while (s < AWAKE_STAGE_AT.length && v >= AWAKE_STAGE_AT[s]) s++
  return s
}

// dt: seconds since the last update. info: the heard phrase's info or null.
// progress: 0..1 through that phrase. w: the world after updateWorld (or null).
export function updateAwakening(a, dt, info, progress, w) {
  if (!a.pinned) {
    if (info && info.index !== a.lastIndex) {
      a.lastIndex = info.index
      a.target += AWAKE_PHRASE
      a.phraseHarmony = 0
      const r = AWAKE_REALMS.indexOf(info.realm)
      if (r >= 0 && !(a.realms & (1 << r))) {
        if (a.realms !== 0) a.target += AWAKE_REALM // the starting realm is not a discovery
        a.realms |= 1 << r
      }
    }
    if (w !== null) {
      for (let i = 0; i < w.actionCount; i++) {
        const type = w.actions[i * ACTION_STRIDE]
        if (type === ACTION_HARMONY) {
          const add = Math.min(AWAKE_HARMONY, AWAKE_HARMONY_PER_PHRASE - a.phraseHarmony)
          if (add > 0) { a.target += add; a.phraseHarmony += add }
        }
        else if (type === ACTION_CHOSEN && w.actions[i * ACTION_STRIDE + 1] < 3) a.target += AWAKE_CHOICE
      }
    }
    if (a.target > 1) a.target = 1
    const step = AWAKE_RATE * Math.max(0, dt)
    a.value = a.target - a.value > step ? a.value + step : a.target
  }
  if (!a.rushPinned) {
    // The transition phrase builds toward its arrival; afterwards the rush settles.
    let target = 0
    if (info && info.slot === 'T') {
      const x = Math.max(0, Math.min(1, (progress - 0.3) / 0.7))
      target = x * x * (3 - 2 * x)
    }
    a.rush = target >= a.rush ? target : Math.max(target, a.rush - RUSH_SETTLE * Math.max(0, dt))
  }
}
