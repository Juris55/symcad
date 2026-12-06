/**
 * The single definition of "a site version" shared by the two release helpers:
 * the ASSET_VERSION line in views/layout.js, how two dotted versions compare, and the
 * command-line parsing both of them need.
 */

export const ASSET_VERSION_LINE = /export const ASSET_VERSION = '([0-9]+(?:\.[0-9]+)*)'/

export function assetVersion(text) {
  return (text.match(ASSET_VERSION_LINE) ?? [])[1] ?? null
}

// 1.2.10 > 1.2.9, and a shorter version is padded with zeros (1.2 == 1.2.0).
export function compareVersions(a, b) {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0)
    if (diff) return diff
  }
  return 0
}

// Shared command-line reading: `--name value` pairs and plain `--flag` switches.
export function hasFlag(args, name) {
  return args.includes(name)
}

export function flagValue(args, name, fallback) {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}
