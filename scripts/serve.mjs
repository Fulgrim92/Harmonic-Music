// Development server on localhost. Rebuilds on every page request so edits in
// src/ show up on reload. Localhost counts as a secure context, which WebGPU and
// AudioWorklet require. For the phone, see "Testing on the phone" in README.md.
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildHtml, ROOT } from './lib/build-html.mjs'

const SAMPLE_DIR = resolve(ROOT, 'dist', 'samples')
const SAMPLE_FILE = /^\/samples\/([a-z0-9_-]+\.(?:opus|json))$/
const TYPES = { opus: 'audio/ogg', json: 'application/json' }

const PORT = Number(process.env.PORT) || 5173
const HOST = process.env.HOST || '127.0.0.1'

createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  // The recorded-orchestra pack (built by npm run samples). Names are whitelisted.
  const m = SAMPLE_FILE.exec(path)
  if (m) {
    const file = resolve(SAMPLE_DIR, m[1])
    if (!existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'content-type': TYPES[m[1].split('.').pop()], 'content-length': statSync(file).size, 'cache-control': 'max-age=3600' })
    createReadStream(file).pipe(res)
    return
  }
  if (path !== '/' && path !== '/index.html') {
    res.writeHead(404).end()
    return
  }
  try {
    const html = buildHtml()
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    res.end(html)
  } catch (err) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(`Build failed:\n\n${err.stack || err}`)
    console.error(err)
  }
}).listen(PORT, HOST, () => {
  console.log(`QUALIA dev server: http://localhost:${PORT}/`)
})
