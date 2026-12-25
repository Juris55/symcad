import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  MAIN_I18N_DICTIONARIES,
  MAIN_LANGUAGES,
  detectMainLanguage,
  isMainLanguage,
  mainExportFilterName,
  mainText,
} from '../src/main/i18n'

const root = process.cwd()

describe('main process localization', () => {
  it('ships all eight interface languages', () => {
    expect([...MAIN_LANGUAGES].sort()).toEqual(['de', 'en', 'et', 'kk', 'lt', 'lv', 'ru', 'uk'])
    expect(Object.keys(MAIN_I18N_DICTIONARIES).sort()).toEqual([...MAIN_LANGUAGES].sort())
  })

  it('has the same non-empty keys and placeholders as English in every language', () => {
    const english = MAIN_I18N_DICTIONARIES.en
    const englishKeys = Object.keys(english).sort()
    for (const language of MAIN_LANGUAGES) {
      const dictionary = MAIN_I18N_DICTIONARIES[language]
      expect(Object.keys(dictionary).sort(), language).toEqual(englishKeys)
      for (const key of englishKeys) {
        expect(dictionary[key]?.trim(), `${language}:${key}`).toBeTruthy()
        const expected = [...english[key].matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort()
        const actual = [...dictionary[key].matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort()
        expect(actual, `${language}:${key} placeholders`).toEqual(expected)
      }
    }
  })

  it('every key requested by the main process exists in the dictionaries', () => {
    const source = fs.readFileSync(path.join(root, 'src', 'main', 'index.ts'), 'utf8')
    const requested = new Set<string>()
    for (const match of source.matchAll(/\bmt\(uiLanguage,\s*'([^']+)'/g)) requested.add(match[1])
    for (const match of source.matchAll(/mainExportFilterName\([^,]+,\s*[^)]+\)/g)) void match
    const englishKeys = new Set(Object.keys(MAIN_I18N_DICTIONARIES.en))
    const missing = [...requested].filter((key) => !englishKeys.has(key))
    expect(missing).toEqual([])
    expect(requested.size).toBeGreaterThan(30)
  })

  it('localizes native export filter labels and the generic label', () => {
    expect(mainExportFilterName('lv', 'stl')).toBe('STL 3D modelis')
    expect(mainExportFilterName('de', 'dxf')).toBe('DXF-Zeichnung')
    expect(mainExportFilterName('kk', 'nc')).toBe('G-код')
    expect(mainExportFilterName('et', 'png')).toBe('PNG-pilt')
    expect(mainExportFilterName('lt', 'xyz')).toBe('XYZ failas')
  })

  it('fills placeholders and falls back to English for unknown languages', () => {
    expect(mainText('lv', 'image.savedInClipboard', { path: 'C:\\Temp\\x.png' })).toContain('C:\\Temp\\x.png')
    expect(mainText('ru', 'blocked.whereFolder', { folder: 'C:\\Temp' })).toContain('C:\\Temp')
    expect(mainText('en', 'missing.key')).toBe('missing.key')
    expect(mainText('kk', 'about.detail')).not.toBe(MAIN_I18N_DICTIONARIES.en['about.detail'])
  })

  it('maps OS locale codes onto interface languages', () => {
    expect(detectMainLanguage('lv-LV')).toBe('lv')
    expect(detectMainLanguage('uk_UA')).toBe('uk')
    expect(detectMainLanguage('kk-KZ')).toBe('kk')
    expect(detectMainLanguage('et')).toBe('et')
    expect(detectMainLanguage('fr-FR')).toBe('en')
    expect(isMainLanguage('de')).toBe(true)
    expect(isMainLanguage('fr')).toBe(false)
    expect(isMainLanguage(undefined)).toBe(false)
  })

  it('keeps the Latvian freeze prompt on the standard nesting terminology', () => {
    expect(MAIN_I18N_DICTIONARIES.lv['freeze.detail']).toContain('izklāšana')
    expect(MAIN_I18N_DICTIONARIES.lv['freeze.detail']).not.toContain('ligzdošana')
  })
})
