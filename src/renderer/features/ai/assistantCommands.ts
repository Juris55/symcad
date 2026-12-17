import type { BufferGeometry } from 'three'
import type { FeatureOp } from '../geometry/featureTree'
import { repairFeatureTree } from '../geometry/stableFeatures'
import { bestPrintOrientation, type PrintOrientation } from '../analysis/printability'
import type { GeneratedPartKind, GeneratedParams } from '../geometry/standardParts'

/**
 * Text commands for the extended AI assistant.
 *
 * These commands work without a network: a local parser understands "sketch a
 * rectangle 80x50", "repair the feature tree" and "optimise for printing", and
 * calls the same geometry, TNP and print-analysis code the rest of the app
 * uses. Free-form questions still go to the configured AI endpoint through the
 * existing AI dialog.
 */
export interface AssistantMesh {
  id: string
  name: string
  geometry: BufferGeometry
  features?: FeatureOp[]
}

export interface AssistantContext {
  meshes: AssistantMesh[]
  selectedId?: string
}

export interface AssistantSketch {
  kind: GeneratedPartKind
  params: GeneratedParams
  meta: Record<string, string>
}

export type AssistantResult =
  | { kind: 'sketch'; name: string; part: AssistantSketch; messageKey: string }
  | { kind: 'repair'; meshId: string; ops: FeatureOp[]; repaired: string[]; messageKey: string }
  | { kind: 'print'; meshId: string; orientation: PrintOrientation; messageKey: string }
  | { kind: 'message'; messageKey: string }

export const ASSISTANT_SUGGESTIONS: Array<{ promptKey: string; example: string }> = [
  { promptKey: 'ui.adv_ai_example_sketch', example: 'Skice: taisnstūris 80x50, augstums 10' },
  { promptKey: 'ui.adv_ai_example_circle', example: 'Skice: aplis d=25, augstums 6' },
  { promptKey: 'ui.adv_ai_example_gear', example: 'Zobrats z=20 m=2 biezums 8' },
  { promptKey: 'ui.adv_ai_example_repair', example: 'Salabot operāciju koku' },
  { promptKey: 'ui.adv_ai_example_print', example: 'Optimizēt 3D drukāšanai bez atbalstiem' },
]

const num = (text: string, patterns: RegExp[]): number | undefined => {
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (match) {
      const value = Number(match[1].replace(',', '.'))
      if (Number.isFinite(value)) return value
    }
  }
  return undefined
}

const SKETCH_WORDS = /(skic|sketch|eskiz|эскиз|ескіз|skizze|visand|brėžin)/
const REPAIR_WORDS = /(salab|labot|sakārt|fix|repair|почин|исправ|виправ|repar|korrigier|taisyt|taisī|taiso|parand|түзет)/
const PRINT_WORDS = /(druk|druck|print|spausd|atram|печат|друк|3d|atbalst|support|stütz|басып|тірек)/
const GEAR_WORDS = /(zobrat|gear|шестерн|zahnrad|krumpliarat|hammasrat|тісті)/
const PROFILE_WORDS: Array<{ profile: string; pattern: RegExp }> = [
  { profile: 'circle', pattern: /(apl|circle|окруж|круг|коло|kreis|apskrit|ring|шеңбер)/ },
  { profile: 'slot', pattern: /(grop|slot|паз|langloch|griovel)/ },
  { profile: 'ellipse', pattern: /(elips|эллипс|ellipse)/ },
  { profile: 'polygon', pattern: /(daudzstūr|polygon|многоуг|hexagon|sešstūr|hulknurk|көпбұрыш)/ },
  { profile: 'square', pattern: /(kvadrāt|square|квадрат)/ },
  { profile: 'rect', pattern: /(taisnstūr|rectangle|прямоуг|прямокут|rechteck|stačiakamp|ristkülik|тіктөрт)/ },
]

/** Execute one local assistant command. */
export function runAssistantCommand(text: string, context: AssistantContext): AssistantResult {
  const input = text.trim()
  const lower = input.toLowerCase().replace(/\s+/g, ' ')
  const selected = context.meshes.find((mesh) => mesh.id === context.selectedId) ?? context.meshes[0]

  if (REPAIR_WORDS.test(lower)) {
    if (!selected?.features?.length) return { kind: 'message', messageKey: 'ui.adv_ai_no_features' }
    const repaired = repairFeatureTree(selected.features)
    return {
      kind: 'repair',
      meshId: selected.id,
      ops: repaired.ops,
      repaired: repaired.repaired,
      messageKey: repaired.repaired.length ? 'ui.adv_ai_repaired' : 'ui.adv_ai_repair_clean',
    }
  }

  if (PRINT_WORDS.test(lower)) {
    if (!selected) return { kind: 'message', messageKey: 'ui.adv_ai_no_selection' }
    const orientation = bestPrintOrientation(selected.geometry)
    return { kind: 'print', meshId: selected.id, orientation, messageKey: 'ui.adv_ai_print_done' }
  }

  const profile = PROFILE_WORDS.find((entry) => entry.pattern.test(lower))
  if (SKETCH_WORDS.test(lower) || (profile && /\d/.test(lower)) || GEAR_WORDS.test(lower)) {
    const gearRequested = GEAR_WORDS.test(lower)
    const pair = /(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/.exec(lower)
    const first = pair ? Number(pair[1].replace(',', '.')) : undefined
    const second = pair ? Number(pair[2].replace(',', '.')) : undefined
    const diameter = num(lower, [/(?:d|diameter|diametr\w*|диаметр\w*|діаметр\w*|durchmesser|skersmuo|läbimõõt)\s*=?\s*(\d+(?:[.,]\d+)?)/, /ø\s*(\d+(?:[.,]\d+)?)/])
    const height = num(lower, [/(?:h|height|augstum\w*|высот\w*|висот\w*|höhe|aukšt\w*|kõrgus|биіктік)\s*=?\s*(\d+(?:[.,]\d+)?)/]) ?? 10
    const teeth = num(lower, [/(?:z|zob\w*|teeth|зуб\w*|zähne|dant\w*|hamb\w*|тіс)\s*=?\s*(\d+(?:[.,]\d+)?)/])
    const moduleSize = num(lower, [/(?:m|modul\w*|модул\w*|moodul)\s*=?\s*(\d+(?:[.,]\d+)?)/])

    if (gearRequested) {
      const params: GeneratedParams = {
        teeth: Math.max(6, Math.round(teeth ?? 20)),
        module: Math.max(0.2, moduleSize ?? 2),
        thickness: Math.max(0.5, height),
        bore: Math.max(1, diameter ?? 8),
      }
      return {
        kind: 'sketch',
        name: `Gear z${Math.round(params.teeth)} m${params.module}`,
        part: { kind: 'gear', params, meta: { type: 'spur' } },
        messageKey: 'ui.adv_ai_sketch_done',
      }
    }

    const width = profile?.profile === 'circle' ? (diameter ?? 40) : (first ?? diameter ?? 80)
    const depth = profile?.profile === 'circle' ? (diameter ?? 40) : (second ?? width)
    const sides = profile?.profile === 'polygon' ? 6 : profile?.profile === 'circle' ? 32 : 4
    const params: GeneratedParams = { width, depth, height: Math.max(0.5, height), sides }
    return {
      kind: 'sketch',
      name: `Sketch ${Math.round(width)}×${Math.round(depth)}`,
      part: { kind: 'sketch', params, meta: { plane: 'xz', profile: profile?.profile ?? 'rect' } },
      messageKey: 'ui.adv_ai_sketch_done',
    }
  }

  return { kind: 'message', messageKey: 'ui.adv_ai_help' }
}
