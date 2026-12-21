import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'
import { SELF_TEST_NAMES, SELF_TEST_OK } from '../src/renderer/i18n/selfTestNames'
import { SELF_TEST_TEXT } from '../src/renderer/i18n/selfTest'
import step1 from '../src/renderer/i18n/selfTestDetails/step1'
import step2 from '../src/renderer/i18n/selfTestDetails/step2'
import step3 from '../src/renderer/i18n/selfTestDetails/step3'
import step4 from '../src/renderer/i18n/selfTestDetails/step4'
import { MAIN_I18N_DICTIONARIES } from '../src/main/i18n'

/**
 * Quality checks that go beyond key coverage: every dictionary value must be
 * real text with the same placeholders, no mojibake, and the Run-Tests panel
 * text must not fall back to untranslated Latin words in Cyrillic languages.
 */
const LANGS = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const
type Dict = Record<string, unknown>

const GARBLED = /\uFFFD|Ã[\u0080-\u00BF]|Â[\u0080-\u00BF]|Ð[\u0080-\u00BF]|Ñ[\u0080-\u00BF]|â€|ï¿½|вЂ/
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/
// English operation ids shown in brackets in the self-test names are intentional.
const CYTECH = /^(?:NaN|IPC|Base64|base64|thicken|cut|intersect|union|SymCad|ISO|STEP|STL|OBJ|PLY|GLB|GLTF|DXF|SVG|PNG|JPG|PDF|CSV|HTML|JSON|XML|ZIP|URL|API|CAM|CAD|FEA|CNC|OpenAI|WhatsApp|GitHub|M\d+|G\d+)$/

function leaves(node: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> {
  if (typeof node === 'string') {
    out.set(prefix, node)
    return out
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Dict)) leaves(value, prefix ? `${prefix}.${key}` : key, out)
  }
  return out
}

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort().join(',')

describe('translation quality', () => {
  it('has complete, non-empty values with matching placeholders in all 8 renderer dictionaries', () => {
    const dicts = Object.fromEntries(
      LANGS.map((lang) => [lang, leaves((mergedResources[lang] as { translation: Dict }).translation)]),
    ) as Record<(typeof LANGS)[number], Map<string, string>>
    const en = dicts.en
    const problems: string[] = []
    for (const lang of LANGS) {
      if (lang !== 'en') {
        for (const key of en.keys()) {
          if (!dicts[lang].has(key)) problems.push(`${lang}:${key} missing`)
          else if (!dicts[lang].get(key)?.trim()) problems.push(`${lang}:${key} empty`)
        }
        for (const key of dicts[lang].keys()) if (!en.has(key)) problems.push(`${lang}:${key} extra`)
      }
      for (const [key, value] of dicts[lang]) {
        if (GARBLED.test(value)) problems.push(`${lang}:${key} garbled=${JSON.stringify(value.slice(0, 80))}`)
        if (CONTROL.test(value)) problems.push(`${lang}:${key} control character`)
        if (placeholders(value) !== placeholders(en.get(key) ?? '')) problems.push(`${lang}:${key} placeholder mismatch`)
      }
    }
    expect(problems.slice(0, 30)).toEqual([])
  })

  it('translates every self-test name, text and measured detail in all 8 languages', () => {
    const problems: string[] = []
    const englishNames = SELF_TEST_NAMES.en
    for (const lang of LANGS) {
      if (!SELF_TEST_OK[lang]) problems.push(`${lang}: empty SELF_TEST_OK`)
      // Latvian names are the dictionary keys themselves and fall back to raw text.
      if (lang !== 'lv') {
        const names = SELF_TEST_NAMES[lang] as Record<string, string>
        for (const key of Object.keys(englishNames)) {
          const value = names[key]
          if (!value?.trim()) problems.push(`${lang}: name missing ${key}`)
          else if (GARBLED.test(value)) problems.push(`${lang}: name garbled ${key}`)
        }
        for (const key of Object.keys(names)) if (!(key in englishNames)) problems.push(`${lang}: name extra ${key}`)
      }

      const text = SELF_TEST_TEXT[lang]
      const englishText = SELF_TEST_TEXT.en
      for (const field of ['intro', 'run', 'running', 'again', 'passed', 'failed', 'copy', 'copied', 'onlyFailed', 'idle', 'copyFailed'] as const) {
        if (!text[field]?.trim()) problems.push(`${lang}: text empty ${field}`)
        if (placeholders(text[field]) !== placeholders(englishText[field])) problems.push(`${lang}: text placeholder ${field}`)
      }
      for (const group of Object.keys(englishText.groups)) {
        if (!text.groups[group]?.trim()) problems.push(`${lang}: text group missing ${group}`)
      }
      for (const group of Object.keys(text.groups)) {
        if (!(group in englishText.groups)) problems.push(`${lang}: text group extra ${group}`)
      }
    }

    const details = { ...step1, ...step2, ...step3, ...step4 } as Record<string, Record<string, string>>
    expect(Object.keys(details).length).toBeGreaterThan(60)
    for (const [key, entry] of Object.entries(details)) {
      const slots = (value: string) => (value.match(/\{n\}/g) ?? []).length
      for (const lang of LANGS) {
        const value = entry[lang]
        if (!value?.trim()) {
          problems.push(`${lang}: detail empty ${key}`)
          continue
        }
        if (GARBLED.test(value)) problems.push(`${lang}: detail garbled ${key}`)
        if (slots(value) !== slots(entry.lv)) problems.push(`${lang}: detail slots ${key}`)
        if (lang === 'ru' || lang === 'uk' || lang === 'kk') {
          const latin = (value.replace(/\{n\}/g, '').match(/[A-Za-z]{4,}/g) ?? []).filter((word) => !CYTECH.test(word))
          if (latin.length) problems.push(`${lang}: detail Latin ${key}=${latin.join(',')}`)
        }
      }
    }
    expect(problems.slice(0, 30)).toEqual([])
  })

  it('keeps main-process dictionaries free of mojibake', () => {
    const problems: string[] = []
    for (const lang of LANGS) {
      const dictionary = (MAIN_I18N_DICTIONARIES as unknown as Record<string, Record<string, string>>)[lang]
      for (const [key, value] of Object.entries(dictionary)) {
        if (GARBLED.test(value)) problems.push(`${lang}:${key}`)
        if (CONTROL.test(value)) problems.push(`${lang}:${key} control character`)
      }
    }
    expect(problems).toEqual([])
  })
})
