import { describe, expect, it } from 'vitest'
import * as ai from '../src/renderer/i18n/ai'
import * as assembly from '../src/renderer/i18n/assembly'
import * as advancedCommands from '../src/renderer/i18n/advancedCommands'
import * as advancedCore from '../src/renderer/i18n/advancedCore'
import * as advancedEngineering from '../src/renderer/i18n/advancedEngineering'
import * as advancedTools from '../src/renderer/i18n/advancedTools'
import * as commands from '../src/renderer/i18n/commands'
import * as library from '../src/renderer/i18n/library'
import * as manufacturing from '../src/renderer/i18n/manufacturing'
import * as manufacturing2 from '../src/renderer/i18n/manufacturing2'
import * as manufacturing3 from '../src/renderer/i18n/manufacturing3'
import * as manufacturing4 from '../src/renderer/i18n/manufacturing4'
import * as manufacturing5 from '../src/renderer/i18n/manufacturing5'
import * as manufacturing6 from '../src/renderer/i18n/manufacturing6'
import * as manufacturing7 from '../src/renderer/i18n/manufacturing7'
import * as manufacturing8 from '../src/renderer/i18n/manufacturing8'
import * as manufacturing9 from '../src/renderer/i18n/manufacturing9'
import * as manufacturing10 from '../src/renderer/i18n/manufacturing10'
import * as manufacturing11 from '../src/renderer/i18n/manufacturing11'
import * as manufacturing12 from '../src/renderer/i18n/manufacturing12'
import * as manufacturing13 from '../src/renderer/i18n/manufacturing13'
import * as manufacturing14 from '../src/renderer/i18n/manufacturing14'
import * as manufacturing15 from '../src/renderer/i18n/manufacturing15'
import * as manufacturing16 from '../src/renderer/i18n/manufacturing16'
import * as manufacturing17 from '../src/renderer/i18n/manufacturing17'
import * as manufacturing18 from '../src/renderer/i18n/manufacturing18'
import * as manufacturing19 from '../src/renderer/i18n/manufacturing19'
import * as manufacturing20 from '../src/renderer/i18n/manufacturing20'
import * as woodColors from '../src/renderer/i18n/woodColors'
import * as sketchVideo from '../src/renderer/i18n/sketchVideo'
import * as solidColors from '../src/renderer/i18n/solidColors'
import * as assemblyTools from '../src/renderer/i18n/assemblyTools'
import * as surfaceTools from '../src/renderer/i18n/surfaceTools'
import * as sheetBom from '../src/renderer/i18n/sheetBom'
import * as fileErrors from '../src/renderer/i18n/fileErrors'
import * as sketchExtras from '../src/renderer/i18n/sketchExtras'
import * as materials from '../src/renderer/i18n/materials'
import * as params from '../src/renderer/i18n/params'
import * as parts from '../src/renderer/i18n/parts'
import * as reference from '../src/renderer/i18n/reference'
import * as report from '../src/renderer/i18n/report'
import * as ribbon from '../src/renderer/i18n/ribbon'
import * as website from '../src/renderer/i18n/website'
import * as sketch from '../src/renderer/i18n/sketch'
import * as solid from '../src/renderer/i18n/solid'
import * as start from '../src/renderer/i18n/start'
import * as tools from '../src/renderer/i18n/tools'
import * as tutorial from '../src/renderer/i18n/tutorial'
import * as ui from '../src/renderer/i18n/ui'
import * as workspace from '../src/renderer/i18n/workspace'
import * as simulation from '../src/renderer/i18n/simulation'

/**
 * Every dictionary ships in the same eight languages. A key added to one
 * language only, or a translation that drops a `{{placeholder}}`, shows up as
 * English text (or as `{{count}}`) in a translated interface, and nobody
 * notices until a user does.
 */
const LANGS = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
const BASE = 'lv'

const modules: Record<string, Record<string, unknown>> = {
  advancedCommands, advancedCore, advancedEngineering, advancedTools, simulation,
  ai, assembly, commands, library, manufacturing, manufacturing2, manufacturing3, manufacturing4, manufacturing5, manufacturing6, manufacturing7, manufacturing8, manufacturing9, manufacturing10, manufacturing11, manufacturing12, manufacturing13, manufacturing14, manufacturing15, manufacturing16, manufacturing17, manufacturing18, manufacturing19, manufacturing20, woodColors, sketchVideo, solidColors, assemblyTools, surfaceTools, sheetBom, sketchExtras, materials, params, parts, reference, ribbon, sketch, solid, start, tools, tutorial, ui, workspace, fileErrors,
}

type Dict = Record<string, string>

/** Every exported language map in a module (they are keyed by language code). */
function dictionaries(module: Record<string, unknown>): Array<[string, Record<string, Dict>]> {
  return Object.entries(module).filter(([, value]) => {
    if (!value || typeof value !== 'object') return false
    const record = value as Record<string, unknown>
    return LANGS.every((lang) => record[lang] && typeof record[lang] === 'object')
  }) as Array<[string, Record<string, Dict>]>
}

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]).sort()

describe('translation dictionaries', () => {
  it('has every key in all eight languages, with the same placeholders', () => {
    const problems: string[] = []
    let dictionariesChecked = 0
    for (const [file, module] of Object.entries(modules)) {
      const found = dictionaries(module)
      if (!found.length) problems.push(`${file}: no language map found`)
      for (const [name, map] of found) {
        dictionariesChecked += 1
        const base = map[BASE]
        for (const lang of LANGS) {
          const dict = map[lang]
          const missing = Object.keys(base).filter((key) => !(key in dict))
          const extra = Object.keys(dict).filter((key) => !(key in base))
          if (missing.length) problems.push(`${file}.${name}.${lang}: missing ${missing.slice(0, 5).join(', ')}`)
          if (extra.length) problems.push(`${file}.${name}.${lang}: extra ${extra.slice(0, 5).join(', ')}`)
          for (const key of Object.keys(base)) {
            if (!(key in dict)) continue
            const expected = placeholders(base[key]).join(',')
            const actual = placeholders(dict[key]).join(',')
            if (expected !== actual) problems.push(`${file}.${name}.${lang}.${key}: placeholders ${actual || '—'} vs ${expected}`)
          }
        }
      }
    }
    expect(dictionariesChecked).toBeGreaterThan(10)
    expect(problems.slice(0, 20)).toEqual([])
  })

  it('never silently overrides a ui key from another module', () => {
    // index.ts spreads every ui module into one flat namespace. A duplicate key
    // in a later module wins without any warning, which once replaced the
    // library dialog's "This category is empty" with a furniture-only message.
    const uiModules: Array<[string, Record<string, Record<string, string>>]> = [
      ['ui', ui.uiResources], ['workspace', workspace.workspaceResources], ['ribbon', ribbon.ribbonResources],
      ['tools', tools.toolResources], ['library', library.libraryResources], ['assembly', assembly.assemblyResources],
      ['materials', materials.materialResources], ['reference', reference.referenceResources], ['params', params.paramResources],
      ['parts', parts.partResources], ['sketch', sketch.sketchResources], ['solid', solid.solidResources],
      ['report', report.reportResources], ['website', website.websiteResources], ['advancedCore', advancedCore.advancedCoreResources],
      ['advancedEngineering', advancedEngineering.advancedEngineeringResources], ['advancedTools', advancedTools.advancedToolsResources],
      ['manufacturing', manufacturing.manufacturingResources], ['manufacturing2', manufacturing2.manufacturing2Resources],
      ['manufacturing3', manufacturing3.manufacturing3Resources], ['manufacturing4', manufacturing4.manufacturing4Resources],
      ['manufacturing5', manufacturing5.manufacturing5Resources], ['manufacturing6', manufacturing6.manufacturing6Resources],
      ['manufacturing7', manufacturing7.manufacturing7Resources], ['manufacturing8', manufacturing8.manufacturing8Resources],
      ['manufacturing9', manufacturing9.manufacturing9Resources], ['manufacturing10', manufacturing10.manufacturing10Resources],
      ['manufacturing11', manufacturing11.manufacturing11Resources], ['manufacturing12', manufacturing12.manufacturing12Resources],
      ['manufacturing13', manufacturing13.manufacturing13Resources], ['manufacturing14', manufacturing14.manufacturing14Resources],
      ['manufacturing15', manufacturing15.manufacturing15Resources], ['manufacturing16', manufacturing16.manufacturing16Resources],
      ['manufacturing17', manufacturing17.manufacturing17Resources], ['manufacturing18', manufacturing18.manufacturing18Resources],
      ['manufacturing19', manufacturing19.manufacturing19Resources], ['manufacturing20', manufacturing20.manufacturing20Resources], ['woodColors', woodColors.woodColorResources],
      ['sketchVideo', sketchVideo.sketchVideoResources], ['solidColors', solidColors.solidColorResources],
      ['assemblyTools', assemblyTools.assemblyToolResources], ['surfaceTools', surfaceTools.surfaceToolResources],
      ['sheetBom', sheetBom.sheetBomResources], ['fileErrors', fileErrors.fileErrorResources], ['sketchExtras', sketchExtras.sketchExtrasResources],
      ['simulation', simulation.simulationResources],
    ]
    const problems: string[] = []
    for (const lang of LANGS) {
      const seen = new Map<string, string>()
      for (const [name, resources] of uiModules) {
        const dict = resources[lang] ?? {}
        for (const key of Object.keys(dict)) {
          const earlier = seen.get(key)
          if (earlier) problems.push(`${lang}: ${key} defined in ${earlier} and ${name}`)
          else seen.set(key, name)
        }
      }
    }
    expect(problems).toEqual([])
  })
})
