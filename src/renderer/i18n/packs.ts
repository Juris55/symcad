import type { i18n as I18n } from 'i18next'
import type { SupportedLanguage } from './resources'

/** Language packs edited outside SymCad, kept in the profile as overrides. */
const STORAGE_KEY = 'symcad-language-packs'

type Bundle = Record<string, unknown>

const isPlainObject = (value: unknown): value is Bundle =>
  !!value && typeof value === 'object' && !Array.isArray(value)

/** Deep merge, so a pack only has to contain the strings it changes. */
function merge(base: unknown, extra: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(extra)) return extra ?? base
  const result: Bundle = { ...base }
  for (const [key, value] of Object.entries(extra)) {
    result[key] = merge(result[key], value)
  }
  return result
}

function readStored(): Record<string, Bundle> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return isPlainObject(parsed) ? (parsed as Record<string, Bundle>) : {}
  } catch {
    return {}
  }
}

function store(language: string, bundle: Bundle): void {
  const packs = readStored()
  packs[language] = merge(packs[language] ?? {}, bundle) as Bundle
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(packs)) } catch { /* quota */ }
}

/** Applies saved overrides once at startup, before the first render. */
export function loadSavedLanguagePacks(instance: I18n): void {
  for (const [language, bundle] of Object.entries(readStored())) {
    instance.addResourceBundle(language, 'translation', bundle, true, true)
  }
}

export interface LanguagePackResult {
  ok: boolean
  language?: string
  keys?: number
  error?: string
}

/**
 * Imports `{ symcadLanguage, strings }`. A pack may cover every language at
 * once through `{ languages: { lv: {...}, en: {...} } }`.
 */
export function applyLanguagePack(instance: I18n, text: string): LanguagePackResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'invalid-json' }
  }
  if (!isPlainObject(parsed)) return { ok: false, error: 'invalid-pack' }
  const single = parsed as { symcadLanguage?: unknown; strings?: unknown }
  const multiple = (parsed as { languages?: unknown }).languages

  const entries: Array<[string, Bundle]> = []
  if (isPlainObject(multiple)) {
    for (const [language, bundle] of Object.entries(multiple)) {
      if (isPlainObject(bundle)) entries.push([language, bundle])
    }
  } else if (isPlainObject(single.strings)) {
    entries.push([typeof single.symcadLanguage === 'string' ? single.symcadLanguage : instance.language, single.strings])
  }
  if (!entries.length) return { ok: false, error: 'invalid-pack' }

  let keys = 0
  for (const [language, bundle] of entries) {
    instance.addResourceBundle(language, 'translation', bundle, true, true)
    store(language, bundle)
    keys += Object.keys(bundle).length
  }
  return { ok: true, language: entries[0][0], keys }
}

export function exportLanguagePack(language: SupportedLanguage, strings: unknown): string {
  return JSON.stringify({ format: 'symcad-language-pack', version: 1, symcadLanguage: language, strings }, null, 2)
}
