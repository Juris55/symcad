import { mergedResources } from './index'
import type { SupportedLanguage } from './resources'

const languages = Object.keys(mergedResources) as SupportedLanguage[]

function read(language: SupportedLanguage, path: string): string | undefined {
  let node: unknown = mergedResources[language]?.translation
  for (const part of path.split('.')) {
    if (!node || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}

/**
 * All translations of one key, joined for keyword matching.
 *
 * The command palette used to search the active language only, so a Latvian UI
 * could not find "Chamfer" and an English one could not find "Šķautņot".
 */
function leaves(node: unknown, path: string[] = [], out: Array<[string, string]> = []): Array<[string, string]> {
  if (typeof node === 'string') out.push([path.join('.'), node])
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) leaves(value, [...path, key], out)
  }
  return out
}

/**
 * Share of English strings that this language actually translates.
 *
 * A language that simply falls back to English counts as untranslated, which is
 * what the settings panel reports: it points at the strings still to write.
 */
export function translationCoverage(language: SupportedLanguage): number {
  const english = leaves(mergedResources.en?.translation)
  if (!english.length) return 100
  const own = new Map(leaves(mergedResources[language]?.translation))
  const translated = english.filter(([path, value]) => {
    const local = own.get(path)
    return typeof local === 'string' && local !== value
  }).length
  return Math.round((translated / english.length) * 100)
}

export function translatedAliases(path: string): string {
  const seen = new Set<string>()
  for (const language of languages) {
    const value = read(language, path)
    if (value) seen.add(value)
  }
  return [...seen].join(' ')
}
