// Publishes the game to the public site repo (default Fulgrim92/qualia-play):
//  - branch gh-pages: the built page, version.json, the web app manifest and
//    icons, and the sample pack (only when dist/samples exists, i.e. on the
//    director's machine; CI keeps the pack already published);
//  - branch main: the Android wrapper (android/) and its APK workflow, which
//    builds the signed APK there and attaches it to the "android" release.
// Run after the tests: `npm test && npm run deploy`. CI does the same on every
// push to main (.github/workflows/publish.yml). The remote can be overridden
// with QUALIA_SITE_REMOTE (CI uses an SSH deploy key).
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ROOT } from './lib/build-html.mjs'
import { iconPng } from './lib/icon.mjs'

const REMOTE = process.env.QUALIA_SITE_REMOTE || 'https://github.com/Fulgrim92/qualia-play.git'
const WORK = resolve(ROOT, '.deploy')
const DIST = resolve(ROOT, 'dist')

const run = (cmd, args, cwd = ROOT) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim()
const git = (dir, ...args) => run('git', args, dir)

// A clean checkout of one branch of the site repo in .deploy/<name>, created
// empty (orphan) when the branch does not exist yet.
function checkout(name, branch) {
  const dir = join(WORK, name)
  if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true })
    git(dir, 'init', '-q')
    git(dir, 'remote', 'add', 'origin', REMOTE)
    // A neutral identity: the site repo is public, so no personal address.
    git(dir, 'config', 'user.name', 'qualia-publish')
    git(dir, 'config', 'user.email', 'qualia-publish@users.noreply.github.com')
    git(dir, 'config', 'core.autocrlf', 'false')
  } else git(dir, 'remote', 'set-url', 'origin', REMOTE)
  let exists = true
  try { git(dir, 'fetch', '-q', '--depth', '1', 'origin', branch) } catch { exists = false }
  if (exists) git(dir, 'checkout', '-q', '-B', branch, 'FETCH_HEAD')
  else git(dir, 'checkout', '-q', '--orphan', branch)
  return dir
}

function clear(dir, keep = []) {
  for (const f of readdirSync(dir)) if (f !== '.git' && !keep.includes(f)) rmSync(join(dir, f), { recursive: true, force: true })
}

function publish(dir, branch, message) {
  git(dir, 'add', '-A')
  try {
    git(dir, 'diff', '--cached', '--quiet')
    console.log(`${branch}: unchanged`)
    return
  } catch {}
  git(dir, 'commit', '-q', '-m', message)
  git(dir, 'push', '-q', 'origin', `${branch}:${branch}`)
  console.log(`${branch}: pushed (${message})`)
}

// ---- Build ----
run(process.execPath, ['scripts/build.mjs'])
const info = JSON.parse(readFileSync(join(DIST, 'version.json'), 'utf8'))
console.log(`build ${info.commit}`)

// ---- The site (gh-pages) ----
const pages = checkout('pages', 'gh-pages')
const samples = existsSync(join(DIST, 'samples'))
clear(pages, samples ? [] : ['samples'])
// The build stays one self-contained file; only the published copy links the
// web app manifest (for Chrome's "Add to Home screen").
const page = readFileSync(join(DIST, 'index.html'), 'utf8').replace('<title>', '<link rel="manifest" href="manifest.webmanifest"><title>')
writeFileSync(join(pages, 'index.html'), page)
cpSync(join(DIST, 'version.json'), join(pages, 'version.json'))
if (samples) cpSync(join(DIST, 'samples'), join(pages, 'samples'), { recursive: true })
else if (!existsSync(join(pages, 'samples'))) console.warn('warning: no sample pack published yet; the game falls back to synthesis')
writeFileSync(join(pages, '.nojekyll'), '')
writeFileSync(join(pages, 'icon-192.png'), iconPng(192))
writeFileSync(join(pages, 'icon-512.png'), iconPng(512))
writeFileSync(join(pages, 'manifest.webmanifest'), JSON.stringify({
  name: 'QUALIA',
  short_name: 'QUALIA',
  start_url: './',
  scope: './',
  display: 'fullscreen',
  orientation: 'portrait',
  background_color: '#05060d',
  theme_color: '#05060d',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  ],
}, null, 2) + '\n')
publish(pages, 'gh-pages', `Site ${info.commit} (${info.date})`)

// ---- The Android wrapper (main) ----
const app = checkout('app', 'main')
clear(app)
cpSync(resolve(ROOT, 'android'), join(app, 'android'), { recursive: true, filter: (src) => !/[\\/]android[\\/](workflows|\.gradle|build|app[\\/]build)([\\/]|$)/.test(src) })
mkdirSync(join(app, '.github/workflows'), { recursive: true })
cpSync(resolve(ROOT, 'android/workflows/apk.yml'), join(app, '.github/workflows/apk.yml'))
for (const [dpi, size] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  const res = join(app, `android/app/src/main/res/mipmap-${dpi}`)
  mkdirSync(res, { recursive: true })
  writeFileSync(join(res, 'ic_launcher.png'), iconPng(size))
}
writeFileSync(join(app, 'README.md'), `# QUALIA

Play in the browser (Chrome on Android 12+, or a desktop browser with WebGPU): https://fulgrim92.github.io/qualia-play/

Android: install \`qualia.apk\` from the [android release](../../releases/tag/android). The app opens the site above, so the game updates by itself; use **Check for updates** in the main menu to load a newer build at once.

This repository is generated: the site is on the \`gh-pages\` branch, the Android wrapper on \`main\`.
`)
publish(app, 'main', 'Android wrapper')
