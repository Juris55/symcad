import type { FurnitureFeature, FurniturePart } from './furniture'

/**
 * Ready-made cabinet parts with their joinery already placed.
 *
 * A joiner does not start from an empty plate: a cabinet side already has its
 * 32 mm shelf-pin rows, its confirmat holes to the front edge and its dowels to
 * the base; a door has its hinge cups. The presets make those real, so the CAM
 * output is a complete program for a furniture part rather than a demo.
 *
 * The family covers a whole carcass: the plinth under a kitchen run, the left,
 * right and middle sides, a top, a middle and a bottom shelf, and a left and a
 * right door. The left and right versions are mirrors of each other (hinge
 * side, handle side, drawer-slide side), which is exactly how a shop orders
 * them as two separate programs.
 */
export type FurniturePresetGroup = 'carcass' | 'doors' | 'shelves' | 'other'

export interface FurniturePreset {
  id: string
  labelKey: string
  /** Menu group: cabinet body, fronts, shelves or the remaining shop parts. */
  group: FurniturePresetGroup
  material: string
  width: number
  height: number
  thickness: number
  features: FurnitureFeature[]
}

export const FURNITURE_PRESET_GROUPS: Array<{ id: FurniturePresetGroup; labelKey: string }> = [
  { id: 'carcass', labelKey: 'ui.furn_preset_group_carcass' },
  { id: 'doors', labelKey: 'ui.furn_preset_group_doors' },
  { id: 'shelves', labelKey: 'ui.furn_preset_group_shelves' },
  { id: 'other', labelKey: 'ui.furn_preset_group_other' },
]

const feature = (id: string, kind: FurnitureFeature['kind'], x: number, y: number, extra: Partial<FurnitureFeature> = {}): FurnitureFeature =>
  ({ id, kind, x, y, ...extra })

export const FURNITURE_PRESETS: FurniturePreset[] = [
  {
    id: 'cabinetSide',
    labelKey: 'ui.furn_preset_side',
    group: 'carcass',
    material: 'melamine', width: 2000, height: 560, thickness: 18,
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
    id: 'sideLeft',
    labelKey: 'ui.furn_preset_side_left',
    group: 'carcass',
    material: 'melamine', width: 2000, height: 560, thickness: 18,
    features: [
      feature('sp-a', 'shelfPin', 37, 180, { count: 11, spacing: 32 }),
      feature('sp-b', 'shelfPin', 523, 180, { count: 11, spacing: 32 }),
      feature('cf-front-1', 'confirmat', 160, 0, { setup: 'side-front' }),
      feature('cf-front-2', 'confirmat', 700, 0, { setup: 'side-front' }),
      feature('cf-front-3', 'confirmat', 1240, 0, { setup: 'side-front' }),
      feature('dwl-base', 'dowel', 90, 540, { count: 3, spacing: 300 }),
      feature('dwl-top', 'dowel', 90, 0, { count: 3, spacing: 300 }),
      feature('slide-left', 'drawerSlide', 60, 120, { setup: 'side-left', count: 3, spacing: 96 }),
      feature('groove-back', 'groove', 0, 540, { length: 2000, width: 4, depth: 8, angle: 90 }),
    ],
  },
  {
    id: 'sideRight',
    labelKey: 'ui.furn_preset_side_right',
    group: 'carcass',
    material: 'melamine', width: 2000, height: 560, thickness: 18,
    features: [
      feature('sp-a', 'shelfPin', 37, 180, { count: 11, spacing: 32 }),
      feature('sp-b', 'shelfPin', 523, 180, { count: 11, spacing: 32 }),
      feature('cf-front-1', 'confirmat', 160, 0, { setup: 'side-front' }),
      feature('cf-front-2', 'confirmat', 700, 0, { setup: 'side-front' }),
      feature('cf-front-3', 'confirmat', 1240, 0, { setup: 'side-front' }),
      feature('dwl-base', 'dowel', 90, 540, { count: 3, spacing: 300 }),
      feature('dwl-top', 'dowel', 90, 0, { count: 3, spacing: 300 }),
      feature('slide-right', 'drawerSlide', 501, 120, { setup: 'side-right', count: 3, spacing: 96 }),
      feature('groove-back', 'groove', 0, 540, { length: 2000, width: 4, depth: 8, angle: 90 }),
    ],
  },
  {
    id: 'sideMiddle',
    labelKey: 'ui.furn_preset_side_middle',
    group: 'carcass',
    material: 'melamine', width: 2000, height: 500, thickness: 18,
    features: [
      feature('sp-a', 'shelfPin', 37, 180, { count: 11, spacing: 32 }),
      feature('sp-b', 'shelfPin', 463, 180, { count: 11, spacing: 32 }),
      feature('cf-front', 'confirmat', 300, 0, { setup: 'side-front' }),
      feature('cf-back', 'confirmat', 300, 0, { setup: 'side-back' }),
      feature('dwl-base', 'dowel', 80, 480, { count: 3, spacing: 320 }),
      feature('minifix-a', 'minifix', 120, 40, { count: 3, spacing: 640 }),
      feature('minifix-b', 'minifix', 120, 420, { count: 3, spacing: 640 }),
    ],
  },
  {
    id: 'plinth',
    labelKey: 'ui.furn_preset_plinth',
    group: 'carcass',
    material: 'melamine', width: 2000, height: 100, thickness: 18,
    features: [
      feature('foot-holes', 'dowel', 200, 50, { count: 5, spacing: 400, depth: 16 }),
      feature('clip-front', 'confirmat', 300, 0, { setup: 'side-front', count: 3, spacing: 700 }),
      feature('vent', 'groove', 200, 50, { length: 1600, width: 6, depth: 6, angle: 0 }),
      feature('rebate-top', 'edgeRebate', 0, 60, { length: 2000, width: 10, depth: 6, angle: 90 }),
    ],
  },
  {
    id: 'topRailFlat',
    labelKey: 'ui.furn_preset_rail_flat',
    group: 'carcass',
    material: 'melamine', width: 800, height: 80, thickness: 18,
    features: [
      // Worktop screws every 160 mm into the rail face.
      feature('screw-top', 'dowel', 40, 40, { count: 5, spacing: 160, diameter: 4, depth: 12 }),
      feature('cf-left', 'confirmat', 100, 0, { setup: 'side-front' }),
      feature('cf-right', 'confirmat', 700, 0, { setup: 'side-front' }),
      // The back panel screws into the rear rail.
      feature('back-screws', 'dowel', 60, 62, { count: 4, spacing: 200, diameter: 3, depth: 10 }),
    ],
  },
  {
    id: 'topRailUpright',
    labelKey: 'ui.furn_preset_rail_upright',
    group: 'carcass',
    material: 'melamine', width: 800, height: 100, thickness: 18,
    features: [
      feature('screw-top', 'dowel', 40, 50, { count: 5, spacing: 160, diameter: 4, depth: 12 }),
      feature('cf-left', 'confirmat', 100, 0, { setup: 'side-front' }),
      feature('cf-right', 'confirmat', 700, 0, { setup: 'side-front' }),
      feature('back-screws', 'dowel', 60, 80, { count: 4, spacing: 200, diameter: 3, depth: 10 }),
    ],
  },
  {
    id: 'shelf',
    labelKey: 'ui.furn_preset_shelf',
    group: 'shelves',
    material: 'melamine', width: 560, height: 500, thickness: 18,
    features: [
      feature('sp-bore', 'shelfPin', 40, 40, { count: 2, spacing: 420 }),
      feature('dwl-left', 'dowel', 60, 0, { setup: 'side-back', count: 2, spacing: 440 }),
      feature('dwl-right', 'dowel', 60, 0, { setup: 'side-front', count: 2, spacing: 440 }),
    ],
  },
  {
    id: 'shelfTop',
    labelKey: 'ui.furn_preset_shelf_top',
    group: 'shelves',
    material: 'melamine', width: 560, height: 500, thickness: 18,
    features: [
      feature('dwl-left', 'dowel', 50, 40, { count: 2, spacing: 420 }),
      feature('dwl-right', 'dowel', 510, 40, { count: 2, spacing: 420 }),
      feature('groove-back', 'groove', 0, 470, { length: 560, width: 4, depth: 8, angle: 0 }),
      feature('minifix', 'minifix', 160, 60, { count: 2, spacing: 240 }),
    ],
  },
  {
    id: 'shelfMiddle',
    labelKey: 'ui.furn_preset_shelf_middle',
    group: 'shelves',
    material: 'melamine', width: 560, height: 500, thickness: 18,
    features: [
      feature('dwl-left', 'dowel', 50, 40, { count: 2, spacing: 420 }),
      feature('dwl-right', 'dowel', 510, 40, { count: 2, spacing: 420 }),
      feature('groove-back', 'groove', 0, 470, { length: 560, width: 4, depth: 8, angle: 0 }),
      feature('flutes', 'flutePattern', 40, 60, { length: 120, count: 10, spacing: 480 }),
    ],
  },
  {
    id: 'shelfBottom',
    labelKey: 'ui.furn_preset_shelf_bottom',
    group: 'shelves',
    material: 'melamine', width: 560, height: 500, thickness: 18,
    features: [
      feature('cf-left', 'confirmat', 120, 0, { setup: 'side-back' }),
      feature('cf-right', 'confirmat', 440, 0, { setup: 'side-front' }),
      feature('foot-1', 'dowel', 100, 460, { count: 2, spacing: 360 }),
      feature('groove-back', 'groove', 0, 470, { length: 560, width: 4, depth: 8, angle: 0 }),
    ],
  },
  {
    id: 'door',
    labelKey: 'ui.furn_preset_door',
    group: 'doors',
    material: 'mdf', width: 700, height: 400, thickness: 18,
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
    id: 'doorLeft',
    labelKey: 'ui.furn_preset_door_left',
    group: 'doors',
    material: 'mdf', width: 700, height: 400, thickness: 18,
    features: [
      feature('cup-top', 'hingeCup', 22, 80),
      feature('cup-mid', 'hingeCup', 22, 200),
      feature('cup-bottom', 'hingeCup', 22, 320),
      feature('plate-1', 'hingePlate', 22, 80, { setup: 'side-front' }),
      feature('plate-2', 'hingePlate', 22, 200, { setup: 'side-front' }),
      feature('plate-3', 'hingePlate', 22, 320, { setup: 'side-front' }),
      feature('handle', 'handleHole', 640, 350, { diameter: 5, depth: 18 }),
      feature('flutes', 'flutePattern', 360, 40, { length: 300, count: 10, spacing: 300 }),
      feature('profile', 'doorProfile', 0, 0, { angle: 90 }),
    ],
  },
  {
    id: 'doorRight',
    labelKey: 'ui.furn_preset_door_right',
    group: 'doors',
    material: 'mdf', width: 700, height: 400, thickness: 18,
    features: [
      feature('cup-top', 'hingeCup', 678, 80),
      feature('cup-mid', 'hingeCup', 678, 200),
      feature('cup-bottom', 'hingeCup', 678, 320),
      feature('plate-1', 'hingePlate', 678, 80, { setup: 'side-front' }),
      feature('plate-2', 'hingePlate', 678, 200, { setup: 'side-front' }),
      feature('plate-3', 'hingePlate', 678, 320, { setup: 'side-front' }),
      feature('handle', 'handleHole', 60, 350, { diameter: 5, depth: 18 }),
      feature('flutes', 'flutePattern', 360, 40, { length: 300, count: 10, spacing: 300 }),
      feature('profile', 'doorProfile', 0, 0, { angle: 90 }),
    ],
  },
  {
    id: 'drawerFront',
    labelKey: 'ui.furn_preset_drawer',
    group: 'doors',
    material: 'mdf', width: 700, height: 200, thickness: 18,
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
    group: 'other',
    material: 'solidOak', width: 1200, height: 600, thickness: 38,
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
    group: 'other',
    material: 'hdf', width: 1960, height: 550, thickness: 6,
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
  return { width: preset.width, height: preset.height, thickness: preset.thickness, material: preset.material }
}
