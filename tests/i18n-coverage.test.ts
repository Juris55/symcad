import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'
import type { SupportedLanguage } from '../src/renderer/i18n/resources'

const languages: SupportedLanguage[] = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk']

describe('i18n complete coverage', () => {
  it('every translation key in English exists in all 8 languages', () => {
    const flatten = (node: unknown, prefix: string, out: Map<string, string>) => {
      if (typeof node === 'string') { out.set(prefix, node); return out }
      if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
          flatten(value, prefix ? `${prefix}.${key}` : key, out)
        }
      }
      return out
    }
    const english = flatten(mergedResources.en.translation, '', new Map())
    const gaps: string[] = []
    for (const language of languages) {
      if (language === 'en') continue
      const catalog = flatten(mergedResources[language].translation, '', new Map())
      const missing = [...english.keys()].filter((key) => !catalog.get(key)?.trim())
      if (missing.length) gaps.push(`${language}: ${missing.slice(0, 10).join(', ')}`)
    }
    expect(gaps).toEqual([])
  })
})
