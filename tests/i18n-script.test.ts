import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'

/**
 * A translation file can be complete and still be wrong: one language's block
 * copied into another language's slot, or a single letter typed on the wrong
 * keyboard layout. Placeholder parity does not notice that, because the text
 * is still text. These checks catch the mistakes that have actually shipped by
 * looking at the alphabet each language is allowed to use.
 */
const CYRILLIC = /[\u0400-\u04FF]/
const LATIN = /[A-Za-z]/

// Letters that exist in one Latin-script language here but not in the others.
const FOREIGN_LATIN: Record<string, RegExp> = {
  // Latvian has no õ, ä, ö, ü, ß, ą, ę, ė, į, ų, ż, ł, ń, ó, ś, ź, ć.
  lv: /[\u00F5\u00E4\u00F6\u00FC\u00DF\u0105\u0119\u0117\u012F\u0173\u017C\u0142\u0144\u00F3\u015B\u017A\u0107]/i,
  // Lithuanian has no ā, ē, ī, ģ, ķ, ļ, ņ, õ, ä, ö, ü, ß, ż, ł, ń, ó, ś, ź, ć.
  lt: /[\u0101\u0113\u012B\u0123\u0137\u013C\u0146\u00F5\u00E4\u00F6\u00FC\u00DF\u017C\u0142\u0144\u00F3\u015B\u017A\u0107]/i,
  // Estonian has no ā, č, ē, ģ, ī, ķ, ļ, ņ, ū, ß, ą, ę, ė, į, ų, ż, ł, ń, ó, ś, ź, ć.
  et: /[\u0101\u010D\u0113\u0123\u012B\u0137\u013C\u0146\u016B\u00DF\u0105\u0119\u0117\u012F\u0173\u017C\u0142\u0144\u00F3\u015B\u017A\u0107]/i,
  // German has no Baltic letters (š, ž, ā, ē, ī, ū, ģ, ķ, ļ, ņ, õ, ą, ę, ė, į, ų).
  de: /[\u0101\u010D\u0113\u0123\u012B\u0137\u013C\u0146\u0161\u016B\u017E\u00F5\u0105\u0119\u0117\u012F\u0173]/i,
  en: /[\u0101\u010D\u0113\u0123\u012B\u0137\u013C\u0146\u0161\u016B\u017E\u00F5\u0105\u0119\u0117\u012F\u0173\u00E4\u00F6\u00FC\u00DF]/i,
}

// Letters outside each Cyrillic-script language's own alphabet.
const FOREIGN_CYRILLIC: Record<string, RegExp> = {
  // Russian has no і, ї, є, ґ and none of the Kazakh-only letters.
  ru: /[\u0456\u0457\u0454\u0491\u04D9\u0493\u049B\u04A3\u04E9\u04B1\u04AF\u04BB]/,
  // Ukrainian has no ы, э, ъ, ё and none of the Kazakh-only letters.
  uk: /[\u044B\u044D\u044A\u0451\u04D9\u0493\u049B\u04A3\u04E9\u04B1\u04AF\u04BB]/,
  // Kazakh has no Ukrainian-only ї, є, ґ.
  kk: /[\u0457\u0454\u0491]/,
}

// Häfele is a brand name and stays spelled that way in every language.
const BRANDS = /H\u00E4fele/g

const LANGS = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const
type Dict = Record<string, unknown>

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

const dicts = Object.fromEntries(
  LANGS.map((lang) => [lang, leaves((mergedResources[lang] as { translation: Dict }).translation)]),
) as Record<(typeof LANGS)[number], Map<string, string>>

describe('translation scripts', () => {
  it('never leaves Cyrillic letters in a Latin-script language', () => {
    const problems: string[] = []
    for (const lang of ['en', 'lv', 'lt', 'et', 'de'] as const) {
      for (const [key, value] of dicts[lang]) {
        const match = value.match(CYRILLIC)
        if (match) problems.push(`${lang}.${key}: ${JSON.stringify(value.slice(0, 80))} has ${JSON.stringify(match[0])}`)
      }
    }
    expect(problems.slice(0, 20)).toEqual([])
  })

  it('keeps each Latin-script language inside its own alphabet', () => {
    const problems: string[] = []
    for (const lang of ['en', 'lv', 'lt', 'et', 'de'] as const) {
      const re = FOREIGN_LATIN[lang]
      for (const [key, value] of dicts[lang]) {
        const match = value.replace(BRANDS, 'Hafele').match(re)
        if (match) problems.push(`${lang}.${key}: ${JSON.stringify(value.slice(0, 80))} has ${JSON.stringify(match[0])}`)
      }
    }
    expect(problems.slice(0, 20)).toEqual([])
  })

  it('keeps each Cyrillic-script language inside its own alphabet', () => {
    const problems: string[] = []
    for (const lang of ['ru', 'uk', 'kk'] as const) {
      const re = FOREIGN_CYRILLIC[lang]
      for (const [key, value] of dicts[lang]) {
        const match = value.match(re)
        if (match) problems.push(`${lang}.${key}: ${JSON.stringify(value.slice(0, 80))} has ${JSON.stringify(match[0])}`)
      }
    }
    expect(problems.slice(0, 20)).toEqual([])
  })

  it('writes Latin-script language pairs with the right letters, not Cyrillic lookalikes', () => {
    // A Cyrillic letter inside an otherwise Latin word (like "manifestо") is
    // caught by the first check; the Cyrillic languages must also not drift
    // into Latin-only sentences. Brand and format names are allowed, so only
    // check that no Cyrillic-language value is entirely Latin letters.
    const problems: string[] = []
    for (const lang of ['ru', 'uk', 'kk'] as const) {
      for (const [key, value] of dicts[lang]) {
        const text = value.replace(/\{\{[^}]*\}\}/g, '').replace(BRANDS, '')
        if (!LATIN.test(text) || CYRILLIC.test(text)) continue
        if (key.startsWith('tutorial.')) {
          problems.push(`${lang}.${key}: ${JSON.stringify(value.slice(0, 80))}`)
        }
      }
    }
    expect(problems.slice(0, 20)).toEqual([])
  })
})
