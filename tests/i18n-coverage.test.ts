import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'
import { translationCoverage } from '../src/renderer/i18n/aliases'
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

  it('reports 100% for every language after technical names and brands are excluded', () => {
    for (const language of languages) {
      expect(translationCoverage(language), language).toBe(100)
    }
  })

  it('every key the renderer asks for is in the catalogue', () => {
    // A literal key that never made it into a dictionary is rendered as the raw
    // key ("adv_kin_driver") in all eight languages, which users read as a
    // broken interface. This scan keeps that from slipping back in.
    const flatten = (node: unknown, prefix = '', out = new Set<string>()): Set<string> => {
      if (typeof node === 'string') { out.add(prefix); return out }
      if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
          flatten(value, prefix ? `${prefix}.${key}` : key, out)
        }
      }
      return out
    }
    const catalogue = flatten(mergedResources.en.translation)
    const files: string[] = []
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) files.push(full)
      }
    }
    walk(path.join(process.cwd(), 'src', 'renderer'))
    const unknown = new Set<string>()
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8')
      for (const match of text.matchAll(/\bt\(\s*'([a-zA-Z0-9]+\.[a-zA-Z0-9_]+)'/g)) {
        if (!catalogue.has(match[1])) unknown.add(match[1])
      }
      for (const match of text.matchAll(/\btx\('([a-zA-Z0-9_]+)'/g)) {
        if (!catalogue.has(`ui.${match[1]}`)) unknown.add(`ui.${match[1]}`)
      }
      for (const match of text.matchAll(/(?:labelKey|titleKey|hintKey|commandKey|useKey|messageKey):\s*'([a-zA-Z0-9]+\.[a-zA-Z0-9_]+)'/g)) {
        if (!catalogue.has(match[1])) unknown.add(match[1])
      }
    }
    expect([...unknown].sort()).toEqual([])
  })
})
