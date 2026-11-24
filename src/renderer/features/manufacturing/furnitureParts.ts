import type { FurnitureFeature, FurniturePart } from './furniture'

/**
 * Ready-made cabinet parts with their joinery already placed.
 *
 * A joiner does not start from an empty plate: a cabinet side already has its
 * 32 mm shelf-pin rows, its confirmat holes to the front edge and its dowels to
 * the base; a door has its hinge cups. The presets make those real, so the CAM
 * output is a complete program for a furniture part rather than a demo.
 */
export interface FurniturePreset {
  id: string
  labelKey: string
  material: string
  width: number
  depth: number
  thickness: number
  features: FurnitureFeature[]
}

const feature = (id: string, kind: FurnitureFeature['kind'], x: number, y: number, extra: Partial<FurnitureFeature> = {}): FurnitureFeature =>
  ({ id, kind, x, y, ...extra })

export const FURNITURE_PRESETS: FurniturePreset[] = [
  {
    id: 'cabinetSide',
    labelKey: 'ui.furn_preset_side',
    material: 'melamine', width: 2000, depth: 560, thickness: 18,
    features: [
      feature('sp-left', 'shelfPin', 37, 200, { count: 10, spacing: 32 }),
      feature('sp-right', 'shelfPin', 523, 200, { count: 10, spacing: 32 }),
      feature('cf-1', 'confirmat', 120, 0, { setup: 'side-front' }),
      feature('cf-2', 'confirmat', 520, 0, { setup: 'side-front' }),
      feature('cf-3', 'confirmat', 920, 0, { setup: 'side-front' }),
      feature('cf-4', 'confirmat', 1320, 0, { setup: 'side-front' }),
      feature('cf-5', 'confirmat', 1720, 0, { setup: 'side-front' }),
      feature('dwl-base', 'dowel', 100, 540, { count: 2, spacing: 360 }),
      feature('groove-back', 'groove', 0, 540, { setup: 'top', length: 2000, width: 4, depth: 8, angle: 90 }),
    ],
  },
  {
    id: 'shelf',
    labelKey: 'ui.furn_preset_shelf',
    material: 'melamine', width: 560, depth: 500, thickness: 18,
    features: [
      feature('sp-bore', 'shelfPin', 40, 40, { count: 2, spacing: 480 }),
      feature('dwl-left', 'dowel', 60, 0, { setup: 'side-back', count: 2, spacing: 440 }),
      feature('dwl-right', 'dowel', 60, 0, { setup: 'side-front', count: 2, spacing: 440 }),
    ],
  },
  {
    id: 'door',
    labelKey: 'ui.furn_preset_door',
    material: 'mdf', width: 700, depth: 400, thickness: 18,
    features: [
      feature('cup-1', 'hingeCup', 22, 100),
      feature('cup-2', 'hingeCup', 22, 550),
      feature('plate-1', 'hingePlate', 22, 100, { setup: 'side-front' }),
      feature('plate-2', 'hingePlate', 22, 550, { setup: 'side-front' }),
      feature('handle', 'handleHole', 650, 200, { diameter: 5, depth: 18 }),
      feature('flutes', 'flutePattern', 120, 40, { length: 300, count: 8, spacing: 260 }),
      feature('profile', 'doorProfile', 0, 0, { angle: 90 }),
    ],
  },
  {
    id: 'drawerFront',
    labelKey: 'ui.furn_preset_drawer',
    material: 'mdf', width: 700, depth: 200, thickness: 18,
    features: [
      feature('handle-1', 'handleHole', 320, 60, { diameter: 5, depth: 18 }),
      feature('handle-2', 'handleHole', 380, 60, { diameter: 5, depth: 18 }),
      feature('waves', 'wavePattern', 60, 20, { length: 580, count: 4, spacing: 160 }),
      feature('profile', 'doorProfile', 0, 0, { angle: 90 }),
    ],
  },
  {
    id: 'worktop',
    labelKey: 'ui.furn_preset_worktop',
    material: 'solidOak', width: 1200, depth: 600, thickness: 38,
    features: [
      feature('dwl-1', 'dowel', 100, 300, { setup: 'side-right', count: 4, spacing: 250 }),
      feature('dwl-2', 'dowel', 1100, 300, { setup: 'side-left', count: 4, spacing: 250 }),
      feature('rebate', 'edgeRebate', 0, 40, { length: 1200, width: 12, depth: 10, angle: 90 }),
      feature('logo', 'engraveLogo', 500, 500),
    ],
  },
  {
    id: 'backPanel',
    labelKey: 'ui.furn_preset_back',
    material: 'hdf', width: 1960, depth: 550, thickness: 6,
    features: [
      feature('logo', 'engraveLogo', 780, 400, { length: 400, width: 120 }),
      feature('lattice', 'latticePattern', 100, 100, { count: 6, spacing: 700, angle: 45 }),
    ],
  },
]

export function furniturePresetById(id: string): FurniturePreset {
  return FURNITURE_PRESETS.find((preset) => preset.id === id) ?? FURNITURE_PRESETS[0]
}

export function presetPart(preset: FurniturePreset): FurniturePart {
  return { width: preset.width, depth: preset.depth, thickness: preset.thickness, material: preset.material }
}
