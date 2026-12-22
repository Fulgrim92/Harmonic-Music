// Long one-off computations written as generators that pause between parts, so
// loading never holds up a frame. A worker would do too, but needs a second
// script in the one-file build.

// Runs all of it at once (tests, offline tools).
export function runSteps(gen) {
  let s = gen.next()
  while (!s.done) s = gen.next()
  return s.value
}

const SLICE_MS = 4

// Runs it in slices of about SLICE_MS with frames in between; resolves to its result.
export async function runSliced(gen, now = () => performance.now(), rest = () => new Promise((f) => setTimeout(f, 0))) {
  let from = now()
  let s = gen.next()
  while (!s.done) {
    if (now() - from >= SLICE_MS) {
      await rest()
      from = now()
    }
    s = gen.next()
  }
  return s.value
}
