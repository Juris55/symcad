import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'
import { FEATURE_CATALOG } from '../src/renderer/features/manufacturing/furniture'
import {
  CONNECTOR_SYSTEMS, DRAWER_SYSTEMS, HINGE_SYSTEMS, LIFT_SYSTEMS, PROFILE_HANDLES,
} from '../src/renderer/features/manufacturing/furnitureHardware'
import { buildFurnitureProject, FURNITURE_PROJECTS } from '../src/renderer/features/manufacturing/furnitureProjects'
import { RIBBON_TABS, TAB_GROUPS } from '../src/renderer/components/ribbon/commands'
import { assembledProjectGroups } from '../src/renderer/features/manufacturing/furnitureProjectGeometry'
import { TOOLS } from '../src/renderer/features/manufacturing/toolLibrary'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(tsx?|ts)$/.test(name)) out.push(path)
  }
  return out
}

/** `t('ui.foo')`, `tx('foo')` and static template keys. */
function usedKeys(files: string[]): Set<string> {
  const keys = new Set<string>()
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(/\btx\(\s*['"`]([A-Za-z0-9_.]+)['"`]/g)) keys.add(match[1])
    for (const match of text.matchAll(/\bt\(\s*['"`]([A-Za-z0-9_.]+)['"`]/g)) keys.add(match[1])
  }
  return keys
}

function resolve(language: string, key: string): unknown {
  const root = mergedResources[language as keyof typeof mergedResources].translation as unknown as Record<string, unknown>
  const path = key.startsWith('ui.') || key.startsWith('app.') || key.startsWith('start.') || key.startsWith('ai.') ? key : `ui.${key}`
  return path.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), root)
}

const files = [
  ...walk('src/renderer/components/manufacturing'),
  ...walk('src/renderer/components/advanced'),
  ...walk('src/renderer/components/ribbon'),
]

const TABS = ['brep', 'cam', 'furniture', 'project', 'labels', 'laser', 'simulation', 'import', 'nesting', 'sheet', 'mates', 'bom', 'clash', 'tolerance', 'cost', 'audit', 'analysis', 'macro', 'settings']
const ADVANCED_TABS = ['exchange', 'drawings', 'kinematics', 'fea', 'standards', 'fits', 'ai', 'config', 'surface', 'script', 'history', 'tnp']

const dynamicKeys = [
  ...TABS.map((tab) => `man_tab_${tab}`),
  ...ADVANCED_TABS.map((tab) => `adv_tab_${tab}`),
  ...['all', 'drill', 'mill', 'laser'].map((process) => `sim_process_${process}`),
  ...['cut', 'engrave', 'mark'].map((mode) => `laser_mode_${mode}`),
  ...['coincident', 'concentric', 'distance', 'angle', 'gear'].map((mate) => `man_mate_${mate}`),
  ...['added', 'removed', 'changed'].map((change) => `man_${change}`),
  ...[...new Set(TOOLS.map((tool) => tool.kind))].map((kind) => `toolkind_${kind}`),
  ...['down', 'up', 'x', 'z'].map((direction) => `fea_dir_${direction}`),
  ...['bottom', 'left', 'right'].map((fixture) => `fea_fix_${fixture}`),
  ...[...new Set(FURNITURE_PROJECTS.flatMap((entry) => assembledProjectGroups(buildFurnitureProject(entry.id)).map((group) => `project_group_${group.key}`)))],
  // Skeleton view dialog picks its labels and descriptions by mode name.
  ...['shaded', 'xray', 'skeleton', 'wireframe', 'ghost'].flatMap((mode) => {
    const name = mode[0].toUpperCase() + mode.slice(1)
    return [`app.skeleton${name}`, `app.skeleton${name}Desc`]
  }),
  'app.skeletonTitle', 'app.skeletonHint', 'app.skeletonClose', 'app.skeletonActive',
  'app.viewportModeShaded', 'app.viewportModeWireframe', 'app.viewportModeGhost',
]

const dataKeys = [
  ...FEATURE_CATALOG.map((entry) => entry.labelKey),
  ...HINGE_SYSTEMS.map((entry) => entry.labelKey),
  ...DRAWER_SYSTEMS.map((entry) => entry.labelKey),
  ...LIFT_SYSTEMS.map((entry) => entry.labelKey),
  ...CONNECTOR_SYSTEMS.map((entry) => entry.labelKey),
  ...PROFILE_HANDLES.map((entry) => entry.labelKey),
  ...FURNITURE_PROJECTS.map((entry) => entry.nameKey),
  'ui.hw_genifix', 'ui.hw_cabineo',
]

describe('Tools and Manufacturing translations', () => {
  it('has every used label in all eight languages', () => {
    const ribbonKeys = RIBBON_TABS.flatMap((tab) => TAB_GROUPS[tab].flatMap((group) => [
      `app.${group.caption}`,
      ...group.entries.map((entry) => `app.${entry.key}`),
    ]))
    const keys = [...usedKeys(files), ...dataKeys, ...ribbonKeys, ...dynamicKeys]
    const missing: string[] = []
    for (const key of keys) {
      for (const language of LANGUAGES) {
        const value = resolve(language, key)
        if (typeof value !== 'string' || !value.trim()) missing.push(`${language}:${key}`)
      }
    }
    if (missing.length) console.log('MISSING', missing.length, missing.slice(0, 80))
    expect(missing).toEqual([])
  })

  it('does not leave English feature labels in another language', () => {
    const keys = [
      'ui.ft_boss', 'ui.nav_updates', 'ui.layout_panels',
      'app.sweep', 'app.loft', 'app.surfaceSweep', 'app.surfaceLoft',
      'app.partBuilder', 'app.recognise',
    ]
    const leftovers: string[] = []
    for (const key of keys) {
      const english = resolve('en', key)
      for (const language of LANGUAGES) {
        if (language === 'en') continue
        const value = resolve(language, key)
        if (typeof value === 'string' && value === english) leftovers.push(`${language}:${key}=${value}`)
      }
    }
    expect(leftovers).toEqual([])
  })

  it('reports English text left inside a translation', () => {
    const ribbonAll = RIBBON_TABS.flatMap((tab) => TAB_GROUPS[tab].flatMap((group) => [
      `app.${group.caption}`,
      ...group.entries.map((entry) => `app.${entry.key}`),
    ]))
    const keys = [...usedKeys(files), ...dataKeys, ...ribbonAll]
    const technical = /^(CNC|ABS|QR|G-?code|Minifix|Rafix|GRBL|DXF|STL|STEP|IGES|Ø|M\d|T\d|\d)/i
    const english = new Set<string>()
    for (const key of keys) {
      const value = resolve('en', key)
      if (typeof value === 'string') english.add(value)
    }
    const product = /CLIP TOP|AVENTOS|TANDEM|MOVENTO|LEGRABOX|METABOX|TANDEMBOX|MERIVOBOX|Rafix|Minifix|Genifix|Cabineo|CNC|ABS|QR|GRBL|DXF|G-?code|ISO|DIN|HDF|MDF|LED|USB|PDF|CSV|SVG|HTML/i
    for (const language of LANGUAGES) {
      if (language === 'en') continue
      const suspects: string[] = []
      for (const key of keys) {
        const value = resolve(language, key)
        if (typeof value !== 'string' || technical.test(value) || product.test(value)) continue
        if (english.has(value) && value.length > 4 && / /.test(value)) suspects.push(`${language}:${key}=${value}`)
      }
      if (suspects.length) console.log('ENGLISH_LEFT', language, suspects.length, suspects.slice(0, 60))
    }
  })

  it('has no untranslated multi-word UI string in any of the eight languages', () => {
    // Single words are often legitimate cognates or units, but a whole English
    // sentence left in another language is always a packaging mistake. Only
    // product names and the three genuine cognates below may stay identical.
    const flatten = (node: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> => {
      if (typeof node === 'string') out.set(prefix, node)
      else if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
          flatten(value, prefix ? `${prefix}.${key}` : key, out)
        }
      }
      return out
    }
    const catalogues = Object.fromEntries(
      LANGUAGES.map((language) => [language, flatten(mergedResources[language].translation)]),
    )
    const allowed = new Set([
      // Shared furniture hardware product names.
      'ui.hw_hinge_cliptop110', 'ui.hw_hinge_cliptop71b',
      'ui.hw_lift_aventos_hf', 'ui.hw_lift_aventos_hl', 'ui.hw_lift_aventos_hk',
      'ui.hw_connector_cabineo',
      // German "Position, mm" and Estonian "Mass, kg" are correct native words.
      'ui.project_part_position', 'ui.adv_draw_mass',
    ])
    const multiword = /[A-Za-zÀ-ž]{3,}[\s,.;:–—-]+[A-Za-zÀ-ž]{2,}/
    const untranslated: string[] = []
    for (const language of LANGUAGES) {
      if (language === 'en') continue
      for (const [key, value] of catalogues[language]) {
        if (allowed.has(key) || !multiword.test(value)) continue
        if (value === catalogues.en.get(key)) untranslated.push(`${language}:${key}=${JSON.stringify(value)}`)
      }
    }
    expect(untranslated).toEqual([])
  })

  it('describes every skeleton view in all eight languages', () => {
    const catalogues = Object.fromEntries(LANGUAGES.map((language) => [
      language,
      mergedResources[language].translation as unknown as { app: Record<string, string> },
    ]))
    const keys = [
      'skeletonTitle', 'skeletonHint', 'skeletonClose', 'skeletonActive',
      'viewportModeXray', 'viewportModeSkeleton',
      ...['Shaded', 'Xray', 'Skeleton', 'Wireframe', 'Ghost'].flatMap((name) => [
        `skeleton${name}`, `skeleton${name}Desc`,
      ]),
    ]
    const missing: string[] = []
    const copiedEnglish: string[] = []
    for (const language of LANGUAGES) {
      for (const key of keys) {
        const value = catalogues[language].app[key]
        if (typeof value !== 'string' || !value.trim()) missing.push(`${language}:app.${key}`)
        if (language !== 'en' && key.endsWith('Desc') && value === catalogues.en.app[key]) {
          copiedEnglish.push(`${language}:app.${key}`)
        }
      }
    }
    expect(missing).toEqual([])
    expect(copiedEnglish).toEqual([])
    for (const language of LANGUAGES) {
      const descriptions = ['Shaded', 'Xray', 'Skeleton', 'Wireframe', 'Ghost']
        .map((name) => catalogues[language].app[`skeleton${name}Desc`])
      expect(new Set(descriptions).size, language).toBe(5)
    }
  })

  it('has no Latvian-only letters left in the other seven languages', () => {
    const flatten = (node: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> => {
      if (typeof node === 'string') out.set(prefix, node)
      else if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
          flatten(value, prefix ? `${prefix}.${key}` : key, out)
        }
      }
      return out
    }
    const latvianOnly = /[āēģīķļņ]/i
    const leaks: string[] = []
    for (const language of LANGUAGES) {
      if (language === 'lv') continue
      for (const [key, value] of flatten(mergedResources[language].translation)) {
        // The native language name "Latviešu" is intentionally shown as-is in
        // every language picker; every other Latvian-only spelling is a leak.
        if (latvianOnly.test(value.replace(/Latviešu/g, ''))) leaks.push(`${language}:${key}=${JSON.stringify(value).slice(0, 160)}`)
      }
    }
    expect(leaks).toEqual([])
  })
})
