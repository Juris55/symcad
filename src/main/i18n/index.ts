import { en } from './en'
import { lv } from './lv'
import { ru } from './ru'
import { de } from './de'
import { uk } from './uk'
import { lt } from './lt'
import { et } from './et'
import { kk } from './kk'

/** The eight interface languages. Kept local so the main process does not import renderer code at runtime. */
export const MAIN_LANGUAGES = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
export type MainLanguage = (typeof MAIN_LANGUAGES)[number]

export function isMainLanguage(value: unknown): value is MainLanguage {
  return typeof value === 'string' && (MAIN_LANGUAGES as readonly string[]).includes(value)
}

/** Map an OS locale (lv-LV, kk-KZ, ...) onto the nearest interface language. */
export function detectMainLanguage(locale: string | undefined): MainLanguage {
  const code = String(locale || '').split(/[-_]/)[0].toLowerCase()
  if (isMainLanguage(code)) return code
  return 'en'
}

type Dict = Record<string, string>

const dictionaries: Record<MainLanguage, Dict> = { lv, ru, en, de, uk, lt, et, kk }

export const MAIN_I18N_DICTIONARIES = dictionaries

/** Replace `{{name}}` placeholders in one translated template. */
export function formatMainText(template: string, values?: Record<string, string | number | undefined>): string {
  if (!values) return template
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    const value = values[name]
    return value === undefined || value === null ? match : String(value)
  })
}

export function mainText(language: MainLanguage, key: string, values?: Record<string, string | number | undefined>): string {
  const template = dictionaries[language]?.[key] ?? en[key]
  if (template === undefined) return key
  return formatMainText(template, values)
}

const FILTER_KEYS: Record<string, string> = {
  stl: 'filter.stlModel',
  obj: 'filter.objModel',
  ply: 'filter.plyMesh',
  glb: 'filter.glbBinary',
  gltf: 'filter.gltf',
  '3mf': 'filter.3mfModel',
  step: 'filter.stepModel',
  stp: 'filter.stepModel',
  iges: 'filter.igesModel',
  igs: 'filter.igesModel',
  dxf: 'filter.dxfDrawing',
  svg: 'filter.svgImage',
  png: 'filter.pngImage',
  jpg: 'filter.jpegImage',
  jpeg: 'filter.jpegImage',
  nc: 'filter.gcode',
  gcode: 'filter.gcode',
  tap: 'filter.gcode',
  csv: 'filter.csvTable',
  json: 'filter.json',
  md: 'filter.markdown',
  html: 'filter.htmlPage',
  txt: 'filter.textFile',
  zip: 'filter.zipArchive',
  pdf: 'filter.pdfDocument',
}

/** The file-type label shown in the native export dialog for an extension. */
export function mainExportFilterName(language: MainLanguage, extension: string): string {
  const ext = extension.toLowerCase()
  const key = FILTER_KEYS[ext]
  if (key) return mainText(language, key)
  return mainText(language, 'filter.genericFile', { ext: ext.toUpperCase() })
}
