// Bundles src/ into one self-contained dist/index.html and reports exact sizes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ROOT, buildHtml, buildInfo, sizeReport } from './lib/build-html.mjs'

const BUDGET_BYTES = 250 * 1024

const info = buildInfo()
const html = buildHtml({ info })
const out = resolve(ROOT, 'dist/index.html')
mkdirSync(resolve(ROOT, 'dist'), { recursive: true })
writeFileSync(out, html)
// The published site's version, read by the main menu's Update button.
writeFileSync(resolve(ROOT, 'dist/version.json'), JSON.stringify(info) + '\n')

const s = sizeReport(html)
const readable = sizeReport(buildHtml({ minify: false }))
const kib = (n) => (n / 1024).toFixed(2) + ' KiB'
console.log(`dist/index.html (build ${info.commit}, ${info.date})`)
console.log(`  unminified ${readable.rawBytes} bytes (${kib(readable.rawBytes)})`)
console.log(`  minified  ${s.rawBytes} bytes (${kib(s.rawBytes)}) (comments and whitespace removed, local names shortened)`)
console.log(`  gzip -9   ${s.gzipBytes} bytes (${kib(s.gzipBytes)})`)
console.log(`  brotli 11 ${s.brotliBytes} bytes (${kib(s.brotliBytes)})`)
console.log(`  budget    ${kib(BUDGET_BYTES)} minified; this build is ${((s.rawBytes / BUDGET_BYTES) * 100).toFixed(1)}% of it`)
