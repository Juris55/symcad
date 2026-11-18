import { describe, expect, it } from 'vitest'
import { LIBRARY_SEED } from '../src/renderer/features/geometry/librarySeed'
import { uiResources } from '../src/renderer/i18n/ui'
import { libraryResources } from '../src/renderer/i18n/library'
import { partResources } from '../src/renderer/i18n/parts'
import { sketchResources } from '../src/renderer/i18n/sketch'
import { solidResources } from '../src/renderer/i18n/solid'
import { ribbonResources } from '../src/renderer/i18n/ribbon'
import { workspaceResources } from '../src/renderer/i18n/workspace'

const languages = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const
type Language = typeof languages[number]

const dictionaries = [uiResources, libraryResources, partResources, sketchResources, solidResources, ribbonResources, workspaceResources]

/** The same `ui.*` merge the app performs in i18n/index.ts. */
function translate(language: Language, key: string): string {
  const name = key.replace(/^ui\./, '')
  for (const dictionary of dictionaries) {
    const value = (dictionary[language] ?? dictionary.en)[name]
    if (typeof value === 'string' && value) return value
  }
  return ''
}

describe('parts library translations', () => {
  it('keeps every built-in part name translated in all eight languages', () => {
    for (const seed of LIBRARY_SEED) {
      const names = new Set<string>()
      for (const language of languages) {
        const label = translate(language, seed.labelKey)
        expect(label.length, `${language}.${seed.id}`).toBeGreaterThan(1)
        expect(label, `${language}.${seed.id}`).not.toContain('?')
        names.add(label)
      }
      // The catalogue follows the language instead of freezing in English.
      expect(names.size, seed.id).toBeGreaterThan(1)
    }
  })

  it('uses different words for a bolt and a nut', () => {
    const bolt = LIBRARY_SEED.find((seed) => seed.id === 'bolt-hex')!
    const nut = LIBRARY_SEED.find((seed) => seed.id === 'nut-hex')!
    for (const language of languages) {
      expect(translate(language, bolt.labelKey), language).not.toBe(translate(language, nut.labelKey))
    }
  })

  it('keeps the new sketch zoom and rebuild labels in all languages', () => {
    const keys = ['ui.sk_zoom_in', 'ui.sk_zoom_out', 'ui.sk_edit_sketch', 'ui.sk_rebuild_solid', 'ui.sk_dim_deleted'] as const
    for (const language of languages) {
      for (const key of keys) {
        const label = translate(language, key)
        expect(label.length, `${language}.${key}`).toBeGreaterThan(1)
        expect(label, `${language}.${key}`).not.toContain('?')
      }
    }
  })
})
