/**
 * Publishes the package.json version of SymCad to
 * https://github.com/Juris55/symcad-downloads/releases
 *
 *   node scripts/publish-release.mjs
 *
 * The token is never passed on the command line (it would end up in the shell
 * history and in process listings). It is read from the first place that has it:
 *
 *   1. GITHUB_TOKEN / GH_TOKEN environment variable
 *   2. .secrets/gh-token.txt (git-ignored, one line, no quotes)
 *
 * Only files that exist are uploaded, so the release can start with the two
 * Windows builds and be re-run after CI adds the Linux/macOS ones. Existing
 * assets with the same name are replaced.
 */
import { readFileSync, existsSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = 'Juris55/symcad-downloads'
const VERSION = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version
const TAG = `v${VERSION}`

function readTokenFile() {
  for (const candidate of [join(root, '.secrets', 'gh-token.txt'), join(root, '..', '.secrets', 'gh-token.txt')]) {
    if (!existsSync(candidate)) continue
    const raw = readFileSync(candidate, 'utf8')
    // Accept either a bare token or the documented two-line file with
    // "1. ghp_..." / "2. ghp_..." lines; take the first valid GitHub token.
    const match = raw.match(/gh[pousr]_[A-Za-z0-9_]{20,}/)
    if (match) return match[0]
  }
  return ''
}

const token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || readTokenFile()).trim()
if (!token) {
  console.error('No GitHub token found.')
  console.error('Put it in .secrets/gh-token.txt (one line) or set GITHUB_TOKEN, then run this again.')
  process.exit(1)
}

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'SymCad-release-publisher',
  'X-GitHub-Api-Version': '2022-11-28',
}

const api = async (path, init = {}) => {
  const response = await fetch(`https://api.github.com${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } })
  const text = await response.text()
  let body = null
  try { body = text ? JSON.parse(text) : null } catch { body = { raw: text.slice(0, 400) } }
  if (!response.ok) {
    const message = body?.message ? `${body.message}${body.errors ? ` ${JSON.stringify(body.errors)}` : ''}` : `http-${response.status}`
    throw new Error(`${init.method ?? 'GET'} ${path} → ${response.status}: ${message}`)
  }
  return body
}

const notes = readFileSync(join(root, 'docs', `release-${VERSION}.md`), 'utf8')

// A release tag must point at a commit. This repo keeps its download releases on
// whatever branch is currently the default one (it is "wordpress", not "main"),
// so read it instead of guessing.
const repo = await api(`/repos/${REPO}`)
const baseBranch = repo.default_branch

const candidates = [
  join(root, 'dist', `SymCad-${VERSION}-portable-x64.exe`),
  // Older builds rank a setup EXE above the portable one and run it as their
  // restart target, which installs over the old folder correctly.
  join(root, 'dist', `SymCad-${VERSION}-setup-x64.exe`),
  join(root, 'dist', `SymCad-${VERSION}-win.zip`),
  join(root, 'dist', `SymCad-${VERSION}-x86_64.AppImage`),
  join(root, 'dist', `SymCad-${VERSION}-amd64.deb`),
  join(root, 'dist', `SymCad-${VERSION}-linux-x64-portable.tar.gz`),
  join(root, 'dist', `SymCad-${VERSION}-arm64.dmg`),
  join(root, 'dist', `SymCad-${VERSION}-x64.dmg`),
]
// Tutorial model files are downloadable content: they are uploaded next to the
// installers with a `model-` prefix, and the app fetches them on first use.
const modelCandidates = ['body', 'wheel-0', 'wheel-1', 'wheel-2', 'wheel-3', 'antennas']
  .map((file) => ({
    file: join(root, 'content', 'models', 'truck', `${file}.stl`),
    name: `model-truck-${file}.stl`,
  }))
const assets = [
  ...candidates.filter((file) => existsSync(file) && statSync(file).isFile())
    .map((file) => ({ file, name: basename(file) })),
  ...modelCandidates.filter((entry) => existsSync(entry.file) && statSync(entry.file).isFile()),
]

let release
try {
  release = await api(`/repos/${REPO}/releases/tags/${TAG}`)
  console.log(`Release ${TAG} exists (id ${release.id}); updating its notes.`)
  release = await api(`/repos/${REPO}/releases/${release.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: `SymCad ${VERSION}`, body: notes }),
  })
} catch (error) {
  if (!/404/.test(String(error.message))) throw error
  console.log(`Creating release ${TAG}.`)
  release = await api(`/repos/${REPO}/releases`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: TAG,
      name: `SymCad ${VERSION}`,
      body: notes,
      draft: false,
      prerelease: false,
      target_commitish: baseBranch,
    }),
  })
}

const existing = new Map((release.assets ?? []).map((asset) => [asset.name, asset.id]))

for (const { file, name } of assets) {
  const bytes = readFileSync(file)
  if (existing.has(name)) {
    console.log(`Replacing ${name}…`)
    await api(`/repos/${REPO}/releases/assets/${existing.get(name)}`, { method: 'DELETE' })
  } else {
    console.log(`Uploading ${name} (${(bytes.byteLength / (1024 * 1024)).toFixed(0)} MB)…`)
  }
  // Uploads go to a different host, so they cannot use the api.github.com helper.
  const uploadUrl = `https://uploads.github.com/repos/${REPO}/releases/${release.id}/assets?name=${encodeURIComponent(name)}`
  const uploadResponse = await fetch(uploadUrl, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.byteLength) },
    body: bytes,
  })
  const uploadBody = await uploadResponse.json().catch(() => ({}))
  if (!uploadResponse.ok) {
    throw new Error(`upload ${name} → ${uploadResponse.status}: ${uploadBody?.message ?? uploadBody?.errors ?? 'unknown'}`)
  }
  console.log(`  → ${uploadBody.browser_download_url}`)
}

const finished = await api(`/repos/${REPO}/releases/tags/${TAG}`)
console.log('')
console.log(`Release: ${finished.html_url}`)
console.log(`Tag: ${finished.tag_name} · assets: ${(finished.assets ?? []).length}`)
console.log('The app reads this URL with the feed github:Juris55/symcad-downloads.')

