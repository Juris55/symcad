import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildGithubAssets,
  githubAssetNames,
  readCachedRelease,
  readGithubAtom,
  readGithubHtml,
  readUpdateFeed,
  releaseFromBody,
  writeCachedRelease,
  type UpdateFeedResponse,
  type UpdateFetch,
} from '../src/main/updateFeed'

const REPO = 'Juris55/symcad-downloads'
const FEED = `github:${REPO}`
const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`
const ATOM_URL = `https://github.com/${REPO}/releases.atom`
const HTML_URL = `https://github.com/${REPO}/releases/latest`

/** A `Response`-shaped object the fake fetch can return without real IO. */
function jsonResponse(body: unknown, status = 200, url = ''): UpdateFeedResponse {
  return {
    ok: status >= 200 && status < 300,
    status,
    url,
    text: async () => JSON.stringify(body),
    json: async () => body,
  }
}

function textResponse(body: string, status = 200, url = ''): UpdateFeedResponse {
  return { ok: status >= 200 && status < 300, status, url, text: async () => body, json: async () => JSON.parse(body) }
}

/** Answers requests in order and records the URLs, so the chain is visible. */
function scriptedFetch(handlers: Array<(url: string) => UpdateFeedResponse | Promise<UpdateFeedResponse>>): {
  fetch: UpdateFetch
  calls: string[]
} {
  const calls: string[] = []
  let cursor = 0
  const fetchImpl: UpdateFetch = async (url) => {
    calls.push(url)
    const handler = handlers[cursor]
    cursor += 1
    if (!handler) throw new Error(`unexpected fetch: ${url}`)
    return handler(url)
  }
  return { fetch: fetchImpl, calls }
}

function atomFeed(version: string, repo = REPO): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <id>tag:github.com,2008:/${repo}/releases</id>
  <title>Release notes from symcad-downloads</title>
  <entry>
    <id>tag:github.com,2008:Repository/1/v${version}</id>
    <link rel="alternate" type="text/html" href="https://github.com/${repo}/releases/tag/v${version}"/>
    <title>v${version}</title>
  </entry>
</feed>`
}

function releasePage(version: string, repo = REPO): string {
  return `<!DOCTYPE html><html><head>
  <link rel="canonical" href="https://github.com/${repo}/releases/tag/v${version}">
  <meta property="og:url" content="https://github.com/${repo}/releases/tag/v${version}">
  </head><body><h1>v${version}</h1></body></html>`
}

function apiRelease(version: string): Record<string, unknown> {
  return {
    tag_name: `v${version}`,
    html_url: `https://github.com/${REPO}/releases/tag/v${version}`,
    body: 'Fixes and a faster update check.',
    assets: [
      { name: `SymCad-${version}-win.zip`, browser_download_url: `https://github.com/${REPO}/releases/download/v${version}/SymCad-${version}-win.zip`, size: 100 },
    ],
  }
}

let tempDir: string
let cacheCounter = 0

beforeAll(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'symcad-update-feed-'))
})

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true })
})

/** A fresh cache path per test, so cases cannot leak into each other. */
function cachePath(): string {
  cacheCounter += 1
  return join(tempDir, `update-cache-${cacheCounter}.json`)
}

describe('releaseFromBody', () => {
  it('reads the GitHub release shape', () => {
    const release = releaseFromBody(apiRelease('0.14.0'), true)
    expect(release.latest).toBe('0.14.0')
    expect(release.notes).toContain('faster update check')
    expect(release.assets?.[0]?.url).toContain('/releases/download/v0.14.0/')
  })

  it('reads the manifest shape and rejects a body without a version', () => {
    expect(releaseFromBody({ version: 'v0.14.1', url: 'https://example.test' }, false).latest).toBe('0.14.1')
    expect(() => releaseFromBody({ url: 'https://example.test' }, false)).toThrow('no-version')
    expect(() => releaseFromBody({}, true)).toThrow('no-version')
  })
})

describe('github fallback chain', () => {
  it('uses the REST API when it answers', async () => {
    const { fetch, calls } = scriptedFetch([() => jsonResponse(apiRelease('0.14.0'))])
    const release = await readUpdateFeed(FEED, { fetch, cacheFile: null })
    expect(release.source).toBe('github-api')
    expect(release.cached).toBeUndefined()
    expect(release.latest).toBe('0.14.0')
    expect(release.notes).toBe('Fixes and a faster update check.')
    expect(release.assets?.map((asset) => asset.name)).toContain('SymCad-0.14.0-win.zip')
    expect(calls).toEqual([API_URL])
  })

  it('beta channel picks the highest version and ignores drafts', async () => {
    const { fetch, calls } = scriptedFetch([
      () => jsonResponse([
        { tag_name: 'v0.13.0', assets: [] },
        { tag_name: 'v0.14.0-beta.2', assets: [] },
        { tag_name: 'v0.14.0-beta.10', assets: [] },
        { tag_name: 'v0.15.0-beta.1', draft: true, assets: [] },
      ]),
    ])
    const release = await readUpdateFeed(FEED, { channel: 'beta', fetch, cacheFile: null })
    expect(release.latest).toBe('0.14.0-beta.10')
    expect(release.source).toBe('github-api')
    expect(calls).toEqual([`https://api.github.com/repos/${REPO}/releases?per_page=10`])
  })

  it('beta channel falls back to releases.atom without asking the stable-only endpoint', async () => {
    const { fetch, calls } = scriptedFetch([
      () => jsonResponse({ message: 'rate limited' }, 403),
      () => textResponse(atomFeed('0.14.0-beta.3')),
    ])
    const release = await readUpdateFeed(FEED, { channel: 'beta', fetch, cacheFile: null })
    expect(release.latest).toBe('0.14.0-beta.3')
    expect(release.source).toBe('github-atom')
    expect(calls).toEqual([`https://api.github.com/repos/${REPO}/releases?per_page=10`, ATOM_URL])
  })

  it('falls back to releases.atom when the API is rate limited', async () => {
    const { fetch, calls } = scriptedFetch([
      () => jsonResponse({ message: 'API rate limit exceeded' }, 403),
      () => textResponse(atomFeed('0.14.0')),
    ])
    const release = await readUpdateFeed(FEED, { fetch, cacheFile: null })
    expect(release.source).toBe('github-atom')
    expect(release.latest).toBe('0.14.0')
    expect(release.url).toContain('/releases/tag/v0.14.0')
    expect(release.assets).toHaveLength(8)
    expect(release.assets?.[0]).toMatchObject({
      name: 'SymCad-0.14.0-win.zip',
      url: `https://github.com/${REPO}/releases/download/v0.14.0/SymCad-0.14.0-win.zip`,
    })
    expect(calls).toEqual([API_URL, ATOM_URL])
  })

  it('falls back to the HTML release page when the API and the atom feed fail', async () => {
    const { fetch, calls } = scriptedFetch([
      () => jsonResponse({ message: 'rate limited' }, 403),
      () => textResponse('upstream error', 403),
      () => textResponse(releasePage('0.14.1'), 200, `https://github.com/${REPO}/releases/tag/v0.14.1`),
    ])
    const release = await readUpdateFeed(FEED, { fetch, cacheFile: null })
    expect(release.source).toBe('github-html')
    expect(release.latest).toBe('0.14.1')
    expect(release.url).toBe(`https://github.com/${REPO}/releases/tag/v0.14.1`)
    expect(release.assets).toHaveLength(8)
    expect(release.assets?.[0]?.url).toBe(`https://github.com/${REPO}/releases/download/v0.14.1/SymCad-0.14.1-win.zip`)
    expect(calls).toEqual([API_URL, ATOM_URL, HTML_URL])
  })

  it('reads the tag from the HTML when the redirect URL is hidden', async () => {
    const { fetch } = scriptedFetch([
      () => jsonResponse({ message: 'rate limited' }, 403),
      () => jsonResponse({ message: 'rate limited' }, 429),
      () => textResponse(releasePage('0.15.2')),
    ])
    const release = await readUpdateFeed(FEED, { fetch, cacheFile: null })
    expect(release.source).toBe('github-html')
    expect(release.latest).toBe('0.15.2')
  })

  it('throws a friendly error instead of a raw http-403 when nothing answers', async () => {
    const { fetch } = scriptedFetch([
      () => jsonResponse({ message: 'rate limited' }, 403),
      () => textResponse('forbidden', 403),
      () => textResponse('forbidden', 403),
    ])
    await expect(readUpdateFeed(FEED, { fetch, cacheFile: null })).rejects.toThrow('timeout')
  })

  it('treats a network failure as offline, not as a crash', async () => {
    const fetchImpl: UpdateFetch = async () => { throw new TypeError('fetch failed') }
    await expect(readUpdateFeed(FEED, { fetch: fetchImpl, cacheFile: null })).rejects.toThrow('timeout')
  })

  it('keeps a real non-rate-limit status readable', async () => {
    const { fetch } = scriptedFetch([
      () => jsonResponse({ message: 'Not Found' }, 404),
      () => textResponse('Not Found', 404),
      () => textResponse('Not Found', 404),
    ])
    await expect(readUpdateFeed(FEED, { fetch, cacheFile: null })).rejects.toThrow('http-404')
  })
})

describe('atom and HTML parsing', () => {
  it('parses the first entry of the atom feed directly', async () => {
    const { fetch } = scriptedFetch([() => textResponse(atomFeed('0.16.0'))])
    const release = await readGithubAtom(REPO, fetch)
    expect(release.latest).toBe('0.16.0')
    expect(release.source).toBe('github-atom')
  })

  it('falls back to the atom title when the entry link has no tag', async () => {
    const xml = `<feed><entry><link rel="alternate" href="https://github.com/${REPO}/releases"/><title>SymCad v0.16.1</title></entry></feed>`
    const { fetch } = scriptedFetch([() => textResponse(xml)])
    expect((await readGithubAtom(REPO, fetch)).latest).toBe('0.16.1')
  })

  it('parses the tag from the HTML canonical link directly', async () => {
    const { fetch } = scriptedFetch([() => textResponse(releasePage('0.17.0'))])
    const release = await readGithubHtml(REPO, fetch)
    expect(release.latest).toBe('0.17.0')
    expect(release.source).toBe('github-html')
    expect(release.assets?.map((asset) => asset.name)).toEqual(githubAssetNames('0.17.0'))
  })

  it('rejects an HTML page without a release tag', async () => {
    const { fetch } = scriptedFetch([() => textResponse('<html><head><title>Sign in</title></head></html>', 200, 'https://github.com/login')])
    await expect(readGithubHtml(REPO, fetch)).rejects.toThrow('no-version')
  })

  it('builds the standard asset URLs for a version', () => {
    const assets = buildGithubAssets(REPO, '0.18.0')
    expect(assets).toHaveLength(8)
    expect(assets[2]).toEqual({
      name: 'SymCad-0.18.0-portable-x64.exe',
      url: `https://github.com/${REPO}/releases/download/v0.18.0/SymCad-0.18.0-portable-x64.exe`,
      size: undefined,
    })
  })
})

describe('last-known-good cache', () => {
  it('writes and reads the cached release for the same feed only', async () => {
    const file = cachePath()
    await writeCachedRelease(file, FEED, {
      latest: '0.14.0',
      url: `https://github.com/${REPO}/releases/tag/v0.14.0`,
      notes: 'cached notes',
      assets: [{ name: 'SymCad-0.14.0-win.zip', url: `https://github.com/${REPO}/releases/download/v0.14.0/SymCad-0.14.0-win.zip` }],
    })
    const cached = await readCachedRelease(file, FEED)
    expect(cached).toMatchObject({ latest: '0.14.0', source: 'cache', cached: true, notes: 'cached notes' })
    expect(cached?.assets?.[0]?.name).toBe('SymCad-0.14.0-win.zip')
    await expect(readCachedRelease(file, 'github:someone/else')).resolves.toBeNull()
    await expect(readCachedRelease(join(tempDir, 'missing.json'), FEED)).resolves.toBeNull()
  })

  it('answers with the cached release when every online source fails', async () => {
    const file = cachePath()
    await writeCachedRelease(file, FEED, {
      latest: '0.14.0',
      url: `https://github.com/${REPO}/releases/tag/v0.14.0`,
      notes: 'last known good',
      assets: [{ name: 'SymCad-0.14.0-win.zip', url: `https://github.com/${REPO}/releases/download/v0.14.0/SymCad-0.14.0-win.zip` }],
    })
    const { fetch, calls } = scriptedFetch([
      () => jsonResponse({ message: 'rate limited' }, 403),
      () => textResponse('forbidden', 403),
      () => textResponse('forbidden', 403),
    ])
    const release = await readUpdateFeed(FEED, { fetch, cacheFile: file })
    expect(release).toMatchObject({ latest: '0.14.0', source: 'cache', cached: true })
    expect(release.assets?.[0]?.url).toContain('/releases/download/v0.14.0/')
    expect(calls).toEqual([API_URL, ATOM_URL, HTML_URL])
  })

  it('stores a successful online read for the next offline check', async () => {
    const file = cachePath()
    const online = scriptedFetch([() => jsonResponse(apiRelease('0.15.0'))])
    await readUpdateFeed(FEED, { fetch: online.fetch, cacheFile: file })
    const offline: UpdateFetch = async () => { throw new TypeError('fetch failed') }
    const release = await readUpdateFeed(FEED, { fetch: offline, cacheFile: file })
    expect(release).toMatchObject({ latest: '0.15.0', source: 'cache', cached: true })
  })

  it('does not use a cache written for a different feed', async () => {
    const file = cachePath()
    await writeCachedRelease(file, 'github:someone/else', { latest: '9.9.9' })
    const fetchImpl: UpdateFetch = async () => { throw new TypeError('fetch failed') }
    await expect(readUpdateFeed(FEED, { fetch: fetchImpl, cacheFile: file })).rejects.toThrow('timeout')
  })

  it('keeps working when the cache cannot be written', async () => {
    const { fetch } = scriptedFetch([() => jsonResponse(apiRelease('0.14.0'))])
    const release = await readUpdateFeed(FEED, {
      fetch,
      cacheFile: cachePath(),
      writeTextFile: async () => { throw new Error('EACCES') },
    })
    expect(release.latest).toBe('0.14.0')
    expect(release.source).toBe('github-api')
  })
})

describe('manifests', () => {
  it('reads a local JSON manifest file', async () => {
    const file = join(tempDir, 'latest.json')
    await writeFile(file, JSON.stringify({
      version: '0.14.2',
      url: 'https://example.test/SymCad-0.14.2-win.zip',
      notes: 'Local build',
    }), 'utf8')
    const release = await readUpdateFeed(file, { cacheFile: null })
    expect(release).toMatchObject({ latest: '0.14.2', source: 'manifest', url: 'https://example.test/SymCad-0.14.2-win.zip' })
  })

  it('reads a remote JSON manifest', async () => {
    const { fetch, calls } = scriptedFetch([() => jsonResponse({ version: '0.14.3', url: 'https://example.test/latest' })])
    const release = await readUpdateFeed('https://example.test/latest.json', { fetch, cacheFile: null })
    expect(release.source).toBe('manifest')
    expect(release.latest).toBe('0.14.3')
    expect(calls).toEqual(['https://example.test/latest.json'])
  })

  it('falls back to the cached release when a remote manifest is unreachable', async () => {
    const file = cachePath()
    const feed = 'https://example.test/latest.json'
    await writeCachedRelease(file, feed, { latest: '0.14.4', url: 'https://example.test/SymCad-0.14.4-win.zip' })
    const { fetch } = scriptedFetch([() => jsonResponse({ message: 'Forbidden' }, 403)])
    const release = await readUpdateFeed(feed, { fetch, cacheFile: file })
    expect(release).toMatchObject({ latest: '0.14.4', source: 'cache', cached: true })
  })

  it('still reports a broken remote manifest when there is no cache', async () => {
    const { fetch } = scriptedFetch([() => jsonResponse({ message: 'Forbidden' }, 403)])
    await expect(readUpdateFeed('https://example.test/latest.json', { fetch, cacheFile: null })).rejects.toThrow('http-403')
  })

  it('reports missing and malformed manifests with the existing error codes', async () => {
    await expect(readUpdateFeed(join(tempDir, 'nope.json'), { cacheFile: null })).rejects.toThrow('file-missing')
    const invalid = join(tempDir, 'invalid.json')
    await writeFile(invalid, '{ not json', 'utf8')
    await expect(readUpdateFeed(invalid, { cacheFile: null })).rejects.toThrow('invalid-json')
  })

  it('rejects invalid feed addresses', async () => {
    await expect(readUpdateFeed('', { cacheFile: null })).rejects.toThrow('no-feed')
    await expect(readUpdateFeed('not a feed', { cacheFile: null })).rejects.toThrow('invalid-feed')
    await expect(readUpdateFeed('github:bad repo', { cacheFile: null })).rejects.toThrow('invalid-feed')
  })
})
