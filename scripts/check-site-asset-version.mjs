#!/usr/bin/env node
/**
 * Guards the two versions the site publishes against silent drift.
 *
 *   file    - ASSET_VERSION in the deployed views/layout.js (or --file <path>)
 *   live    - the ?v= the live pages actually ask for
 *   known   - the highest value ever seen, in scripts/asset-version.json (committed, so
 *             the memory survives a wiped .tmp/ or a fresh clone)
 *   release - `version` in package.json (or --package <path>) against /health
 *
 * A deploy once took ASSET_VERSION 1.2.47 -> 1.2.38 and nobody noticed, which leaves
 * browsers on URLs they already cached. The release pair catches the other kind of
 * drift: /health reports what the running process read at startup, so a difference
 * means the Node restart is still missing or the file never reached the server.
 *
 * Fails (exit 1) when `file` went below `live` or below `known`, when any page still
 * asks for another version, or when /health disagrees with package.json. It only warns
 * when `live` lags behind (a deploy waiting for the restart, which the next run sees).
 *
 * Usage:
 *   node scripts/check-site-asset-version.mjs
 *   node scripts/check-site-asset-version.mjs --file ../site/views/layout.js --package ../site/package.json
 *   node scripts/check-site-asset-version.mjs --url http://127.0.0.1:8080
 *   node scripts/check-site-asset-version.mjs --skip-health   # site deploy not part of this release
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { assetVersion, compareVersions as compare, hasFlag, flagValue } from './site-version.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const arg = (name, fallback) => flagValue(args, name, fallback)

const BASE = arg('--url', 'https://symcad.id.lv').replace(/\/+$/, '')
const FILE = arg('--file', null)
const PACKAGE_FILE = arg('--package', null)
const SKIP_HEALTH = hasFlag(args, '--skip-health')
const STATE = path.join(ROOT, 'scripts', 'asset-version.json')
const PAGES = ['/lv/', '/lv/blog/', '/lv/tutorial/', '/lv/market/', '/admin:4590231267']

const packageVersion = (text) => {
  try {
    const { version } = JSON.parse(text)
    return typeof version === 'string' && version.trim() ? version.trim() : null
  } catch {
    return null
  }
}

async function remoteFile(remote) {
  const token = fs.readFileSync(path.join(ROOT, '.secrets', 'token.txt'), 'utf8').split('\n')[0].trim()
  const res = await fetch(`${BASE}/api/ai/file?path=${encodeURIComponent(remote)}`, {
    headers: { Authorization: `Bearer ${token}`, Connection: 'close' },
  })
  if (res.status !== 200) throw new Error(`${remote} lasīšana: HTTP ${res.status}`)
  return JSON.parse(await res.text()).content
}

// A deploy's own file when asked for it, otherwise the copy the live server serves.
const deployedFile = async (local, remote) => (local ? fs.readFileSync(path.resolve(local), 'utf8') : remoteFile(remote))

// What the process is actually running: it reads package.json once at startup, so a
// freshly uploaded package.json only shows here after a Node restart.
async function healthVersion() {
  const res = await fetch(`${BASE}/health`, { headers: { Connection: 'close' } })
  if (res.status !== 200) throw new Error(`/health: HTTP ${res.status}`)
  const body = await res.json().catch(() => ({}))
  return typeof body.version === 'string' && body.version.trim() ? body.version.trim() : null
}

// Every /assets reference a page renders, with the version it asks for.
const versionOf = (ref) => ref.split('?v=')[1]

async function assetRefs(page) {
  const res = await fetch(`${BASE}${page}`, { headers: { Connection: 'close' } })
  if (res.status !== 200) return { status: res.status, refs: [], versions: [] }
  const html = await res.text()
  const refs = [...new Set([...html.matchAll(/\/assets\/[a-z0-9/._-]+\?v=[0-9]+(?:\.[0-9]+)*/g)].map((m) => m[0]))]
  return { status: res.status, refs, versions: [...new Set(refs.map(versionOf))] }
}

const remembered = (file) => {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8')).highest
    return /^[0-9]+(?:\.[0-9]+)*$/.test(String(value)) ? String(value) : null
  } catch {
    return null
  }
}

// process.exit() with a fetch socket still open trips a libuv assertion on Windows, so
// the check only sets the exit code and lets the process end on its own.
const fail = (message) => {
  console.error(`\n✖ ${message}`)
  process.exitCode = 1
}

async function main() {
  const known = remembered(STATE)
  const file = assetVersion(await deployedFile(FILE, 'views/layout.js'))

  // Each page is fetched once: the same refs answer "which versions are live?" and
  // "does this page ask for the deployed one?".
  const pages = []
  const live = new Set()
  for (const page of PAGES) {
    const found = await assetRefs(page)
    pages.push({ page, ...found })
    for (const version of found.versions) live.add(version)
  }

  // Release pair: what the deploy carries against what Node reports.
  let packageError = null
  let healthError = null
  const pkg = await deployedFile(PACKAGE_FILE, 'package.json')
    .then(packageVersion)
    .catch((error) => { packageError = error.message; return null })
  let health
  if (!SKIP_HEALTH) health = await healthVersion().catch((error) => { healthError = error.message; return null })

  if (!file) return fail('views/layout.js: ASSET_VERSION nav atrasts.')
  if (!live.size) return fail(`${BASE}/lv/: neviens /assets/...?v= atsauce nav atrasta.`)

  console.log(`  views/layout.js : ${file}`)
  console.log(`  dzīvā vietne    : ${[...live].join(', ')}`)
  console.log(`  pēdējā lietotā  : ${known ?? '(nav reģistrēta)'}`)
  console.log(`  package.json    : ${pkg ?? packageError ?? '(versija nav atrasta)'}`)
  console.log(`  /health         : ${SKIP_HEALTH ? '(izlaists)' : health ?? healthError ?? '(versija nav atrasta)'}`)

  const problems = []
  const liveVersion = [...live].sort(compare).at(-1)

  if (live.size > 1) problems.push(`dzīvā vietne atdod vairākas versijas: ${[...live].join(', ')}`)
  if (!pkg) problems.push(`package.json: ${packageError ?? 'versija nav atrasta'}`)
  if (healthError) problems.push(`/health nav nolasāms: ${healthError}`)
  else if (!SKIP_HEALTH) {
    if (health === 'unknown') problems.push('/health atdod “unknown” — package.json serverī nav atrasts vai nav nolasāms')
    else if (!health) problems.push('/health: atbildē nav versijas lauka')
    else if (pkg && health !== pkg) problems.push(`/health atdod ${health}, bet package.json ir ${pkg} — Node vēl nav restartēts vai package.json nav augšupielādēts`)
  }
  if (known && compare(file, known) < 0) {
    problems.push(`ASSET_VERSION ${file} ir zemāks par pēdējo lietoto ${known} — versija atkāpās`)
  }
  if (compare(file, liveVersion) < 0) {
    problems.push(`ASSET_VERSION ${file} ir zemāks par dzīvajā vietnē redzamo ${liveVersion}`)
  }

  // The real question: does every page ask for the version that is deployed?
  const staleRefs = []
  for (const { page, status, refs, versions } of pages) {
    if (status !== 200) {
      console.log(`  ${page.padEnd(20)}: HTTP ${status}`)
      staleRefs.push(`${page} -> HTTP ${status}`)
      continue
    }
    const ok = refs.length > 0 && versions.every((version) => version === file)
    console.log(`  ${page.padEnd(20)}: ${refs.length} /assets atsauces, ?v=${versions.join(',') || '(nav)'} ${ok ? '✓' : '✖'}`)
    for (const ref of refs) if (versionOf(ref) !== file) staleRefs.push(`${page} -> ${ref}`)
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
    console.error(
      compare(liveVersion, file) < 0
        ? `  Dzīvā vietne vēl rāda ${liveVersion}, failā ir ${file} — ja tikko augšupielādēji, restartē Node un palaid vēlreiz.`
        : `  Paceļ ASSET_VERSION (views/layout.js) uz vismaz ${highest} un pārpublicē.`,
    )
    process.exitCode = 1
    return
  }

  // Only touch the committed file when the high-water mark really moved, so a plain
  // successful check leaves the working tree clean.
  if (known !== highest) {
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
