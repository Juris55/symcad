/**
 * Pure update helpers shared by the main process, the preload bridge and the
 * renderer. Keeping the version comparison and the asset pick here means the
 * auto-updater, the manual check and the tests all agree on what "newer" and
 * "the right file for this machine" mean.
 */

export interface UpdateAsset {
  /** File name exactly as published (used for the local copy). */
  name: string
  /** Direct download URL. */
  url: string
  /** Size in bytes when the feed reports it. */
  size?: number
}

/** Update channel: released versions only, or pre-releases too. */
export type UpdateChannel = 'stable' | 'beta'

/**
 * Placeholder notes returned when the feed only exposes the release tag.
 * The renderer recognises this exact value and shows its own localized line.
 */
export const RELEASE_PAGE_NOTES_FALLBACK = 'Release notes are on the release page.'

/** Normalise an untrusted value from IPC or the prefs file. */
export function asUpdateChannel(value: unknown): UpdateChannel {
  return value === 'beta' ? 'beta' : 'stable'
}

/** Split `v0.14.0-beta.2+build` into numeric core and the pre-release part. */
function parseVersion(value: string) {
  const clean = value.trim().replace(/^v/i, '').split('+')[0]
  const dash = clean.indexOf('-')
  const core = dash >= 0 ? clean.slice(0, dash) : clean
  const prerelease = dash >= 0 ? clean.slice(dash + 1) : null
  return { core: core.split('.').map((part) => Number.parseInt(part, 10) || 0), prerelease }
}

function comparePrerelease(left: string, right: string): number {
  const a = left.split('.')
  const b = right.split('.')
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    if (a[index] === undefined) return -1
    if (b[index] === undefined) return 1
    const leftNumber = /^\d+$/.test(a[index]) ? Number(a[index]) : null
    const rightNumber = /^\d+$/.test(b[index]) ? Number(b[index]) : null
    if (leftNumber !== null && rightNumber !== null) {
      if (leftNumber !== rightNumber) return leftNumber > rightNumber ? 1 : -1
    } else if (a[index] !== b[index]) {
      return a[index] > b[index] ? 1 : -1
    }
  }
  return 0
}

/** True when `latest` is a newer version than `current`; a pre-release sorts before its final release. */
export function versionNewer(latest: string, current: string): boolean {
  const a = parseVersion(latest)
  const b = parseVersion(current)
  for (let index = 0; index < Math.max(a.core.length, b.core.length); index += 1) {
    const left = a.core[index] ?? 0
    const right = b.core[index] ?? 0
    if (left !== right) return left > right
  }
  if (a.prerelease === b.prerelease) return false
  if (a.prerelease === null) return true
  if (b.prerelease === null) return false
  return comparePrerelease(a.prerelease, b.prerelease) > 0
}

const BINARY = /\.(exe|zip|appimage|deb|dmg|tar\.gz|tgz)$/i

/**
 * Which Windows file the updater should fetch.
 *
 * - `zip`      an unpacked application folder, replaced in place (default for
 *              an installed copy — this is what makes the new version survive
 *              a restart)
 * - `portable` the single-file portable EXE, copied over the running EXE
 * - `setup`    the NSIS installer, run silently
 *
 * Older builds ignore this and keep their previous order, so a new release
 * should also publish a setup EXE for them.
 */
export type WindowsAssetPreference = 'setup' | 'portable' | 'zip'

/**
 * Pick the file a machine should download from a release asset list.
 *
 * Windows prefers a setup EXE, then the portable EXE, then the ZIP. macOS
 * prefers the DMG for its own architecture. Linux prefers the AppImage, then
 * the DEB. A missing match is not an error: the caller falls back to opening
 * the release page.
 */
export function pickUpdateAsset(
  assets: UpdateAsset[] | undefined,
  platform: string,
  arch: string,
  preference?: WindowsAssetPreference,
): UpdateAsset | undefined {
  const list = (assets ?? []).filter((asset) => asset && typeof asset.url === 'string' && BINARY.test(asset.name))
  if (!list.length) return undefined
  const scored = list
    .map((asset) => ({ asset, score: scoreAsset(asset.name.toLowerCase(), platform, arch) + preferenceBonus(asset.name.toLowerCase(), platform, preference) }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)
  return scored[0]?.asset
}

/** A strong boost so the requested kind wins over the default order. */
function preferenceBonus(name: string, platform: string, preference?: WindowsAssetPreference): number {
  if (platform !== 'win32' || !preference) return 0
  if (preference === 'zip') return /\.zip$/.test(name) ? 200 : 0
  if (preference === 'portable') return /portable.*\.exe$/.test(name) ? 200 : 0
  return /(setup|installer).*\.exe$/.test(name) ? 200 : 0
}

function scoreAsset(name: string, platform: string, arch: string): number {
  const isArm = /arm64|aarch64/.test(arch)
  const isX64 = /x64|x86_64|amd64|intel/.test(arch)
  let score = 0

  if (platform === 'win32') {
    if (name.endsWith('.exe')) score += 80
    if (/setup|installer/.test(name)) score += 20
    else if (/portable/.test(name)) score += 15
    if (name.endsWith('.zip')) score += 40
    if (isArm) score += /arm64|aarch64/.test(name) ? 20 : -40
    else if (isX64) score += /arm64|aarch64/.test(name) ? -40 : 10
  } else if (platform === 'darwin') {
    if (name.endsWith('.dmg')) score += 80
    else if (name.endsWith('.zip')) score += 40
    if (isArm) {
      if (/arm64|aarch64/.test(name)) score += 30
      if (/x64|intel/.test(name)) score -= 30
    } else if (isX64) {
      if (/x64|intel/.test(name)) score += 30
      if (/arm64|aarch64/.test(name)) score -= 30
    }
    if (/universal/.test(name)) score += 20
  } else {
    if (name.endsWith('.appimage')) score += 80
    else if (name.endsWith('.deb')) score += 60
    else if (/\.tar\.gz$|\.tgz$/.test(name)) score += 30
    if (isArm) score += /arm64|aarch64/.test(name) ? 20 : -30
    else if (isX64) score += /x86_64|amd64/.test(name) ? 20 : 0
  }
  return score
}

/** Safe local file name for a downloaded asset. */
export function updateFileName(asset: UpdateAsset): string {
  const name = asset.name.split(/[\\/]/).pop() ?? 'SymCad-update'
  return name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'SymCad-update'
}

/** What the main process reports to the renderer while an update moves along. */
export type UpdateEvent =
  | { kind: 'checking' }
  | { kind: 'current'; version: string }
  | { kind: 'available'; version: string; url?: string; notes?: string; asset?: UpdateAsset }
  | { kind: 'downloading'; version: string; received: number; total: number; percent: number }
  | { kind: 'ready'; version: string; filePath: string; assetName?: string; installsOnExit?: boolean }
  | { kind: 'applying'; version: string }
  | { kind: 'error'; version?: string; error: string; url?: string }
