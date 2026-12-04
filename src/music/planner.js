import { createRng, rngNext } from './rng.js'
import { LIBRARY } from './library.js'

// HARNESS STUB. Picks library phrases with a seeded rule so the scheduler,
// soak test and replay determinism can be exercised. The real local director
// (motif memory, harmony, form) is Milestone A.

export function createPlanner(seed) {
  return { rng: createRng(seed), index: -1, count: 0 }
}

// Returns the index into LIBRARY of the next phrase.
export function nextPhraseIndex(planner) {
  let next = 0
  if (planner.count > 0) {
    next = rngNext(planner.rng) < 0.75 ? (planner.index + 1) % LIBRARY.length : planner.index
  }
  planner.index = next
  planner.count++
  return next
}
