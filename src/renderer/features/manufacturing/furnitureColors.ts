import type { FurnitureProject, ProjectOptions, ProjectPart } from './furnitureProjects'

/**
 * Wood colours for furniture pieces and wooden bodies.
 *
 * A joinery shop often finishes the whole piece in one lacquer, or paints a
 * white carcass with oak fronts and a dark plinth. Both ways are kept on the
 * project options so a rebuilt piece, a saved library entry and the assembled
 * 3D groups always read the same colours:
 *
 * - `material` keeps the natural finish of each panel material;
 * - `single` paints every wooden part with one chosen colour;
 * - `perPart` lets every wooden part carry its own colour, keyed by part code.
 *
 * Metal, plastic, glass and mirror parts are never touched.
 */
export type WoodColorMode = 'material' | 'single' | 'perPart'

/** Swatches offered in the panels; the colour picker still takes any value. */
export const WOOD_COLOR_PRESETS = [
  '#e6dfd3', '#f4f4f5', '#d8dde3', '#c99a5b',
  '#a9793f', '#7a5230', '#3f3f46', '#1f2937',
] as const

export const DEFAULT_WOOD_COLOR = '#c99a5b'

const NON_WOOD_MATERIALS = new Set(['glass', 'mirror', 'steel', 'metal', 'aluminium', 'aluminum', 'plastic'])

/** True when a panel material is wood (melamine, MDF, oak, plywood…). */
export function isWoodMaterial(material: string | undefined | null): boolean {
  if (typeof material !== 'string') return false
  const id = material.trim().toLowerCase()
  return Boolean(id) && !NON_WOOD_MATERIALS.has(id)
}

/** Accept `#rgb` or `#rrggbb` and return a lowercase `#rrggbb`, or undefined. */
export function normalizeWoodColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  const expanded = /^#[0-9a-f]{3}$/i.test(text)
    ? `#${text.slice(1).split('').map((part) => part + part).join('')}`
    : text
  return /^#[0-9a-f]{6}$/i.test(expanded) ? expanded.toLowerCase() : undefined
}

export function woodColorMode(options: Pick<ProjectOptions, 'woodColorMode'>): WoodColorMode {
  return options.woodColorMode === 'single' || options.woodColorMode === 'perPart'
    ? options.woodColorMode
    : 'material'
}

/**
 * The colour painted on one wooden part, or undefined when the part keeps its
 * material finish. Non-wood parts always return undefined.
 */
export function partWoodColor(
  options: Pick<ProjectOptions, 'woodColorMode' | 'woodColor' | 'partColors'>,
  part: Pick<ProjectPart, 'code'> & { material?: string },
): string | undefined {
  if (!isWoodMaterial(part.material)) return undefined
  const mode = woodColorMode(options)
  if (mode === 'single') return normalizeWoodColor(options.woodColor) ?? DEFAULT_WOOD_COLOR
  if (mode === 'perPart') return normalizeWoodColor(options.partColors?.[part.code])
  return undefined
}

/** Wooden parts of a piece, in bill order. */
export function woodenParts(project: FurnitureProject): ProjectPart[] {
  return project.parts.filter((part) => isWoodMaterial(part.material))
}

/** Paint every wooden part of a piece with one colour. */
export function colorAllWood(project: FurnitureProject, color: string): FurnitureProject {
  const next = normalizeWoodColor(color)
  if (!next) return project
  return { ...project, options: { ...project.options, woodColorMode: 'single', woodColor: next } }
}

/** Give one wooden part its own colour; the mode switches to per-part. */
export function colorWoodPart(project: FurnitureProject, code: string, color: string): FurnitureProject {
  const next = normalizeWoodColor(color)
  if (!next) return project
  const part = project.parts.find((entry) => entry.code === code)
  if (part && !isWoodMaterial(part.material)) return project
  return {
    ...project,
    options: {
      ...project.options,
      woodColorMode: 'perPart',
      partColors: { ...(project.options.partColors ?? {}), [code]: next },
    },
  }
}

/** Switch mode, filling a default single colour the first time. */
export function setWoodColorMode(project: FurnitureProject, mode: WoodColorMode): FurnitureProject {
  if (mode === 'single') {
    return {
      ...project,
      options: {
        ...project.options,
        woodColorMode: 'single',
        woodColor: normalizeWoodColor(project.options.woodColor) ?? DEFAULT_WOOD_COLOR,
      },
    }
  }
  if (mode === 'perPart') {
    return { ...project, options: { ...project.options, woodColorMode: 'perPart' } }
  }
  return { ...project, options: { ...project.options, woodColorMode: 'material' } }
}

/** Back to the natural material colours. */
export function resetWoodColors(project: FurnitureProject): FurnitureProject {
  return { ...project, options: { ...project.options, woodColorMode: 'material', partColors: {} } }
}
