// Node loader for the recorded-orchestra pack: decodes the shipped Ogg Opus
// files through ffmpeg (a development tool) so offline renders and tests hear
// exactly what the browser plays.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { PATCHES } from '../../src/shared/ids.js'
import { setSamples, aliasSamples } from '../../src/audio/engine.js'
import { zonesToArray, tunedZones, STORE_RATE } from '../../src/audio/sample-loader.js'
import { SMITH_NAMES, smithSample } from '../../src/audio/smith.js'
import { ROOT } from './build-html.mjs'

export const PACK_DIR = resolve(ROOT, 'dist', 'samples')

export function packAvailable(dir = PACK_DIR) {
  return existsSync(resolve(dir, 'manifest.json'))
}

const cache = new Map()

// Decodes to 16-bit at STORE_RATE, the same storage the browser loader produces.
function decode(file) {
  const key = file
  if (cache.has(key)) return cache.get(key)
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 's16le', '-ac', '1', '-ar', String(STORE_RATE), 'pipe:1'], { maxBuffer: 1 << 30 })
  if (r.status !== 0) throw new Error(`ffmpeg could not decode ${file}: ${r.stderr}`)
  const data = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 2).slice()
  cache.set(key, data)
  return data
}

const smithed = SMITH_NAMES.map((name) => smithSample(name))

// Installs the smithed sounds, as the browser does at startup.
export function installSmith(eng) {
  for (const s of smithed) setSamples(eng, s.patch, s.data, s.zones, s.rate)
}

// Installs every instrument of the pack into an engine. Returns the count.
export function installPack(eng, dir = PACK_DIR) {
  const manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'))
  let n = 0
  for (const [name, inst] of Object.entries(manifest.instruments)) {
    const patch = PATCHES.indexOf(name)
    if (patch < 0 || inst.alias) continue
    const data = decode(resolve(dir, inst.file))
    setSamples(eng, patch, data, zonesToArray(tunedZones(name, inst.zones), STORE_RATE / manifest.sampleRate), STORE_RATE)
    n++
  }
  for (const [name, inst] of Object.entries(manifest.instruments)) {
    if (inst.alias && PATCHES.includes(name)) aliasSamples(eng, PATCHES.indexOf(name), PATCHES.indexOf(inst.alias))
  }
  return n
}
