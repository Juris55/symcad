#!/usr/bin/env node
/**
 * Submits every sitemap URL to IndexNow (Bing, Yandex and the other engines that share it).
 * Google does not take part in IndexNow, so Search Console still does that job.
 *
 * IndexNow needs two things:
 *   key      a 32-character hex string that identifies the site
 *   key file the same string served as text at KEY_LOCATION on the site
 *
 * The key file is served from the site root by server.js (`lib/indexnow.js`). It has to be
 * there: the engine compares keyLocation with the host it verified, and a key under
 * /assets/ answers 422 InvalidRequestParameters. /uploads/ would not work either, because
 * robots.txt disallows it.
 *
 * Usage:
 *   node scripts/submit-indexnow.mjs                 # every URL in the sitemap
 *   node scripts/submit-indexnow.mjs --dry           # show what would be sent
 *   node scripts/submit-indexnow.mjs --limit 50      # a small batch
 *   node scripts/submit-indexnow.mjs --url http://127.0.0.1:8080   # local site
 *
 * Fails (exit 1) when the key file is not reachable or an engine rejects a batch.
 */
import { flagValue, hasFlag } from './site-version.mjs'
import { readSitemapXml } from './sitemap-read.mjs'

const args = process.argv.slice(2)
const BASE = flagValue(args, '--url', 'https://symcad.id.lv').replace(/\/+$/, '')
const SITEMAP_PATH = flagValue(args, '--sitemap', '/sitemap.xml')
const LIMIT = Math.max(0, Number(flagValue(args, '--limit', '0')) || 0)
const BATCH = Math.min(10000, Math.max(1, Number(flagValue(args, '--batch', '100')) || 100))
const DRY = hasFlag(args, '--dry')

// Changing the key means uploading a new key file with the same name pattern below.
const KEY = '4e8c52e7bd1096bbf8f67a45356f2f98'
const KEY_LOCATION = `${BASE}/${KEY}.txt`
const ENDPOINT = 'https://api.indexnow.org/indexnow'

const fail = (message) => {
  console.error(`\n✖ ${message}`)
  process.exitCode = 1
}

async function main() {
  const host = new URL(BASE).host

  const keyRes = await fetch(KEY_LOCATION, { headers: { Connection: 'close' } })
  const keyBody = keyRes.status === 200 ? (await keyRes.text()).trim() : ''
  console.log(`  atslēga         : ${KEY}`)
  console.log(`  atslēgas fails  : ${KEY_LOCATION} — HTTP ${keyRes.status}`)
  if (keyBody !== KEY) {
    return fail(
      `atslēgas fails neatgriež pašu atslēgu (${keyBody ? `atbilde: "${keyBody.slice(0, 40)}"` : 'tukšs'}).\n` +
      `  Pārliecinies, ka serveris ir restartēts (maršruts /${KEY}.txt ir server.js) un palaid vēlreiz.`,
    )
  }

  // The site publishes an index; the reader merges its children into one URL list.
  const sitemap = await readSitemapXml(BASE, SITEMAP_PATH)
  const all = [...sitemap.xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => match[1].replaceAll('&amp;', '&'))
    .filter((url) => {
      try { return new URL(url).host === host } catch { return false }
    })
  const urls = LIMIT ? all.slice(0, LIMIT) : all
  console.log(`  sitemap         : ${all.length} URL${sitemap.children.length ? ` pa ${sitemap.children.length} bērnu failiem` : ''}${LIMIT ? ` (sūta ${urls.length})` : ''}`)
  if (!urls.length) return fail(`${BASE}${SITEMAP_PATH}: neviena šī domēna URL`)

  if (DRY) {
    console.log(`\n✓ (--dry) nosūtītu ${urls.length} URL ${Math.ceil(urls.length / BATCH)} pakešu pa ${BATCH}.`)
    return
  }

  let failed = 0
  for (let index = 0; index < urls.length; index += BATCH) {
    const urlList = urls.slice(index, index + BATCH)
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', Connection: 'close' },
      body: JSON.stringify({ host, key: KEY, keyLocation: KEY_LOCATION, urlList }),
    })
    const ok = res.status === 200 || res.status === 202
    if (!ok) failed += 1
    console.log(`  pakete ${String(index / BATCH + 1).padStart(2)}  : ${urlList.length} URL -> HTTP ${res.status}${ok ? '' : ' (noraidīta)'}`)
  }

  if (failed) return fail(`${failed} paketes noraidītas (skat. statusus augstāk)`)
  console.log(`\n✓ ${urls.length} URL iesniegti IndexNow (${Math.ceil(urls.length / BATCH)} paketes).`)
}

try {
  await main()
} catch (error) {
  fail(`${error.message}${error.cause?.code ? ` (${error.cause.code})` : ''} — ${BASE}`)
}
