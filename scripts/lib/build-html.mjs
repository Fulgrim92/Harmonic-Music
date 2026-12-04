import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync, brotliCompressSync, constants } from 'node:zlib'
import { bundle } from './bundle.mjs'
import { minifyJs, minifyCss } from './minify.mjs'

export const ROOT = resolve(import.meta.dirname, '..', '..')

function escapeForScript(js) {
  return js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
}

// Returns the complete self-contained HTML document as a string. Minified by
// default; QUALIA_MINIFY=0 in the environment (or { minify: false }) keeps the
// readable bundle for debugging.
export function buildHtml({ minify = process.env.QUALIA_MINIFY !== '0' } = {}) {
  const template = readFileSync(resolve(ROOT, 'src/index.html'), 'utf8')
  const rawCss = readFileSync(resolve(ROOT, 'src/style.css'), 'utf8')
  const rawWorklet = bundle(resolve(ROOT, 'src/audio/worklet.js'), { root: ROOT })
  const rawMain = bundle(resolve(ROOT, 'src/main.js'), { root: ROOT })
  const css = minify ? minifyCss(rawCss) : rawCss
  const worklet = minify ? minifyJs(rawWorklet) : rawWorklet
  const main = minify ? minifyJs(rawMain) : rawMain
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
  }
}
