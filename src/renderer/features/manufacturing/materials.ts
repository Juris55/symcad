/**
 * Sheet-goods and solid-wood material library for furniture production.
 *
 * A cabinet shop needs more than "steel and aluminium": MDF, melamine-faced
 * chipboard, plywood, compact laminate and solid oak all cut differently, have
 * their own kerf and their own laser parameters. Every entry carries the
 * density (for mass and costing), the standard thicknesses, whether the grain
 * direction constrains nesting, the machining factor used for feed rates, and
 * a laser cut/engrave preset so the same material works on the mill and on the
 * laser.
 */
import type { ToolSpec } from './toolLibrary'

export type MaterialGroup = 'wood' | 'panel' | 'plastic' | 'metal' | 'glass'

export interface LaserPreset {
  /** Percent of the machine's rated power. */
  powerPct: number
  /** Feed, mm/min. */
  speed: number
  passes: number
  /** Focus offset, mm (negative = into the material). */
  focus: number
  airAssist: boolean
}

export interface SheetMaterial {
  id: string
  /** Translation key in the `ui` namespace. */
  labelKey: string
  group: MaterialGroup
  /** Preview hex colour for 3D furniture rendering. */
  color: string
  /** g/cm³ */
  density: number
  thicknesses: number[]
  /** Grain direction matters, so parts must stay aligned during nesting. */
  grain: boolean
  /** Kerf for laser or router cutting, mm. */
  kerf: number
  /** Feed multiplier against the reference (1 = solid beech). */
  machinability: number
  /** € per m² at the reference thickness, for costing. */
  pricePerSquareMetre: number
  laser: { cut: LaserPreset; engrave: LaserPreset }
}

const laser = (powerPct: number, speed: number, passes = 1, focus = 0, airAssist = true): LaserPreset =>
  ({ powerPct, speed, passes, focus, airAssist })

export const SHEET_MATERIALS: SheetMaterial[] = [
  {
    id: 'melamine', labelKey: 'ui.matf_melamine', group: 'panel', color: '#e6dfd3', density: 0.68,
    thicknesses: [16, 18, 19, 22, 25], grain: true, kerf: 0.2,
    machinability: 1.2, pricePerSquareMetre: 14,
    laser: { cut: laser(75, 800), engrave: laser(22, 2600, 1, -1.5, false) },
  },
  {
    id: 'chipboard', labelKey: 'ui.matf_chipboard', group: 'panel', color: '#bfa67a', density: 0.65,
    thicknesses: [16, 18, 19, 22, 25], grain: false, kerf: 0.2,
    machinability: 1.25, pricePerSquareMetre: 8,
    laser: { cut: laser(75, 800), engrave: laser(25, 2400, 1, -1.5, false) },
  },
  {
    id: 'veneeredChipboard', labelKey: 'ui.matf_veneered_chipboard', group: 'panel', color: '#b98b56', density: 0.68,
    thicknesses: [18, 19, 22, 25], grain: true, kerf: 0.2,
    machinability: 1.1, pricePerSquareMetre: 26,
    laser: { cut: laser(80, 750), engrave: laser(24, 2400, 1, -1.5, false) },
  },
  {
    id: 'mdf', labelKey: 'ui.matf_mdf', group: 'panel', color: '#c8b08a', density: 0.75,
    thicknesses: [3, 6, 8, 10, 12, 16, 18, 19, 22, 25, 30], grain: false, kerf: 0.2,
    machinability: 1.15, pricePerSquareMetre: 9,
    laser: { cut: laser(70, 900), engrave: laser(25, 2400, 1, -1.5, false) },
  },
  {
    id: 'paintedMdf', labelKey: 'ui.matf_painted_mdf', group: 'panel', color: '#d8dde3', density: 0.76,
    thicknesses: [16, 18, 19, 22, 25], grain: false, kerf: 0.2,
    machinability: 1.12, pricePerSquareMetre: 28,
    laser: { cut: laser(72, 850), engrave: laser(24, 2400, 1, -1.5, false) },
  },
  {
    id: 'highGlossMdf', labelKey: 'ui.matf_high_gloss_mdf', group: 'panel', color: '#eef2f6', density: 0.78,
    thicknesses: [18, 19, 22], grain: false, kerf: 0.2,
    machinability: 1.05, pricePerSquareMetre: 34,
    laser: { cut: laser(72, 850), engrave: laser(22, 2500, 1, -1.5, false) },
  },
  {
    id: 'veneeredMdf', labelKey: 'ui.matf_veneered_mdf', group: 'panel', color: '#b4834e', density: 0.76,
    thicknesses: [16, 18, 19, 22], grain: true, kerf: 0.2,
    machinability: 1.08, pricePerSquareMetre: 30,
    laser: { cut: laser(75, 820), engrave: laser(24, 2400, 1, -1.5, false) },
  },
  {
    id: 'hdf', labelKey: 'ui.matf_hdf', group: 'panel', color: '#d5c7b2', density: 0.9,
    thicknesses: [3, 4, 5, 6, 8, 12, 16], grain: false, kerf: 0.2,
    machinability: 1.05, pricePerSquareMetre: 11,
    laser: { cut: laser(80, 700), engrave: laser(28, 2200, 1, -1.5, false) },
  },
  {
    id: 'plywood', labelKey: 'ui.matf_plywood', group: 'panel', color: '#d4b384', density: 0.62,
    thicknesses: [4, 6, 9, 12, 15, 18, 21, 24], grain: true, kerf: 0.2,
    machinability: 1.0, pricePerSquareMetre: 12,
    laser: { cut: laser(85, 700), engrave: laser(30, 2100, 1, -1, true) },
  },
  {
    id: 'birchPly', labelKey: 'ui.matf_birch_ply', group: 'panel', color: '#e2c99e', density: 0.68,
    thicknesses: [6, 9, 12, 15, 18, 21, 24, 30], grain: true, kerf: 0.2,
    machinability: 0.95, pricePerSquareMetre: 19,
    laser: { cut: laser(90, 650), engrave: laser(32, 2000, 1, -1, true) },
  },
  {
    id: 'blockboard', labelKey: 'ui.matf_blockboard', group: 'panel', color: '#c8a679', density: 0.58,
    thicknesses: [18, 22, 25, 30], grain: true, kerf: 0.3,
    machinability: 1.05, pricePerSquareMetre: 24,
    laser: { cut: laser(90, 600), engrave: laser(30, 2000, 1, -1, true) },
  },
  {
    id: 'osb', labelKey: 'ui.matf_osb', group: 'panel', color: '#b8945e', density: 0.65,
    thicknesses: [10, 12, 15, 18, 22], grain: true, kerf: 0.3,
    machinability: 1.1, pricePerSquareMetre: 7,
    laser: { cut: laser(80, 700), engrave: laser(28, 2200, 1, -1, true) },
  },
  {
    id: 'hardboard', labelKey: 'ui.matf_hardboard', group: 'panel', color: '#8f6b47', density: 0.9,
    thicknesses: [3, 4, 5, 6], grain: false, kerf: 0.15,
    machinability: 1.1, pricePerSquareMetre: 5,
    laser: { cut: laser(60, 1400), engrave: laser(20, 3000, 1, -0.5, false) },
  },
  {
    id: 'laminateWorktop', labelKey: 'ui.matf_laminate_worktop', group: 'panel', color: '#9f968b', density: 0.72,
    thicknesses: [28, 38, 40], grain: true, kerf: 0.3,
    machinability: 0.95, pricePerSquareMetre: 38,
    laser: { cut: laser(90, 500), engrave: laser(30, 1800, 1, -1, true) },
  },
  {
    id: 'compactHpl', labelKey: 'ui.matf_hpl', group: 'panel', color: '#474c54', density: 1.4,
    thicknesses: [6, 8, 10, 12, 13], grain: true, kerf: 0.15,
    machinability: 0.7, pricePerSquareMetre: 55,
    laser: { cut: laser(85, 500, 1, -1, true), engrave: laser(30, 1600, 1, -0.5, true) },
  },
  {
    id: 'solidPine', labelKey: 'ui.matf_pine', group: 'wood', color: '#dfb87c', density: 0.52,
    thicknesses: [18, 20, 25, 30, 40, 50], grain: true, kerf: 3.2,
    machinability: 1.2, pricePerSquareMetre: 16,
    laser: { cut: laser(95, 500), engrave: laser(35, 1800, 1, -1, true) },
  },
  {
    id: 'solidBirch', labelKey: 'ui.matf_birch', group: 'wood', color: '#dfcaa4', density: 0.64,
    thicknesses: [18, 20, 25, 30, 40], grain: true, kerf: 3.2,
    machinability: 1.05, pricePerSquareMetre: 25,
    laser: { cut: laser(95, 450, 2), engrave: laser(36, 1700, 1, -1, true) },
  },
  {
    id: 'solidAsh', labelKey: 'ui.matf_ash', group: 'wood', color: '#c8b28e', density: 0.69,
    thicknesses: [18, 20, 25, 30, 40], grain: true, kerf: 3.2,
    machinability: 0.9, pricePerSquareMetre: 38,
    laser: { cut: laser(100, 390, 2), engrave: laser(40, 1500, 1, -1, true) },
  },
  {
    id: 'solidOak', labelKey: 'ui.matf_oak', group: 'wood', color: '#b28450', density: 0.72,
    thicknesses: [18, 20, 25, 30, 40, 50], grain: true, kerf: 3.2,
    machinability: 0.85, pricePerSquareMetre: 42,
    laser: { cut: laser(100, 380, 2), engrave: laser(40, 1500, 1, -1, true) },
  },
  {
    id: 'solidBeech', labelKey: 'ui.matf_beech', group: 'wood', color: '#c6936a', density: 0.72,
    thicknesses: [18, 20, 25, 30, 40, 50], grain: true, kerf: 3.2,
    machinability: 1.0, pricePerSquareMetre: 33,
    laser: { cut: laser(100, 400, 2), engrave: laser(40, 1500, 1, -1, true) },
  },
  {
    id: 'solidWalnut', labelKey: 'ui.matf_walnut', group: 'wood', color: '#6b472d', density: 0.66,
    thicknesses: [18, 20, 25, 30, 40], grain: true, kerf: 3.2,
    machinability: 0.9, pricePerSquareMetre: 68,
    laser: { cut: laser(100, 350, 2), engrave: laser(38, 1400, 1, -1, true) },
  },
  {
    id: 'reclaimedWood', labelKey: 'ui.matf_reclaimed_wood', group: 'wood', color: '#7b6148', density: 0.62,
    thicknesses: [20, 25, 30, 40, 50], grain: true, kerf: 3.2,
    machinability: 0.9, pricePerSquareMetre: 36,
    laser: { cut: laser(100, 420, 2), engrave: laser(38, 1500, 1, -1, true) },
  },
  {
    id: 'glass', labelKey: 'ui.matf_glass', group: 'glass', color: '#9ad0ec', density: 2.5,
    thicknesses: [4, 5, 6, 8, 10], grain: false, kerf: 0.1,
    machinability: 0.3, pricePerSquareMetre: 45,
    laser: { cut: laser(40, 600), engrave: laser(30, 1500, 1, 0, false) },
  },
  {
    id: 'mirror', labelKey: 'ui.matf_mirror', group: 'glass', color: '#c7d3df', density: 2.5,
    thicknesses: [4, 5, 6], grain: false, kerf: 0.1,
    machinability: 0.3, pricePerSquareMetre: 52,
    laser: { cut: laser(40, 600), engrave: laser(30, 1500, 1, 0, false) },
  },
  {
    id: 'acrylic', labelKey: 'ui.matf_acrylic', group: 'plastic', color: '#bae6fd', density: 1.18,
    thicknesses: [2, 3, 4, 5, 6, 8, 10], grain: false, kerf: 0.15,
    machinability: 0.9, pricePerSquareMetre: 48,
    laser: { cut: laser(55, 1200), engrave: laser(18, 3200, 1, -0.5, false) },
  },
  {
    id: 'polycarbonate', labelKey: 'ui.matf_polycarbonate', group: 'plastic', color: '#cbd5e1', density: 1.2,
    thicknesses: [2, 3, 4, 5, 6, 8], grain: false, kerf: 0.2,
    machinability: 0.8, pricePerSquareMetre: 60,
    laser: { cut: laser(50, 1000, 2, -0.5, true), engrave: laser(15, 3000, 1, -0.5, false) },
  },
  {
    id: 'aluminium', labelKey: 'ui.mat_aluminum', group: 'metal', color: '#94a3b8', density: 2.7,
    thicknesses: [1, 1.5, 2, 3, 4, 5, 6, 8], grain: false, kerf: 0.1,
    machinability: 0.45, pricePerSquareMetre: 90,
    laser: { cut: laser(100, 220, 3), engrave: laser(60, 600, 2, -0.5, true) },
  },
  {
    id: 'steel', labelKey: 'ui.matf_steel', group: 'metal', color: '#64748b', density: 7.85,
    thicknesses: [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10], grain: false, kerf: 0.15,
    machinability: 0.2, pricePerSquareMetre: 55,
    laser: { cut: laser(100, 150, 4, 0, true), engrave: laser(70, 500, 2, -0.5, true) },
  },
  {
    id: 'stainless', labelKey: 'ui.matf_stainless', group: 'metal', color: '#94a3b8', density: 7.9,
    thicknesses: [0.5, 1, 1.5, 2, 3, 4, 5, 6], grain: false, kerf: 0.2,
    machinability: 0.15, pricePerSquareMetre: 95,
    laser: { cut: laser(100, 120, 5, 0, true), engrave: laser(75, 450, 2, -0.5, true) },
  },
]

export const FURNITURE_MATERIALS = SHEET_MATERIALS.filter((material) => material.group === 'panel' || material.group === 'wood' || material.group === 'glass')

export function sheetMaterialById(id: string): SheetMaterial {
  return SHEET_MATERIALS.find((material) => material.id === id) ?? SHEET_MATERIALS[0]
}

export function materialColor(id: string, fallback = '#c49a6c'): string {
  return SHEET_MATERIALS.find((material) => material.id === id)?.color ?? fallback
}

/** Rough cost of one sheet, €, from its area and the material's price per m². */
export function sheetPrice(material: SheetMaterial, width: number, depth: number): number {
  const area = (Math.max(1, width) * Math.max(1, depth)) / 1_000_000
  return Math.round(area * material.pricePerSquareMetre * 100) / 100
}

/** Mass of a panel, kg. */
export function panelMass(material: SheetMaterial, width: number, depth: number, thickness: number): number {
  const volumeCm3 = (width * depth * thickness) / 1000
  return Math.round((volumeCm3 * material.density) / 1000 * 1000) / 1000
}

export interface CuttingSuggestion {
  rpm: number
  feed: number
  plunge: number
  stepdown: number
  stepover: number
}

/**
 * Feeds and speeds for one tool in one material.
 *
 * The tool carries the chip load for the reference hardwood; the material's
 * machinability scales it (MDF is forgiving, compact laminate is not), and the
 * result is clamped to the spindle's usable range so a small router cannot be
 * asked for 24 000 rpm in aluminium.
 */
export function cuttingSuggestion(material: SheetMaterial, tool: ToolSpec): CuttingSuggestion {
  const scale = material.machinability
  const target = tool.kind === 'laser' ? 0 : Math.round((material.group === 'metal' ? 9000 : 18000) / Math.max(1, tool.diameter))
  const rpm = Math.max(tool.rpm[0], Math.min(tool.rpm[1], target || tool.rpm[1]))
  const feed = Math.max(80, Math.round(rpm * Math.max(1, tool.flutes) * tool.feedPerTooth * scale))
  return {
    rpm,
    feed,
    plunge: Math.max(50, Math.round(feed * tool.plungeFactor)),
    stepdown: Math.max(0.5, Math.min(tool.maxDepth, material.group === 'metal' ? tool.diameter * 0.5 : tool.diameter)),
    stepover: tool.kind === 'ballnose' || tool.kind === 'cove' ? 0.35 : 0.6,
  }
}

/** Laser preset for a material and thickness, scaled from the 6 mm reference. */
export function laserPresetFor(materialId: string, thickness: number, mode: 'cut' | 'engrave'): LaserPreset {
  const material = sheetMaterialById(materialId)
  const base = material.laser[mode]
  if (mode === 'engrave') return { ...base }
  const ratio = Math.max(1, thickness) / 6
  return {
    ...base,
    // Thicker stock needs more power and slower travel rather than a new entry.
    powerPct: Math.min(100, Math.round(base.powerPct * Math.sqrt(ratio))),
    speed: Math.max(80, Math.round(base.speed / Math.sqrt(ratio))),
    passes: Math.max(base.passes, Math.ceil(ratio / 1.5)),
  }
}
