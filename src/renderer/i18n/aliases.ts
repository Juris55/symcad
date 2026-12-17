import { mergedResources } from './index'
import type { SupportedLanguage } from './resources'

const languages = Object.keys(mergedResources) as SupportedLanguage[]

function read(language: SupportedLanguage, path: string): string | undefined {
  let node: unknown = mergedResources[language]?.translation
  for (const part of path.split('.')) {
    if (!node || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}

/**
 * All translations of one key, joined for keyword matching.
 *
 * The command palette used to search the active language only, so a Latvian UI
 * could not find "Chamfer" and an English one could not find "Šķautņot".
 */
function leaves(node: unknown, path: string[] = [], out: Array<[string, string]> = []): Array<[string, string]> {
  if (typeof node === 'string') out.push([path.join('.'), node])
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) leaves(value, [...path, key], out)
  }
  return out
}

/**
 * Values that are names, codes, standards or units, not interface text.
 *
 * They stay the same in every language, so counting them as untranslated
 * would make a complete language look incomplete.
 */
const TECHNICAL_VALUES = new Set([
  'SymCad', 'mm', 'kg', 'AI', 'X', 'Y', 'Z',
  'STEP', 'IGES', 'STEP / IGES', 'B-Rep', 'CAM', 'RSS', 'FEA', 'CNC', 'CAD', '3D',
  'STL', 'DXF', 'SVG', 'PDF', 'PNG', 'QR', 'HPL', 'GD&T',
  'GRBL', 'LinuxCNC', 'Mach3', 'FANUC',
  'MDF', 'HDF', 'OSB', 'ABS',
])

/** Brands, standards, dimensions and placeholder-only strings. */
const TECHNICAL_PATTERNS = [
  /^(?:SymCad|Oshkosh|Blum|Häfele|Hafele|Hettich|GTV|Lamello|Volpato|CLIP TOP|AVENTOS|TANDEM|MOVENTO|LEGRABOX|METABOX|TANDEMBOX|MERIVOBOX|Minifix|Rafix|Genifix|Cabineo|GRBL|LinuxCNC|Mach3|FANUC)\b/i,
  /^(?:ISO|DIN|EN|IEC|ASTM|ANSI|JIS|GB)\s*\d/i,
  /^\d+(?:[.,]\d+)?\s*(?:×|x)\s*\d+(?:[.,]\d+)?(?:\s*mm)?$/i,
  /^\d+(?:[.,]\d+)?$/,
  /^Ø\d/i,
  /^M\d+(?:[.,]\d+)?$/i,
  /^\{\{[^}]+\}\}(?:\s*[/·:,\-×]\s*\{\{[^}]+\}\})*(?:\s*(?:s|mm|kg|°|%))?$/,
  /^[A-Z]$/,
]

function isTranslatable(value: string): boolean {
  const text = value.trim()
  if (!text) return false
  if (TECHNICAL_VALUES.has(text)) return false
  return !TECHNICAL_PATTERNS.some((pattern) => pattern.test(text))
}

/**
 * Share of translatable interface strings that this language provides.
 *
 * Technical names, brands, standards, units, dimensions and placeholder-only
 * strings are not translatable, so they stay out of the denominator. A string
 * that is legitimately the same in English and the target language (for example
 * German "Material" or Estonian "Laser") still counts as translated; only a
 * missing or empty string is a gap.
 */
export function translationCoverage(language: SupportedLanguage): number {
  // English is the reference language, so it is always fully covered.
  if (language === 'en') return 100
  const english = leaves(mergedResources.en?.translation).filter(([, value]) => isTranslatable(value))
  if (!english.length) return 100
  const own = new Map(leaves(mergedResources[language]?.translation))
  const translated = english.filter(([path]) => {
    const local = own.get(path)
    return typeof local === 'string' && local.trim().length > 0
  }).length
  return Math.round((translated / english.length) * 100)
}

export function translatedAliases(path: string): string {
  const seen = new Set<string>()
  for (const language of languages) {
    const value = read(language, path)
    if (value) seen.add(value)
  }
  return [...seen].join(' ')
}
