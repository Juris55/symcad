import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { mergedResources } from '../src/renderer/i18n'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(tsx?|ts)$/.test(name)) out.push(path)
  }
  return out
}

const resolve = (language: string, key: string): unknown => {
  const root = mergedResources[language as keyof typeof mergedResources].translation as unknown as Record<string, unknown>
  const first = key.split('.')[0]
  const path = key.includes('.') && first in root ? key : `ui.${key}`
  return path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), root)
}

describe('whole-renderer translation audit', () => {
  it('has every key used in the renderer in all eight languages', () => {
    const files = walk('src/renderer').filter((file) => !file.includes('/i18n/') && !file.includes('\\i18n\\'))
    const keys = new Set<string>()
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      for (const match of text.matchAll(/\btx\(\s*['"`]([A-Za-z0-9_.]+)['"`]/g)) keys.add(match[1])
      for (const match of text.matchAll(/\bt\(\s*['"`]([A-Za-z][A-Za-z0-9_.]+)['"`]/g)) keys.add(match[1])
    }
    const missing: string[] = []
    for (const key of keys) {
      for (const language of LANGUAGES) {
        const value = resolve(language, key)
        if (typeof value !== 'string' || !value.trim()) missing.push(`${language}:${key}`)
      }
    }
    const unique = [...new Set(missing)]
    if (unique.length) console.log('MISSING', unique.slice(0, 100))
    expect(unique).toEqual([])
    expect(keys.size).toBeGreaterThan(1000)
  })
})
