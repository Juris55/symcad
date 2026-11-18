import { DRAWING_DEFAULTS } from './drawingParts'
import type { GeneratedMeta, GeneratedParams, GeneratedPartKind } from './standardParts'

/** The three belt pulleys from the supplied drawings, kept parametric. */
export type PulleyPresetKind = 'timing40' | 'v3' | 'v5'

export const PULLEY_PRESETS: PulleyPresetKind[] = ['timing40', 'v3', 'v5']

export function pulleyPresetGenerator(kind: PulleyPresetKind): { kind: GeneratedPartKind; params: GeneratedParams; meta: GeneratedMeta } {
  if (kind === 'timing40') {
    return { kind: 'pulley', params: { teeth: 40, pitch: 2, width: 7, bore: 8, diameter: 27.5 }, meta: { type: 'timing' } }
  }
  if (kind === 'v3') return { kind: 'vBeltPulley', params: { ...DRAWING_DEFAULTS.vBeltPulley }, meta: {} }
  return { kind: 'wormPulley', params: { ...DRAWING_DEFAULTS.wormPulley }, meta: {} }
}
