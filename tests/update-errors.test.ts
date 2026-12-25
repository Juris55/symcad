import { describe, expect, it } from 'vitest'
import { updateErrorText } from '../src/renderer/i18n/updateErrors'
import { uiResources } from '../src/renderer/i18n/ui'

const LANGS = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

function translator(language: (typeof LANGS)[number]) {
  const dict = uiResources[language] as Record<string, string>
  return ((key: string, values?: Record<string, unknown>) => {
    const short = key.replace(/^ui\./, '')
    const template = dict[short] ?? key
    return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values?.[name] ?? ''))
  }) as Parameters<typeof updateErrorText>[0]
}

describe('update error text', () => {
  it('uses a readable translated reason, never a raw code', () => {
    for (const language of LANGS) {
      const t = translator(language)
      for (const code of ['no-feed', 'invalid-feed', 'invalid-json', 'no-version', 'file-missing', 'timeout', 'http-404', 'browser', 'fetch failed', '']) {
        const text = updateErrorText(t, code)
        expect(text.length, `${language}/${code}`).toBeGreaterThan(10)
        expect(text, `${language}/${code}`).not.toContain(code || '{{')
        expect(text, `${language}/${code}`).not.toMatch(/^ui\./)
      }
      expect(updateErrorText(t, 'http-404')).toContain('404')
    }
  })

  it('has the new keys in all eight languages', () => {
    for (const language of LANGS) {
      const dict = uiResources[language] as Record<string, string>
      expect(dict.upd_error_browser, language).toBeTruthy()
      expect(dict.upd_error_generic, language).toBeTruthy()
    }
  })
})
