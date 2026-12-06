#!/usr/bin/env node
/**
 * Raises ASSET_VERSION in one place — views/layout.js — and uploads that file.
 * Every /assets URL in the site and the panel, plus the service worker cache name,
 * follow this constant, so one bump is all a release needs.
 *
 * After it runs, restart Node and prove the result with:
 *   npm run check:site-version
 *
 * Usage:
 *   node scripts/bump-site-asset-version.mjs              # 1.2.48 -> 1.2.49
 *   node scripts/bump-site-asset-version.mjs --to 1.3.0
 *   node scripts/bump-site-asset-version.mjs --dry-run
 *   node scripts/bump-site-asset-version.mjs --file ../site/views/layout.js --no-upload
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const has = (name) => args.includes(name)
const arg = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

const BASE = arg('--url', 'https://symcad.id.lv').replace(/\/+$/, '')
const FILE = arg('--file', null)
const REMOTE = 'views/layout.js'
const TO = arg('--to', null)
const DRY = has('--dry-run')
const UPLOAD = !has('--no-upload') && !FILE

const LINE = /export const ASSET_VERSION = '([0-9]+(?:\.[0-9]+)*)'/
const compare = (a, b) => {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0)
    if (diff) return diff
  }
  return 0
}
const nextPatch = (version) => {
  const parts = version.split('.').map(Number)
  parts[parts.length - 1] += 1
  return parts.join('.')
}

async function readSource() {
  if (FILE) {
    const full = path.resolve(FILE)
    return { content: fs.readFileSync(full, 'utf8'), write: (text) => fs.writeFileSync(full, text), where: full }
  }
  const token = fs.readFileSync(path.join(ROOT, '.secrets', 'token.txt'), 'utf8').split('\n')[0].trim()
  const res = await fetch(`${BASE}/api/ai/file?path=${encodeURIComponent(REMOTE)}`, {
    headers: { Authorization: `Bearer ${token}`, Connection: 'close' },
  })
  if (res.status !== 200) throw new Error(`${REMOTE} lasīšana: HTTP ${res.status}`)
  const content = JSON.parse(await res.text()).content
  const write = async (text) => {
    if (!UPLOAD) return
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const put = await fetch(`${BASE}/api/ai/file`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Connection: 'close' },
        body: JSON.stringify({ path: REMOTE, content: text }),
      })
      if (put.status === 200) return
      if (attempt === 5) throw new Error(`${REMOTE} augšupielāde: HTTP ${put.status}`)
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
  }
  return { content, write, where: REMOTE }
}

// process.exit() with a fetch socket still open trips a libuv assertion on Windows,
// so failures only set the exit code and the process ends on its own.
const fail = (message) => {
  console.error(`✖ ${message}`)
  process.exitCode = 1
}

async function main() {
  const source = await readSource()
  const current = (source.content.match(LINE) ?? [])[1]
  if (!current) return fail('views/layout.js: ASSET_VERSION nav atrasts.')

  const target = TO ?? nextPatch(current)
  if (compare(target, current) <= 0) {
    return fail(`--to ${target} nav augstāks par pašreizējo ${current}. Versiju drīkst tikai celt.`)
  }

  const hardcoded = [...source.content.matchAll(/\?v=[0-9]/g)].length
  console.log(`  avots           : ${source.where}`)
  console.log(`  pašreizējā      : ${current}`)
  console.log(`  jaunā           : ${target}`)
  if (hardcoded) console.warn(`⚠ Failā vēl ir ${hardcoded} cietas "?v=<skaitlis>" atsauces — tām jānāk no ASSET_VERSION.`)

  if (DRY) {
    console.log('\n(--dry-run) Nekas netika rakstīts.')
    return
  }

  await source.write(source.content.replace(LINE, `export const ASSET_VERSION = '${target}'`))
  console.log(`\n✓ ASSET_VERSION pacelts uz ${target} (${source.where}).`)
  console.log('  Turpmākie soļi:')
  console.log('   1) restartē Node (views/layout.js ielādējas tikai startā)')
  console.log('   2) npm run check:site-version   — pārbauda visas /assets atsauces vietnē un panelī')
}

await main()
