import { describe, expect, it } from 'vitest'
import { FURNITURE_CATALOG } from '../src/renderer/features/manufacturing/furnitureCatalog'
import { FURNITURE_SAMPLES } from '../src/renderer/features/manufacturing/furnitureSamples'
import { CATALOG_NAME_TABLES, localizeCatalogName } from '../src/renderer/features/manufacturing/catalogNames'

/**
 * Every visible catalogue name must exist in all eight interface languages.
 * The Latvian name is the source, so this test checks that every base noun and
 * every variant after the dash is in the translation table, and that no Latvian
 * word survives in another language.
 */
const LANGUAGES = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
// Only marks that exist in Latvian but not in the other seven languages:
// Lithuanian shares č, š, ū and ž with Latvian, so those are not evidence.
const LATVIAN_MARKS = /[āēģīķļņ]/i
// Words that are Latvian and are not shared unchanged with the other languages
// ("sala", "klasika" and "komplekts" are also Lithuanian/Estonian forms).
const LATVIAN_WORDS = /\b(korpuss|skapis|plaukts|plaukti|durvis|atvilktne|atvilktnes|kumode|gulta|galds|galdiņš|sols|kaste|lāde|pussala|ozols|priede|balts|augsts|atvērts|vannas|biroja|garāžas|apavu|nakts|rakstām|dator|konsoļu)\b/i

const names = [
  ...FURNITURE_CATALOG.map((entry) => ({ id: entry.id, name: entry.name })),
  ...FURNITURE_SAMPLES.map((sample) => ({ id: sample.id, name: sample.name })),
]

/** Check that the base noun and every tail of a name are in the tables. */
function untranslatedParts(name: string): string[] {
  const missing: string[] = []
  const [head, ...tails] = name.split(' — ')
  let work = head.replace(' uz kājām', '').replace(' pie sienas', '')
  const match = work.match(/^(.*?)\s(\d+)$/)
  const noun = match ? match[1] : work
  if (!CATALOG_NAME_TABLES.bases[noun]) missing.push(`base:${noun}`)
  for (const tail of tails) {
    if (/^\d+(\.\d+)?$/.test(tail) || tail === 'HPL') continue
    if (!CATALOG_NAME_TABLES.tails[tail]) missing.push(`tail:${tail}`)
  }
  return missing
}

describe('catalogue names in eight languages', () => {
  it('translates every base noun and variant of every catalogue and sample name', () => {
    const missing = names.flatMap((entry) => untranslatedParts(entry.name).map((part) => `${entry.id} ${part}`))
    expect([...new Set(missing)]).toEqual([])
  })

  it('leaves no Latvian in the other seven languages', () => {
    const problems: string[] = []
    for (const entry of names) {
      for (const language of LANGUAGES) {
        if (language === 'lv') continue
        const translated = localizeCatalogName(entry.name, language)
        if (translated === entry.name) problems.push(`${language}:${entry.id}: unchanged`)
        if (LATVIAN_MARKS.test(translated)) problems.push(`${language}:${entry.id}: ${translated}`)
        if (LATVIAN_WORDS.test(translated)) problems.push(`${language}:${entry.id}: ${translated}`)
      }
    }
    expect(problems.slice(0, 20)).toEqual([])
  })

  it('keeps the size and the model count readable', () => {
    const catalogNames = FURNITURE_CATALOG.map((entry) => entry.name)
    expect(localizeCatalogName('Pamatkorpus 600 — durvis', 'en')).toBe('Base unit 600 — doors')
    expect(localizeCatalogName('Pamatkorpus 600 uz kājām — durvis', 'en')).toBe('Base unit 600 on legs — doors')
    expect(localizeCatalogName('TV skapis pie sienas 1600', 'en')).toBe('TV stand 1600 wall-mounted')
    expect(localizeCatalogName('Pamatkorpus 600 — 3 atvilktnes', 'de')).toBe('Grundkorpus 600 — 3 Schubladen')
    expect(localizeCatalogName('Pamatkorpus 600 — 3 atvilktnes', 'ru')).toBe('Базовый корпус 600 — 3 ящика')
    // Every catalogue name in English still carries its size where the source did.
    const sizeOf = (name: string) => (name.match(/\b(\d{3,4})\b/g) ?? []).slice(0, 1).join()
    const mismatched = FURNITURE_CATALOG
      .filter((entry) => sizeOf(entry.name) && sizeOf(localizeCatalogName(entry.name, 'en')) !== sizeOf(entry.name))
      .map((entry) => entry.id)
    expect(mismatched).toEqual([])
    expect(catalogNames.length).toBeGreaterThan(150)
  })
})
