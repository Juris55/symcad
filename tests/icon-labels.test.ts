import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'
import { RIBBON_COMMANDS, RIBBON_TABS, TAB_GROUPS, humanizeCommand } from '../src/renderer/components/ribbon/commands'

const LANGUAGES = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const
type Dict = Record<string, unknown>

const appOf = (language: string) => ((mergedResources[language as keyof typeof mergedResources] as { translation: Dict }).translation.app ?? {}) as Record<string, string>

describe('settings icon labels', () => {
  const entries = RIBBON_TABS.flatMap((tab) => TAB_GROUPS[tab].flatMap((group) => group.entries))
  const byIcon = new Map<string, (typeof entries)[number]>()
  for (const entry of entries) if (!byIcon.has(entry.name)) byIcon.set(entry.name, entry)

  it('has a translated label for every ribbon icon in all eight languages', () => {
    const missing: string[] = []
    for (const name of RIBBON_COMMANDS) {
      const entry = byIcon.get(name)
      if (!entry) { missing.push(`no-entry:${name}`); continue }
      for (const language of LANGUAGES) {
        const value = appOf(language)[entry.key]
        if (typeof value !== 'string' || !value.trim()) missing.push(`${language}:${name}:${entry.key}`)
      }
    }
    if (missing.length) console.log('MISSING ICON LABELS', missing)
    expect(missing).toEqual([])
  })

  it('does not leave English-only labels in the other seven languages', () => {
    const untranslated: string[] = []
    const allowedSame: string[] = []
    for (const name of RIBBON_COMMANDS) {
      const entry = byIcon.get(name)
      if (!entry) continue
      const english = appOf('en')[entry.key] ?? entry.label
      for (const language of LANGUAGES) {
        if (language === 'en') continue
        const value = appOf(language)[entry.key]
        if (typeof value !== 'string') continue
        if (value.trim() === english.trim() && !['AutoTrace', 'SymCad website'].includes(english.trim())) {
          // Short brand-like names may legitimately match; everything else must be translated.
          if (/\s/.test(english.trim()) || humanizeCommand(name) !== value.trim()) untranslated.push(`${language}:${name}:${entry.key}=${value}`)
          else allowedSame.push(`${language}:${name}:${entry.key}=${value}`)
        }
      }
    }
    if (untranslated.length) console.log('UNTRANSLATED ICON LABELS', untranslated)
    if (allowedSame.length) console.log('SAME SINGLE WORD LABELS', allowedSame)
    expect(untranslated.slice(0, 50)).toEqual([])
  })
})
