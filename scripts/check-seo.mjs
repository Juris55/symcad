#!/usr/bin/env node
/**
 * Crawls every URL in the sitemap and reports what Google would see.
 *
 * For each <loc> it records the HTTP status, the canonical link, the robots meta and the
 * title/description, and it checks the sitemap's own hreflang blocks. Then it answers the
 * questions that keep coming back in Search Console:
 *
 *   status     every sitemap URL must answer 200 directly (no 301, no 404)
 *   canonical  must point at the page itself
 *   noindex    a page listed in the sitemap must not be noindex
 *   title      every page needs one; the same title twice in one language is an error,
 *              the same title in two languages is only a warning (hreflang separates them)
 *   description  same rule as title: only repeats inside one language break indexing
 *   hreflang   every alternate must exist in the sitemap, link back, and carry x-default
 *   lastmod    only a real YYYY-MM-DD date; a date stamped on everything means it lies
 *
 * Fails (exit 1) on any of those errors. Warnings never fail the run.
 *
 * Usage:
 *   node scripts/check-seo.mjs
 *   node scripts/check-seo.mjs --url http://127.0.0.1:8080
 *   node scripts/check-seo.mjs --sitemap /sitemap.xml --limit 40      # a quick slice
 *   node scripts/check-seo.mjs --concurrency 4
 */
import { flagValue } from './site-version.mjs'
import { readSitemapXml } from './sitemap-read.mjs'

const args = process.argv.slice(2)
const BASE = flagValue(args, '--url', 'https://symcad.id.lv').replace(/\/+$/, '')
const SITEMAP_PATH = flagValue(args, '--sitemap', '/sitemap.xml')
const CONCURRENCY = Math.max(1, Number(flagValue(args, '--concurrency', '8')) || 8)
const LIMIT = Math.max(0, Number(flagValue(args, '--limit', '0')) || 0)
const TODAY = new Date().toISOString().slice(0, 10)

// Page paths start with the language, so the first segment tells the cluster apart.
const languageOf = (url) => {
  const first = new URL(url).pathname.split('/').filter(Boolean)[0] ?? ''
  return /^[a-z]{2,3}$/.test(first) ? first : ''
}
const short = (url) => {
  const { pathname, search } = new URL(url)
  return `${pathname}${search}`
}
const decode = (value) => value
  .replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>')
  .replaceAll('&quot;', '"').replaceAll('&#39;', "'")

// Attributes are read from the whole tag, not from an assumed attribute order: the panel
// reorders them and a strict pattern silently returns nothing.
const tagOf = (html, pattern) => (html.match(pattern) ?? [''])[0]
const attr = (tag, name) => decode((tag.match(new RegExp(`${name}="([^"]*)"`)) ?? [])[1] ?? '')

async function get(url) {
  const res = await fetch(url, { headers: { Connection: 'close' }, redirect: 'manual' })
  return { status: res.status, location: res.headers.get('location'), body: res.status === 200 ? await res.text() : '' }
}

// The sitemap block for one URL: its loc, lastmod and the hreflang set announced for it.
function sitemapEntries(xml) {
  const entries = []
  for (const block of xml.split('<url>').slice(1)) {
    const loc = (block.match(/<loc>([^<]+)<\/loc>/) ?? [])[1]
    if (!loc) continue
    const lastmod = (block.match(/<lastmod>([^<]+)<\/lastmod>/) ?? [])[1] ?? ''
    const alternate = [...block.matchAll(/<xhtml:link[^>]*hreflang="([^"]+)"[^>]*href="([^"]+)"/g)]
      .map((m) => ({ lang: decode(m[1]), href: decode(m[2]) }))
    entries.push({ loc: decode(loc), lastmod, alternate })
  }
  return entries
}

// Every <link rel="alternate" hreflang="…"> the page itself renders.
function pageAlternates(html) {
  return [...html.matchAll(/<link[^>]*rel="alternate"[^>]*>/g)]
    .map((match) => ({
      lang: (match[0].match(/hreflang="([^"]+)"/) ?? [])[1] ?? '',
      href: (match[0].match(/href="([^"]+)"/) ?? [])[1] ?? '',
    }))
    .filter((entry) => entry.lang && entry.href)
}

const paired = (rows, key) => {
  const seen = new Map()
  for (const row of rows) if (row[key]) seen.set(row[key], [...(seen.get(row[key]) ?? []), row.url])
  return [...seen].filter(([, urls]) => urls.length > 1)
}

// process.exit() with a fetch socket still open trips a libuv assertion on Windows, so
// the check only sets the exit code and lets the process end on its own.
const fail = (message) => {
  console.error(`\n✖ ${message}`)
  process.exitCode = 1
}

async function main() {
  // The site publishes an index; the reader merges its children into one URL list.
  const sitemap = await readSitemapXml(BASE, SITEMAP_PATH)
  const entries = sitemapEntries(sitemap.xml)
  if (!entries.length) return fail(`${BASE}${SITEMAP_PATH}: neviena <loc> nav atrasta`)

  // One index of the sitemap. Reciprocity used to scan every entry for every alternate of
  // every entry (952 × 9 × 952 lookups); now each check is a map read.
  const byLoc = new Map()
  for (const entry of entries) if (!byLoc.has(entry.loc)) byLoc.set(entry.loc, entry)
  const errors = []
  const warnings = []

  // --- sitemap itself -------------------------------------------------------------------
  const anchored = entries.filter((entry) => entry.loc.includes('#'))
  if (anchored.length) errors.push(`loc ar # enkuru: ${anchored.slice(0, 5).map((e) => short(e.loc)).join(', ')}`)

  const badDates = entries.filter((entry) => entry.lastmod && !/^\d{4}-\d{2}-\d{2}$/.test(entry.lastmod))
  if (badDates.length) errors.push(`lastmod nav YYYY-MM-DD: ${badDates.slice(0, 5).map((e) => `${short(e.loc)}=${e.lastmod}`).join(', ')}`)

  const dated = entries.filter((entry) => entry.lastmod)
  const stampedToday = dated.filter((entry) => entry.lastmod === TODAY).length
  if (dated.length && stampedToday === dated.length && dated.length > 10) {
    errors.push(`visiem ${dated.length} lastmod ir šodienas datums ${TODAY} — tas vairs nav uzticams signāls`)
  }

  const unknownTargets = []
  const missingXDefault = []
  const asymmetric = []
  const noAlternates = []
  for (const entry of entries) {
    const alternate = entry.alternate
    if (!alternate.length) {
      noAlternates.push(entry.loc)
      continue
    }
    if (!alternate.some((alt) => alt.lang === 'x-default')) missingXDefault.push(short(entry.loc))
    if (!alternate.some((alt) => alt.href === entry.loc)) asymmetric.push(`${short(entry.loc)}: nav pašatsauces hreflang`)
    // Reciprocity: whoever I point at must point back at me.
    for (const alt of alternate) {
      if (alt.lang === 'x-default' || alt.href === entry.loc) continue
      const target = byLoc.get(alt.href)
      if (!target) {
        unknownTargets.push(`${short(entry.loc)} -> ${short(alt.href)}`)
        continue
      }
      if (!target.alternate.some((back) => back.href === entry.loc)) {
        asymmetric.push(`${short(entry.loc)} -> ${short(alt.href)}: otra puse neatbalsta`)
      }
    }
  }
  if (noAlternates.length) {
    warnings.push(`${noAlternates.length} URL bez hreflang: ${noAlternates.slice(0, 5).map(short).join(', ')}`)
  }
  // x-default is announced by the pages themselves; the sitemap copy of the cluster is a
  // duplicate of that, so a missing one there is worth fixing but never breaks indexing.
  if (missingXDefault.length) warnings.push(`sitemapā nav x-default: ${missingXDefault.length} URL (lapās tas ir)`)
  if (unknownTargets.length) errors.push(`hreflang uz URL, kas nav sitemapā: ${unknownTargets.slice(0, 5).join(', ')}`)
  if (asymmetric.length) errors.push(`hreflang nav abpusējs: ${asymmetric.slice(0, 5).join(', ')}`)

  // --- every page -----------------------------------------------------------------------
  const targets = LIMIT ? entries.slice(0, LIMIT) : entries
  const rows = []
  const failures = []
  let next = 0
  const worker = async () => {
    while (next < targets.length) {
      const entry = targets[next]
      next += 1
      let page
      try {
        page = await get(entry.loc)
      } catch (error) {
        failures.push(`${short(entry.loc)}: ${error.cause?.code ?? error.message}`)
        continue
      }
      if (page.status !== 200) {
        failures.push(`${short(entry.loc)}: HTTP ${page.status}${page.location ? ` -> ${short(page.location)}` : ''}`)
        continue
      }
      const html = page.body
      rows.push({
        url: entry.loc,
        lang: languageOf(entry.loc),
        canonical: attr(tagOf(html, /<link[^>]*rel="canonical"[^>]*>/), 'href'),
        robots: attr(tagOf(html, /<meta[^>]*name="robots"[^>]*>/), 'content'),
        title: decode(tagOf(html, /<title>[^<]*<\/title>/).slice(7, -8)),
        description: attr(tagOf(html, /<meta[^>]*name="description"[^>]*>/), 'content'),
        alternates: pageAlternates(html),
      })
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))

  const wrongCanonical = rows.filter((row) => row.canonical !== row.url)
  const noIndex = rows.filter((row) => /noindex/i.test(row.robots))
  const noTitle = rows.filter((row) => !row.title)
  const noDescription = rows.filter((row) => !row.description)

  if (wrongCanonical.length) {
    errors.push(`canonical nav uz sevi: ${wrongCanonical.slice(0, 5).map((r) => `${short(r.url)} -> ${short(r.canonical || '(nav)')}`).join(', ')}`)
  }
  if (noIndex.length) errors.push(`sitemapā iekļautas noindex lapas: ${noIndex.slice(0, 5).map((r) => short(r.url)).join(', ')}`)
  if (noTitle.length) errors.push(`bez <title>: ${noTitle.slice(0, 5).map((r) => short(r.url)).join(', ')}`)
  if (noDescription.length) warnings.push(`bez meta description: ${noDescription.length}`)

  // Duplicates: inside one language they compete for the same queries; across languages
  // hreflang already tells Google which page belongs to whom.
  const duplicateTitles = paired(rows, 'title')
  const duplicateDescriptions = paired(rows, 'description')
  // Only a repeat inside one language costs indexation; across languages hreflang decides.
  const inOneLanguage = (groups) => groups.filter(([, urls]) => new Set(urls.map(languageOf)).size < urls.length)
  const listGroups = (groups) => groups.slice(0, 5).map(([value, urls]) => `"${value.slice(0, 60)}" — ${urls.slice(0, 3).map(short).join(', ')}`).join('\n    ')
  const titleRepeats = inOneLanguage(duplicateTitles)
  const descriptionRepeats = inOneLanguage(duplicateDescriptions)
  if (titleRepeats.length) errors.push(`dublēti <title> vienā valodā (${titleRepeats.length} grupas):\n    ${listGroups(titleRepeats)}`)
  if (descriptionRepeats.length) errors.push(`dublēti description vienā valodā (${descriptionRepeats.length} grupas):\n    ${listGroups(descriptionRepeats)}`)
  if (duplicateTitles.length - titleRepeats.length) {
    warnings.push(`${duplicateTitles.length - titleRepeats.length} dublētu <title> grupas starp valodām (hreflang tās šķir)`)
  }
  if (duplicateDescriptions.length - descriptionRepeats.length) {
    warnings.push(`${duplicateDescriptions.length - descriptionRepeats.length} dublētu description grupas starp valodām`)
  }

  // Every page that lists alternates must say which one is the fallback.
  const pageMissingXDefault = rows.filter((row) => row.alternates.length && !row.alternates.some((alt) => alt.lang === 'x-default'))
  const pageMissingSelf = rows.filter((row) => row.alternates.length && !row.alternates.some((alt) => alt.href === row.url))
  if (pageMissingXDefault.length) errors.push(`lapā nav x-default hreflang: ${pageMissingXDefault.slice(0, 5).map((r) => short(r.url)).join(', ')}`)
  if (pageMissingSelf.length) errors.push(`lapā nav pašatsauces hreflang: ${pageMissingSelf.slice(0, 5).map((r) => short(r.url)).join(', ')}`)

  // --- report ---------------------------------------------------------------------------
  console.log(`  bāze            : ${BASE}`)
  console.log(`  sitemap         : ${entries.length} URL${sitemap.children.length ? ` pa ${sitemap.children.length} bērnu failiem` : ''}${LIMIT ? ` (pārbaudīti ${targets.length})` : ''}`)
  console.log(`  ar lastmod      : ${dated.length}${dated.length ? ` (${[...new Set(dated.map((e) => e.lastmod))].join(', ')})` : ''}`)
  console.log(`  atbildes        : ${rows.length} ar 200, ${failures.length} ar citu statusu`)
  console.log(`  canonical       : ${rows.length - wrongCanonical.length} uz sevi`)
  console.log(`  hreflang        : ${entries.filter((e) => e.alternate.length).length} ar alternatīvām${missingXDefault.length ? `, ${missingXDefault.length} bez x-default` : ', ar x-default'}`)
  console.log(`  unikāli         : ${new Set(rows.map((r) => r.title)).size} title, ${new Set(rows.map((r) => r.description)).size} description`)

  for (const line of warnings) console.warn(`⚠ ${line}`)
  if (failures.length) {
    errors.unshift(`${failures.length} URL neatbildēja ar 200:\n    ${failures.slice(0, 10).join('\n    ')}${failures.length > 10 ? `\n    … vēl ${failures.length - 10}` : ''}`)
  }
  if (errors.length) {
    console.error(`\n✖ ${errors.join('\n✖ ')}`)
    process.exitCode = 1
    return
  }

  console.log(`\n✓ ${rows.length} URL kārtībā: visi 200, canonical uz sevi, nav noindex, title un description unikāli savā valodā, hreflang abpusējs.`)
}

try {
  await main()
} catch (error) {
  const reason = error.cause?.code ? ` (${error.cause.code})` : ''
  fail(`${error.message}${reason} — ${BASE}`)
}
