import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync, brotliCompressSync, constants } from 'node:zlib'
import { bundle } from './bundle.mjs'
import { minifyCss } from './minify.mjs'
import { compactJs } from './compact.mjs'

export const ROOT = resolve(import.meta.dirname, '..', '..')

function escapeForScript(js) {
  return js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
}

// A JavaScript literal for a long source text, in the quotes that need the
// fewest escapes. The text goes into a page, where a carriage return would be
// read as a line feed.
export function quoteJs(text) {
  const forms = ['"', "'"].map((q) => q + JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"').replaceAll(q, '\\' + q) + q)
  forms.push('`' + text.replace(/[\\`]|\$(?=\{)/g, '\\$&').replace(/\r/g, '\\r') + '`')
  return forms.reduce((a, b) => (b.length < a.length ? b : a))
}

// Returns the complete self-contained HTML document as a string. Minified by
// default; QUALIA_MINIFY=0 in the environment (or { minify: false }) keeps the
// readable bundle and names for debugging.
// Which source the page was built from: the short commit, '+' if tracked
// files had changes, and the build date. Shown in the main menu and compared
// with the published version.json by its Update button.
export function buildInfo() {
  let commit = 'dev'
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim()
    if (execSync('git status --porcelain --untracked-files=no', { cwd: ROOT }).toString().trim()) commit += '+'
  } catch {}
  return { commit, date: new Date().toISOString().slice(0, 16).replace('T', ' ') }
}

export function buildHtml({ minify = process.env.QUALIA_MINIFY !== '0', info = buildInfo() } = {}) {
  const page = readFileSync(resolve(ROOT, 'src/index.html'), 'utf8')
  // Indentation before a tag collapses into the line break anyway.
  const template = minify ? page.replace(/\n +</g, '\n<') : page
  const rawCss = readFileSync(resolve(ROOT, 'src/style.css'), 'utf8')
  const rawWorklet = bundle(resolve(ROOT, 'src/audio/worklet.js'), { root: ROOT })
  const rawMain = bundle(resolve(ROOT, 'src/main.js'), { root: ROOT })
  const css = minify ? minifyCss(rawCss) : rawCss
  const worklet = minify ? compactJs(rawWorklet) : rawWorklet
  const main = minify ? compactJs(rawMain) : rawMain
  const script = `const WORKLET_SOURCE = ${minify ? quoteJs(worklet) : JSON.stringify(worklet)};\nconst BUILD_INFO = ${JSON.stringify(info)};\n${main}`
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
