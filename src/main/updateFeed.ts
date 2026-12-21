/**
 * Reading the update feed.
 *
 * The check runs on shop machines where GitHub's anonymous REST API budget is
 * often already spent (a raw `http-403` that never clears) or where the API is
 * blocked by a proxy while the website still works. The `github:owner/repo`
 * feed therefore walks a small fallback chain:
 *
 *   1. the REST API (`releases/latest`), which carries exact asset URLs
 *   2. the public `releases.atom` feed, which is not rate limited
 *   3. the HTML `releases/latest` page, whose redirect tells us the tag
 *   4. the last successful release, kept in `<userData>/update-cache.json`
 *
 * The reader lives here, away from `index.ts`, so vitest can inject a fake
 * fetch and cover the chain without network access. `index.ts` supplies the
 * real fetch and the cache path derived from `app.getPath('userData')`.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { UpdateCheckSource } from '../shared/ipc'
import { RELEASE_PAGE_NOTES_FALLBACK, versionNewer, type UpdateAsset, type UpdateChannel } from '../shared/update'

/** Release facts shared by every feed source. */
export interface UpdateReleaseFields {
  latest: string
  url?: string
  notes?: string
  assets?: UpdateAsset[]
}

/** A release plus how it was found. */
export interface UpdateRelease extends UpdateReleaseFields {
  /** Which reader produced this release. */
  source: UpdateCheckSource
  /** True when the online feeds failed and the cached release was used. */
  cached?: boolean
}

/**
 * The small slice of `Response` this module needs. Declared locally so tests
 * can pass a plain object instead of building a real `Response`.
 */
export interface UpdateFeedResponse {
  ok: boolean
  status: number
  /** Final URL after redirects; the HTML fallback reads the tag from it. */
  url?: string
  text(): Promise<string>
  json(): Promise<unknown>
}

/** The fetch shape the reader accepts; `globalThis.fetch` satisfies it. */
export type UpdateFetch = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<UpdateFeedResponse>

export type UpdateReadFile = (path: string) => Promise<string>
export type UpdateWriteFile = (path: string, data: string) => Promise<void>

export interface UpdateFeedOptions {
  /** Injected network reader; defaults to the platform fetch. */
  fetch?: UpdateFetch
  /**
   * JSON cache file. Pass `null` to disable persistence (tests that only care
   * about the online chain), or a path under `app.getPath('userData')`.
   */
  cacheFile?: string | null
  /** Per-request timeout in milliseconds. */
  timeoutMs?: number
  /** Update channel: stable (newest release) or beta (newest release including pre-releases). */
  channel?: UpdateChannel
  /** Injected file reader (cache and local manifests). */
  readTextFile?: UpdateReadFile
  /** Injected file writer (cache). */
  writeTextFile?: UpdateWriteFile
}

const DEFAULT_TIMEOUT_MS = 12000
const USER_AGENT = 'SymCad-update-check'
/** GitHub serves the HTML page to browsers; the plain updater UA can get a challenge. */
const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

const defaultFetch: UpdateFetch = (url, init) => fetch(url, init)
const defaultReadFile: UpdateReadFile = (path) => readFile(path, 'utf8')
const defaultWriteFile: UpdateWriteFile = (path, data) => writeFile(path, data, 'utf8')

/**
 * Read a manifest body (`{version,url,notes}`) or a GitHub release body.
 * A GitHub release without a tag is a failed read, so the chain can move on.
 */
export function releaseFromBody(body: Record<string, unknown>, github: boolean): UpdateReleaseFields {
  const assets = Array.isArray(body.assets)
    ? body.assets
        .map((entry) => entry && typeof entry === 'object' ? entry as Record<string, unknown> : null)
        .filter((entry): entry is Record<string, unknown> => Boolean(entry))
        .map((entry) => ({
          name: String(entry.name ?? ''),
          url: String(github ? entry.browser_download_url ?? '' : entry.url ?? ''),
          size: Number(entry.size) || undefined,
        }))
        .filter((entry) => entry.name && entry.url)
    : undefined
  if (github) {
    const tag = String(body.tag_name ?? '')
    const latest = tag.replace(/^v/i, '')
    if (!latest) throw new Error('no-version')
    return {
      latest,
      url: typeof body.html_url === 'string' ? body.html_url : undefined,
      notes: typeof body.body === 'string' ? body.body.slice(0, 4000) : undefined,
      assets,
    }
  }
  const latest = String(body.version ?? body.latest ?? '')
  if (!latest) throw new Error('no-version')
  return {
    latest: latest.replace(/^v/i, ''),
    url: typeof body.url === 'string' ? body.url : typeof body.download === 'string' ? body.download : undefined,
    notes: typeof body.notes === 'string' ? body.notes.slice(0, 4000) : undefined,
    assets,
  }
}

/** The asset names every SymCad release publishes, built from its tag. */
export function githubAssetNames(version: string): string[] {
  return [
    `SymCad-${version}-win.zip`,
    `SymCad-${version}-setup-x64.exe`,
    `SymCad-${version}-portable-x64.exe`,
    `SymCad-${version}-x64.dmg`,
    `SymCad-${version}-arm64.dmg`,
    `SymCad-${version}-linux-x64-portable.tar.gz`,
    `SymCad-${version}-amd64.deb`,
    `SymCad-${version}-x86_64.AppImage`,
  ]
}

/** Standard download URLs for a release tag, used when the feed has no asset list. */
export function buildGithubAssets(repo: string, version: string): UpdateAsset[] {
  const base = `https://github.com/${repo}/releases/download/v${version}`
  return githubAssetNames(version).map((name) => ({ name, url: `${base}/${name}`, size: undefined }))
}

/**
 * The public releases atom feed is not rate limited, so it is the first
 * fallback when the REST API returns 403/429 or fails. The tag is enough to
 * rebuild the standard asset URLs.
 */
export async function readGithubAtom(
  repo: string,
  fetchImpl: UpdateFetch = defaultFetch,
  options: UpdateFeedOptions = {},
): Promise<UpdateRelease> {
  const response = await request(fetchImpl, `https://github.com/${repo}/releases.atom`, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/atom+xml' },
  }, options)
  if (!response.ok) throw new Error(`http-${response.status}`)
  const xml = await response.text()
  const entry = /<entry>([\s\S]*?)<\/entry>/.exec(xml)?.[1] ?? ''
  const links = [...entry.matchAll(/<link[^>]*href="([^"]+)"/g)].map((match) => match[1])
  const link = links.find((href) => /releases\/tag\//.test(href)) ?? links[0]
  const title = /<title>([^<]+)<\/title>/.exec(entry)?.[1]?.trim() ?? ''
  const tag = /releases\/tag\/([^"/?#]+)/.exec(link ?? '')?.[1] ?? title
  const latest = versionFromTag(tag)
  if (!latest) throw new Error('no-version')
  return {
    latest,
    url: link ?? `https://github.com/${repo}/releases`,
    notes: RELEASE_PAGE_NOTES_FALLBACK,
    assets: buildGithubAssets(repo, latest),
    source: 'github-atom',
  }
}

/**
 * Last resort before the cache: GitHub redirects `/releases/latest` to the tag
 * page, so the final URL names the newest version even when both machine feeds
 * are blocked. The HTML itself is a second source for the tag (canonical link
 * or og:url) in case a proxy hides the redirect.
 */
export async function readGithubHtml(
  repo: string,
  fetchImpl: UpdateFetch = defaultFetch,
  options: UpdateFeedOptions = {},
): Promise<UpdateRelease> {
  const response = await request(fetchImpl, `https://github.com/${repo}/releases/latest`, {
    headers: { 'User-Agent': BROWSER_USER_AGENT, Accept: 'text/html' },
  }, options)
  if (!response.ok) throw new Error(`http-${response.status}`)
  const html = await response.text()
  const tag = tagFromUrl(response.url) ?? tagFromHtml(html)
  const latest = versionFromTag(tag)
  if (!latest) throw new Error('no-version')
  return {
    latest,
    url: tag ? `https://github.com/${repo}/releases/tag/${tag}` : `https://github.com/${repo}/releases`,
    notes: RELEASE_PAGE_NOTES_FALLBACK,
    assets: buildGithubAssets(repo, latest),
    source: 'github-html',
  }
}

/** `/owner/repo/releases/tag/v1.2.3` → `v1.2.3`. */
function tagFromUrl(url: string | undefined): string | undefined {
  return /releases\/tag\/([^/?#]+)/.exec(url ?? '')?.[1]
}

/** Version number from a release tag, keeping a pre-release suffix such as `-beta.3`. */
function versionFromTag(tag: string | undefined): string {
  return tag?.match(/\d+(?:\.\d+)+(?:-[0-9A-Za-z.-]+)?/)?.[0] ?? ''
}

/** Find the newest tag in a release page without a redirect URL. */
function tagFromHtml(html: string): string | undefined {
  const patterns = [
    /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i,
    /<meta[^>]+property="og:url"[^>]+content="([^"]+)"/i,
    /releases\/tag\/([^"?#<>\s]+)/i,
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(html)
    if (!match?.[1]) continue
    const tag = tagFromUrl(match[1]) ?? match[1]
    if (/\d+(?:\.\d+)+/.test(tag)) return tag
  }
  return undefined
}

/**
 * Read the configured feed: a JSON manifest (remote URL or local file), or a
 * `github:owner/repo` release through the fallback chain above.
 */
export async function readUpdateFeed(feed: string, options: UpdateFeedOptions = {}): Promise<UpdateRelease> {
  const source = feed.trim()
  if (!source) throw new Error('no-feed')
  const target = parseFeedTarget(source)
  if (target.kind === 'github') return readGithubFeed(source, target.repo, options)
  if (target.kind === 'local') {
    const raw = await readManifestFile(target.file, options)
    let body: unknown
    try { body = JSON.parse(raw) } catch { throw new Error('invalid-json') }
    return rememberRelease(source, { ...releaseFromManifest(body), source: 'manifest' }, options)
  }
  // A manifest host that is blocked today should not hide yesterday's answer.
  // A malformed manifest is a real error (the feed itself is broken), but an
  // HTTP or network failure can fall back to the cached release.
  let response: UpdateFeedResponse
  try {
    response = await request(options.fetch ?? defaultFetch, target.endpoint, {
      headers: { Accept: 'application/vnd.github+json, application/json', 'User-Agent': USER_AGENT },
    }, options)
  } catch (error) {
    const cached = await readCachedRelease(options.cacheFile, source, options.readTextFile)
    if (cached) return cached
    throw error
  }
  if (!response.ok) {
    const cached = await readCachedRelease(options.cacheFile, source, options.readTextFile)
    if (cached) return cached
    throw new Error(`http-${response.status}`)
  }
  let body: unknown
  try { body = await response.json() } catch { throw new Error('invalid-json') }
  return rememberRelease(source, { ...releaseFromManifest(body), source: 'manifest' }, options)
}

type FeedTarget =
  | { kind: 'github'; repo: string }
  | { kind: 'local'; file: string }
  | { kind: 'remote'; endpoint: string }

function parseFeedTarget(source: string): FeedTarget {
  if (/^github:/i.test(source)) {
    const repo = source.replace(/^github:/i, '').trim()
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('invalid-feed')
    return { kind: 'github', repo }
  }
  if (/^file:\/\//i.test(source)) {
    try { return { kind: 'local', file: fileURLToPath(source) } } catch { throw new Error('invalid-feed') }
  }
  // A local path keeps the check usable on a machine that builds its own
  // installers (the manifest sits next to them in dist/).
  if (/^[a-z]:[\\/]/i.test(source) || source.startsWith('\\\\')) return { kind: 'local', file: source }
  if (!/^https?:\/\//i.test(source)) throw new Error('invalid-feed')
  return { kind: 'remote', endpoint: source }
}

async function readManifestFile(path: string, options: UpdateFeedOptions): Promise<string> {
  const readTextFile = options.readTextFile ?? defaultReadFile
  try {
    return await readTextFile(path)
  } catch {
    throw new Error('file-missing')
  }
}

function releaseFromManifest(body: unknown): UpdateReleaseFields {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid-json')
  return releaseFromBody(body as Record<string, unknown>, false)
}

/** Walk API → atom → HTML, then fall back to the last known release. */
async function readGithubFeed(feed: string, repo: string, options: UpdateFeedOptions): Promise<UpdateRelease> {
  const fetchImpl = options.fetch ?? defaultFetch
  const failures: string[] = []
  const cacheKey = options.channel === 'beta' ? `${feed}#beta` : feed
  const attempt = async (reader: () => Promise<UpdateRelease>): Promise<UpdateRelease | null> => {
    try {
      return await reader()
    } catch (error) {
      failures.push(failureCode(error))
      return null
    }
  }

  if (options.channel === 'beta') {
    const beta = await attempt(async () => {
      const response = await request(fetchImpl, `https://api.github.com/repos/${repo}/releases?per_page=10`, {
        headers: { Accept: 'application/vnd.github+json, application/json', 'User-Agent': USER_AGENT },
      }, options)
      if (!response.ok) throw new Error(`http-${response.status}`)
      let list: unknown
      try { list = await response.json() } catch { throw new Error('invalid-json') }
      if (!Array.isArray(list)) throw new Error('invalid-json')
      // GitHub orders releases by creation date, so choose the highest version.
      let best: UpdateReleaseFields | null = null
      for (const item of list) {
        if (!item || typeof item !== 'object' || (item as Record<string, unknown>).draft) continue
        try {
          const candidate = releaseFromBody(item as Record<string, unknown>, true)
          if (!best || versionNewer(candidate.latest, best.latest)) best = candidate
        } catch { /* skip rows without a version tag */ }
      }
      if (!best) throw new Error('no-version')
      return { ...best, source: 'github-api' as const }
    })
    if (beta) return rememberRelease(cacheKey, beta, options)
  } else {
    const api = await attempt(async () => {
      const response = await request(fetchImpl, `https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json, application/json', 'User-Agent': USER_AGENT },
      }, options)
      if (!response.ok) throw new Error(`http-${response.status}`)
      let body: unknown
      try { body = await response.json() } catch { throw new Error('invalid-json') }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid-json')
      const release = releaseFromBody(body as Record<string, unknown>, true)
      return { ...release, source: 'github-api' as const }
    })
    if (api) return rememberRelease(cacheKey, api, options)
  }

  const atom = await attempt(() => readGithubAtom(repo, fetchImpl, options))
  if (atom) return rememberRelease(cacheKey, atom, options)

  const html = await attempt(() => readGithubHtml(repo, fetchImpl, options))
  if (html) return rememberRelease(cacheKey, html, options)

  const cached = await readCachedRelease(options.cacheFile, cacheKey, options.readTextFile)
  if (cached) return cached

  // Every online path failed and there is nothing to fall back on. Rate limits
  // and network failures get the friendly `timeout` wording instead of a raw
  // `http-403` that would look like a permanent server error to the user.
  throw new Error(feedFailure(failures))
}

/** Map a single failed attempt to a short stable code. */
function failureCode(error: unknown): string {
  const message = String((error as Error)?.message ?? error).slice(0, 160)
  const name = (error as Error)?.name
  if (name === 'AbortError' || name === 'TimeoutError' || /abort/i.test(message)) return 'timeout'
  return message || 'invalid-feed'
}

/** Pick the error the UI should show when no source produced a release. */
function feedFailure(failures: string[]): string {
  if (failures.some((code) => code === 'timeout' || /fetch failed|network|EAI_AGAIN|ENOTFOUND|ECONNRESET|ECONNREFUSED|ENETUNREACH/i.test(code))) return 'timeout'
  // A 403/429 is the anonymous rate limit: never surface it as a permanent error.
  if (failures.some((code) => code === 'http-403' || code === 'http-429')) return 'timeout'
  const httpError = failures.find((code) => /^http-\d{3}$/.test(code))
  if (httpError) return httpError
  if (failures.some((code) => code === 'no-version' || code === 'invalid-json')) return 'invalid-json'
  return 'invalid-feed'
}

async function request(
  fetchImpl: UpdateFetch,
  url: string,
  init: { headers?: Record<string, string> },
  options: UpdateFeedOptions,
): Promise<UpdateFeedResponse> {
  try {
    return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS) })
  } catch (error) {
    throw new Error(failureCode(error))
  }
}

// ---------------------------------------------------------------------------
// Last-known-good cache
// ---------------------------------------------------------------------------

interface UpdateCacheEntry {
  feed: string
  savedAt: number
  release: UpdateReleaseFields
}

/** Store a successful read, so an offline/rate-limited check can still answer. */
async function rememberRelease(feed: string, release: UpdateRelease, options: UpdateFeedOptions): Promise<UpdateRelease> {
  if (!release.cached) await writeCachedRelease(options.cacheFile, feed, release, options.writeTextFile)
  return release
}

/**
 * Persist the last successful release. Best effort by design: a read-only or
 * vanished profile folder must never break the update check.
 */
export async function writeCachedRelease(
  cacheFile: string | null | undefined,
  feed: string,
  release: UpdateReleaseFields,
  writeTextFile: UpdateWriteFile = defaultWriteFile,
): Promise<void> {
  if (!cacheFile) return
  try {
    await mkdir(dirname(cacheFile), { recursive: true })
    const entry: UpdateCacheEntry = {
      feed,
      savedAt: Date.now(),
      release: { latest: release.latest, url: release.url, notes: release.notes, assets: release.assets },
    }
    await writeTextFile(cacheFile, JSON.stringify(entry, null, 2))
  } catch {
    // The cache is an optimisation; losing it only costs one extra retry later.
  }
}

/**
 * Read the cached release for this exact feed. A cache from another feed (the
 * user pasted a different manifest) is ignored so stale data cannot answer a
 * question about a different repository.
 */
export async function readCachedRelease(
  cacheFile: string | null | undefined,
  feed: string,
  readTextFile: UpdateReadFile = defaultReadFile,
): Promise<UpdateRelease | null> {
  if (!cacheFile) return null
  try {
    const raw = await readTextFile(cacheFile)
    const entry = JSON.parse(raw) as UpdateCacheEntry
    if (!entry || typeof entry !== 'object' || entry.feed !== feed) return null
    const release = entry.release
    if (!release || typeof release !== 'object' || typeof release.latest !== 'string' || !release.latest) return null
    return {
      latest: release.latest,
      url: typeof release.url === 'string' ? release.url : undefined,
      notes: typeof release.notes === 'string' ? release.notes : undefined,
      assets: cachedAssets(release.assets),
      source: 'cache',
      cached: true,
    }
  } catch {
    return null
  }
}

function cachedAssets(assets: unknown): UpdateAsset[] | undefined {
  if (!Array.isArray(assets)) return undefined
  return assets
    .map((entry) => entry && typeof entry === 'object' ? entry as Record<string, unknown> : null)
    .filter((entry): entry is Record<string, unknown> => Boolean(entry))
    .map((entry) => ({ name: String(entry.name ?? ''), url: String(entry.url ?? ''), size: Number(entry.size) || undefined }))
    .filter((entry) => entry.name && entry.url)
}
