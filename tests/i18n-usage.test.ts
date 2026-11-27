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
})
