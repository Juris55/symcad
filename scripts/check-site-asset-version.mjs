#!/usr/bin/env node
/**
 * Guards ASSET_VERSION against a silent downgrade.
 *
 * It once went 1.2.47 -> 1.2.38 and nobody noticed, which leaves browsers on URLs they
 * already cached. This compares three numbers:
 *
 *   file  - ASSET_VERSION in the deployed views/layout.js (or --file <path>)
 *   live  - the ?v= the live site actually serves
 *   known - the highest value ever seen, remembered in scripts/asset-version.json
 *           (committed, so the memory survives a wiped .tmp/ or a fresh clone)
 *
 * The same run checks the release version too: the `version` in package.json (or
 * --package <path>) against what the running site reports on /health. A difference
 * means Node is still running the previous package.json (no restart yet) or the file
 * never reached the server, so it fails the same way.
 *
 * Fails (exit 1) when `file` went below `live` or below `known`, when the pages lag
 * behind, or when /health disagrees with package.json; it only warns when `live`
 * lags behind (usually a deploy waiting for the Node restart).
 *
 * Usage:
 *   node scripts/check-site-asset-version.mjs
 *   node scripts/check-site-asset-version.mjs --file ../site/views/layout.js
 *   node scripts/check-site-asset-version.mjs --url http://127.0.0.1:8080
 *   node scripts/check-site-asset-version.mjs --package ../site/package.json
 *   node scripts/check-site-asset-version.mjs --skip-health   # site deploy not part of this release
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

const has = (name) => args.includes(name)
const BASE = arg('--url', 'https://symcad.id.lv').replace(/\/+$/, '')
const FILE = arg('--file', null)
const PACKAGE_FILE = arg('--package', null)
const SKIP_HEALTH = has('--skip-health')
const STATE = path.join(ROOT, 'scripts', 'asset-version.json')
// Older runs kept the same memory inside .tmp/, which is gitignored; it is still read
// once so an existing high-water mark is not lost when the new file is created.
const LEGACY_STATE = path.join(ROOT, '.tmp', 'asset-version.json')

const readVersion = (text) => (text.match(/ASSET_VERSION\s*=\s*'([0-9]+(?:\.[0-9]+)*)'/) ?? [])[1] ?? null
const readPackageVersion = (text) => {
  try {
    const { version } = JSON.parse(text)
    return typeof version === 'string' && version.trim() ? version.trim() : null
  } catch {
    return null
  }
}
const compare = (a, b) => {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0)
    if (diff) return diff
  }
  return 0
}

async function versionFromFile() {
  if (FILE) return readVersion(fs.readFileSync(path.resolve(FILE), 'utf8'))
  const token = fs.readFileSync(path.join(ROOT, '.secrets', 'token.txt'), 'utf8').split('\n')[0].trim()
  const res = await fetch(`${BASE}/api/ai/file?path=${encodeURIComponent('views/layout.js')}`, {
    headers: { Authorization: `Bearer ${token}`, Connection: 'close' },
  })
  if (res.status !== 200) throw new Error(`views/layout.js lasīšana: HTTP ${res.status}`)
  return readVersion(JSON.parse(await res.text()).content)
}

async function versionFromPackage() {
  if (PACKAGE_FILE) return readPackageVersion(fs.readFileSync(path.resolve(PACKAGE_FILE), 'utf8'))
  const token = fs.readFileSync(path.join(ROOT, '.secrets', 'token.txt'), 'utf8').split('\n')[0].trim()
  const res = await fetch(`${BASE}/api/ai/file?path=${encodeURIComponent('package.json')}`, {
    headers: { Authorization: `Bearer ${token}`, Connection: 'close' },
  })
  if (res.status !== 200) throw new Error(`package.json lasīšana: HTTP ${res.status}`)
  return readPackageVersion(JSON.parse(await res.text()).content)
}

// What the process is actually running: it reads package.json once at startup, so a
// freshly uploaded package.json only shows here after a Node restart.
async function versionFromHealth() {
  const res = await fetch(`${BASE}/health`, { headers: { Connection: 'close' } })
  if (res.status !== 200) throw new Error(`/health: HTTP ${res.status}`)
  const body = await res.json().catch(() => ({}))
  return typeof body.version === 'string' && body.version.trim() ? body.version.trim() : null
}

const PANEL = arg('--panel', '/admin:4590231267')
const PAGES = ['/lv/', '/lv/blog/', '/lv/tutorial/', '/lv/market/', PANEL]

// Every /assets reference a page renders, with the version it asks for.
async function assetRefs(page) {
  const res = await fetch(`${BASE}${page}`, { headers: { Connection: 'close' } })
  if (res.status !== 200) return { status: res.status, refs: [] }
  const html = await res.text()
  const refs = [...new Set([...html.matchAll(/\/assets\/[a-z0-9/._-]+\?v=([0-9]+(?:\.[0-9]+)*)/g)].map((m) => m[0]))]
  return { status: res.status, refs }
}

async function versionsFromLive() {
  const versions = new Set()
  for (const page of PAGES) {
    for (const ref of (await assetRefs(page)).refs) versions.add(ref.split('?v=')[1])
  }
  return [...versions]
}

// process.exit() with a fetch socket still open trips a libuv assertion on Windows, so
// the check only sets the exit code and lets the process end on its own.
const fail = (message) => {
  console.error(`\n✖ ${message}`)
  process.exitCode = 1
}

async function main() {
  const remembered = (file) => {
    try {
      const value = JSON.parse(fs.readFileSync(file, 'utf8')).highest
      return /^[0-9]+(?:\.[0-9]+)*$/.test(String(value)) ? String(value) : null
    } catch {
      return null
    }
  }
  const known = [remembered(STATE), remembered(LEGACY_STATE)].filter(Boolean).sort(compare).at(-1) ?? null

  const file = await versionFromFile()
  const live = await versionsFromLive()

  // Release version: the file the deploy should carry against what Node reports.
  let packageError = null
  let healthError = null
  const pkg = await versionFromPackage().catch((error) => { packageError = error.message; return null })
  let health
  if (!SKIP_HEALTH) health = await versionFromHealth().catch((error) => { healthError = error.message; return null })

  if (!file) return fail('views/layout.js: ASSET_VERSION nav atrasts.')
  if (!live.length) return fail(`${BASE}/lv/: neviens /assets/...?v= atsauce nav atrasta.`)

  console.log(`  views/layout.js : ${file}`)
  console.log(`  dzīvā vietne    : ${live.join(', ')}`)
  console.log(`  pēdējā lietotā  : ${known ?? '(nav reģistrēta)'}`)
  console.log(`  package.json    : ${pkg ?? packageError ?? '(versija nav atrasta)'}`)
  console.log(`  /health         : ${SKIP_HEALTH ? '(izlaists)' : health ?? healthError ?? '(versija nav atrasta)'}`)

  const problems = []
  if (live.length > 1) problems.push(`dzīvā vietne atdod vairākas versijas: ${live.join(', ')}`)
  if (!pkg) problems.push(`package.json: ${packageError ?? 'versija nav atrasta'}`)
  if (!SKIP_HEALTH) {
    if (healthError) problems.push(`/health nav nolasāms: ${healthError}`)
    else if (health === 'unknown') problems.push('/health atdod “unknown” — package.json serverī nav atrasts vai nav nolasāms')
    else if (!health) problems.push('/health: atbildē nav versijas lauka')
    else if (pkg && health !== pkg) problems.push(`/health atdod ${health}, bet package.json ir ${pkg} — Node vēl nav restartēts vai package.json nav augšupielādēts`)
  }
  const liveVersion = [...live].sort(compare).at(-1)

  if (known && compare(file, known) < 0) {
    problems.push(`ASSET_VERSION ${file} ir zemāks par pēdējo lietoto ${known} — versija atkāpās`)
  }
  if (compare(file, liveVersion) < 0) {
    problems.push(`ASSET_VERSION ${file} ir zemāks par dzīvajā vietnē redzamo ${liveVersion}`)
  }

  // The real question: does every page ask for the version that is deployed?
  const approved = new Set([file])
  const staleRefs = []
  for (const page of PAGES) {
    const { status, refs } = await assetRefs(page)
    if (status !== 200) {
      console.log(`  ${page.padEnd(20)}: HTTP ${status}`)
      staleRefs.push(`${page} -> HTTP ${status}`)
      continue
    }
    const versions = [...new Set(refs.map((ref) => ref.split('?v=')[1]))]
    const ok = refs.length ? versions.every((v) => approved.has(v)) : false
    console.log(`  ${page.padEnd(20)}: ${refs.length} /assets atsauces, ?v=${versions.join(',') || '(nav)'} ${ok ? '✓' : '✖'}`)
    for (const ref of refs) {
      if (!approved.has(ref.split('?v=')[1])) staleRefs.push(`${page} -> ${ref}`)
    }
  }
  if (staleRefs.length) problems.push(`lapās vēl vecas /assets atsauces:\n    ${staleRefs.join('\n    ')}`)

  const sw = await (await fetch(`${BASE}/sw.js`, { headers: { Connection: 'close' } })).text()
  const swCache = (sw.match(/const CACHE = '([^']+)'/) ?? [])[1]
  if (!swCache) problems.push('/sw.js: CACHE vārds nav atrasts')
  else if (!swCache.startsWith(`symcad-${file}`)) problems.push(`/sw.js: kešas vārds ${swCache} nesākas ar symcad-${file}`)

  if (compare(liveVersion, file) < 0) {
    console.warn(`⚠ Dzīvā vietne vēl rāda ${liveVersion}, bet failā ir ${file} — parasti tas nozīmē, ka gaida Node restartu.`)
  }

  const highest = [file, liveVersion, known].filter(Boolean).sort(compare).at(-1)
  if (problems.length) {
    console.error(`\n✖ ${problems.join('\n✖ ')}`)
    if (compare(liveVersion, file) < 0) {
      console.error(`  Dzīvā vietne vēl rāda ${liveVersion}, failā ir ${file} — ja tikko augšupielādēji, restartē Node un palaid vēlreiz.`)
    } else {
      console.error(`  Paceļ ASSET_VERSION (views/layout.js) uz vismaz ${highest} un pārpublicē.`)
    }
    process.exitCode = 1
    return
  }

  // Only touch the committed file when the high-water mark really moved, so a plain
  // successful check leaves the working tree clean.
  if (remembered(STATE) !== highest) {
    fs.mkdirSync(path.dirname(STATE), { recursive: true })
    fs.writeFileSync(STATE, `${JSON.stringify({ highest, updatedAt: new Date().toISOString() }, null, 2)}\n`)
  }
  console.log(`\n✓ ASSET_VERSION ${file} ir kārtībā (augstākā lietotā: ${highest}), izlaides versija ${pkg}${SKIP_HEALTH ? ' (bez /health pārbaudes)' : ' = /health'}.`)
}

// A thrown error (a page down, a token rejected) becomes one readable line instead of a
// stack trace followed by the libuv assertion Windows prints on a dirty exit.
try {
  await main()
} catch (error) {
  const reason = error.cause?.code ? ` (${error.cause.code})` : ''
  fail(`${error.message}${reason} — ${BASE}`)
}
