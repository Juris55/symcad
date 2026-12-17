import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'
import { DRAWING_PARTS } from '../src/renderer/features/geometry/drawingParts'
import {
  GENERATED_DEFAULTS, generatedLabelKey, PARAM_LABEL_KEYS, type GeneratedPartKind,
} from '../src/renderer/features/geometry/standardParts'

/**
 * Names for generated parts are looked up in two catalogs: primitives, gear
 * presets and the sheet-metal bracket live under `ui.*`, the rest under
 * `app.*`, and drawing parts under `ui.drawing_*`. When one of those lookups
 * misses, the browser panel and the properties header fall back to the raw
 * kind (`box`, `bevelGear`, `flywheelHousing`), which has happened before.
 * This test resolves the exact same chain the dialogs use for every kind.
 */
const LANGS = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const

function at(language: string, path: string): unknown {
  const root = (mergedResources[language as keyof typeof mergedResources] as { translation: Record<string, unknown> }).translation
  return path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), root)
}

function text(language: string, path: string): string | undefined {
  const value = at(language, path)
  return typeof value === 'string' && value.trim() ? value : undefined
}

/** The name the part-builder header and model tree show for a generated part. */
function partName(language: string, kind: GeneratedPartKind): string | undefined {
  if ((DRAWING_PARTS as readonly string[]).includes(kind)) return text(language, `ui.drawing_${kind}`)
  const key = generatedLabelKey(kind)
  return text(language, `ui.${key}`) ?? text(language, `app.${key}`)
}

describe('generated part names', () => {
  it('has a translated name for every part builder kind in all eight languages', () => {
    const problems: string[] = []
    for (const kind of Object.keys(GENERATED_DEFAULTS) as GeneratedPartKind[]) {
      // Hinges are built by the hinge tool, which stores its own label key;
      // the generic builder never offers this kind.
      if (kind === 'hinge') continue
      for (const language of LANGS) {
        if (!partName(language, kind)) problems.push(`${language}:${kind}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('never shows a raw camelCase identifier for a drawing part', () => {
    const problems: string[] = []
    for (const language of LANGS) {
      for (const kind of DRAWING_PARTS) {
        const name = partName(language, kind)
        if (!name || name === kind || /^[a-z]+[A-Z]/.test(name)) problems.push(`${language}:${kind}=${name ?? '—'}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('translates the parameter labels used by every kind', () => {
    const problems: string[] = []
    for (const key of Object.values(PARAM_LABEL_KEYS)) {
      for (const language of LANGS) {
        if (!text(language, key)) problems.push(`${language}:${key}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('shows the default library category in the chosen language', () => {
    // Library categories created before the user renames one are stored as
    // "General"; the dialog maps that name to ui.nav_general.
    for (const language of LANGS) {
      expect(text(language, 'ui.nav_general')).toBeTruthy()
    }
    for (const language of LANGS.filter((entry) => entry !== 'en')) {
      expect(text(language, 'ui.nav_general')).not.toBe('General')
    }
  })
})
