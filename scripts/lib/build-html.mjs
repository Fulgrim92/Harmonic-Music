import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync, brotliCompressSync, constants } from 'node:zlib'
import { bundle } from './bundle.mjs'

export const ROOT = resolve(import.meta.dirname, '..', '..')

function escapeForScript(js) {
  return js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
}

// Returns the complete self-contained HTML document as a string.
export function buildHtml() {
  const template = readFileSync(resolve(ROOT, 'src/index.html'), 'utf8')
  const css = readFileSync(resolve(ROOT, 'src/style.css'), 'utf8')
  const worklet = bundle(resolve(ROOT, 'src/audio/worklet.js'), { root: ROOT })
  const main = bundle(resolve(ROOT, 'src/main.js'), { root: ROOT })
  const script = `const WORKLET_SOURCE = ${JSON.stringify(worklet)};\n${main}`
  if (!template.includes('/*STYLE*/') || !template.includes('/*SCRIPT*/')) {
    throw new Error('src/index.html must contain /*STYLE*/ and /*SCRIPT*/ placeholders')
  }
  return template.replace('/*STYLE*/', () => css.trim()).replace('/*SCRIPT*/', () => escapeForScript(script))
}

export function sizeReport(html) {
  const raw = Buffer.from(html, 'utf8')
  return {
    rawBytes: raw.length,
    gzipBytes: gzipSync(raw, { level: 9 }).length,
    brotliBytes: brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
    minifiedBytes: null, // no minifier yet; reported as not measured
  }
}
