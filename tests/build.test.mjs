import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bundle } from '../scripts/lib/bundle.mjs'
import { buildHtml, quoteJs } from '../scripts/lib/build-html.mjs'

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'qualia-bundle-'))
  for (const [name, src] of Object.entries(files)) writeFileSync(join(dir, name), src)
  return dir
}

test('bundler orders dependencies first and strips module syntax', () => {
  const dir = fixture({
    'a.js': "import { b } from './b.js'\nexport const a = () => b + 1\n",
    'b.js': 'export const b = 41\n',
  })
  const out = bundle(join(dir, 'a.js'), { root: dir })
  assert.ok(out.indexOf('const b = 41') < out.indexOf('const a ='))
  assert.doesNotMatch(out, /^\s*(import|export)\b/m)
  assert.equal(new Function(`${out.replace(/\}\)\(\);\s*$/, 'return a()})()')}`.replace(/^\(\(\) => \{/, 'return (() => {'))(), 42)
})

test('bundler rejects duplicate top-level names, aliases and default exports', () => {
  const dup = fixture({ 'a.js': "import { x } from './b.js'\nconst y = 1\n", 'b.js': 'export const x = 1\nconst y = 2\n' })
  assert.throws(() => bundle(join(dup, 'a.js'), { root: dup }), /declared in both/)
  const alias = fixture({ 'a.js': "import { x as z } from './b.js'\n", 'b.js': 'export const x = 1\n' })
  assert.throws(() => bundle(join(alias, 'a.js'), { root: alias }), /aliased/)
  const def = fixture({ 'a.js': 'export default 1\n' })
  assert.throws(() => bundle(join(def, 'a.js'), { root: def }), /only "export <declaration>"/)
})

test('the real build is one self-contained HTML file', () => {
  const html = buildHtml()
  assert.match(html, /^<!doctype html>/i)
  assert.match(html, /const WORKLET_SOURCE = ["'`]/)
  assert.match(html, /registerProcessor\('qualia'/)
  assert.doesNotMatch(html, /<script[^>]+src=/i, 'no external scripts')
  assert.doesNotMatch(html, /<link[^>]+href=/i, 'no external stylesheets')
  assert.doesNotMatch(html, /https?:\/\/(?!localhost)/, 'no network URLs')
  assert.equal((html.match(/<\/script>/gi) || []).length, 1, 'exactly one closing script tag')
})

test('source text embeds as a literal that reads back exactly', () => {
  const texts = ['', "a'b", 'a"b', 'a`b${c}\\n\n$d', '\\', '\\"', "\\'", '`\'"\\${', 'x\r\ny', `'"'"'"\n`, '`````"\'\'']
  for (const s of texts) assert.equal(new Function(`return ${quoteJs(s)}`)(), s)
  const page = buildHtml({ info: { commit: 'x', date: 'y' } })
  const at = page.indexOf('const WORKLET_SOURCE = ')
  const end = page.indexOf(';\nconst BUILD_INFO', at)
  const source = new Function(`${page.slice(at, end)}\nreturn WORKLET_SOURCE`)()
  assert.doesNotThrow(() => new Function(source))
  assert.match(source, /sampleRate/)
})
