import {
  WALL_MOUNT_HEIGHT, buildFurnitureProject, defaultProjectOptions, railSpecs,
  type FurnitureProject, type FurnitureProjectKind, type ProjectOptions, type ProjectPart,
} from './furnitureProjects'
import { hardwareLines, type HardwareLine } from './furnitureHardware'

/**
 * Multi-unit furniture runs.
 *
 * A kitchen is not one cabinet: it is a row of base units with a worktop over
 * them, a row of wall cabinets above the splashback, and often a run of
 * antresoles over the tall units. A wardrobe is a row of ready sections. This
 * module assembles those runs from ordinary single-piece projects, so every
 * panel, hole, fitting and CNC program still comes from the same builders the
 * shop already trusts.
 *
 * The composition is the editable recipe (which unit, which row, which options,
 * which worktop spans which units). Laying it out gives every unit its place on
 * the floor, and building it merges the unit bills into one project whose part
 * codes stay unique across the whole run.
 */

export type CompositionRow = 'base' | 'upper' | 'top'

export interface CompositionUnit {
  id: string
  kind: FurnitureProjectKind
  row: CompositionRow
  options: Partial<ProjectOptions>
  x: number
  y: number
}

export interface CompositionWorktop {
  id: string
  unitIds: string[]
  material: string
  thickness: number
  overhang?: number
}

export interface FurnitureComposition {
  units: CompositionUnit[]
  worktops: CompositionWorktop[]
}

export interface CompositionUnitView {
  unit: CompositionUnit
  project: FurnitureProject
  x: number
  y: number
  width: number
  height: number
  depth: number
}

/** Gap between the worktop and the upper cabinets, mm: room for the splashback. */
export const COMPOSITION_GAP_UPPER = 550
/** Gap between the highest cabinet and an antresole row, mm. */
export const COMPOSITION_GAP_TOP = 100
/** Default front overhang of a composition worktop over the unit carcases, mm. */
export const COMPOSITION_WORKTOP_OVERHANG = 20

let unitSequence = 0

/**
 * A ready unit to start a run with: the kind's real dimensions and the options
 * the unit editor shows, on the base row. The gap above a base run is left open
 * so the layout applies the standard 550 mm unless the shop sets its own.
 */
export function defaultCompositionUnit(kind: FurnitureProjectKind = 'cabinet'): CompositionUnit {
  unitSequence += 1
  const defaults = defaultProjectOptions(kind)
  return {
    id: `unit-${unitSequence}`,
    kind,
    row: 'base',
    options: {
      width: defaults.width,
      height: defaults.height,
      depth: defaults.depth,
      material: defaults.material,
      thickness: defaults.thickness,
      doorThickness: defaults.doorThickness,
      shelfCount: defaults.shelfCount,
      doorCount: defaults.doorCount,
      drawerCount: defaults.drawerCount,
      plinthHeight: defaults.plinthHeight,
      legHeight: defaults.legHeight,
      doorStyle: defaults.doorStyle,
      mount: defaults.mount,
    },
    x: 0,
    y: 0,
  }
}

/** The options a unit is really built with: the kind's defaults under its edits. */
function resolvedOptions(unit: CompositionUnit): ProjectOptions {
  return { ...defaultProjectOptions(unit.kind), ...unit.options }
}

/** Width, height and depth of a unit's own carcass, mm. */
function unitSize(unit: CompositionUnit): { width: number; height: number; depth: number } {
  const options = resolvedOptions(unit)
  return { width: options.width, height: options.height, depth: options.depth }
}

/**
 * Place the units: each row runs left to right from x = 0, the base row stands
 * on the floor, the upper row starts above the worktop and the splashback gap,
 * and the antresoles sit on top of the highest unit. Worktop stock is a depth
 * matter, so it never moves a unit sideways.
 */
export function layoutComposition(composition: FurnitureComposition): FurnitureComposition {
  const units = composition.units.map((unit) => ({ ...unit, options: { ...unit.options } }))
  const cursor: Record<CompositionRow, number> = { base: 0, upper: 0, top: 0 }
  for (const unit of units) {
    unit.x = cursor[unit.row]
    cursor[unit.row] += unitSize(unit).width
  }
  const baseUnits = units.filter((unit) => unit.row === 'base')
  const baseTop = baseUnits.reduce((top, unit) => Math.max(top, unitSize(unit).height), 0)
  // The thickest worktop on the run is what the wall cabinets have to clear.
  const worktopThickness = composition.worktops.length
    ? composition.worktops.reduce((thickness, worktop) => Math.max(thickness, worktop.thickness), 0)
    : 38
  const upperUnits = units.filter((unit) => unit.row === 'upper')
  const upperGap = upperUnits.length
    ? upperUnits.reduce((gap, unit) => Math.max(gap, unit.options.upperGap ?? COMPOSITION_GAP_UPPER), COMPOSITION_GAP_UPPER)
    : COMPOSITION_GAP_UPPER
  const upperY = baseTop + worktopThickness + upperGap
  const upperTop = upperUnits.reduce((top, unit) => Math.max(top, upperY + unitSize(unit).height), baseTop)
  const topY = Math.max(baseTop, upperTop) + COMPOSITION_GAP_TOP
  for (const unit of units) {
    unit.y = unit.row === 'base' ? 0 : unit.row === 'upper' ? upperY : topY
  }
  return {
    units,
    worktops: composition.worktops.map((worktop) => ({ ...worktop, unitIds: [...worktop.unitIds] })),
  }
}

/**
 * Build every unit into its own single-piece project and expose the laid-out
 * position with the carcass size. Upper and antresole rows are wall units, so
 * they carry hangers instead of plinth feet and no second wall-cabinet row.
 */
export function compositionUnitProjects(composition: FurnitureComposition): CompositionUnitView[] {
  const laid = layoutComposition(composition)
  return laid.units.map((unit) => {
    const project = buildFurnitureProject(unit.kind, {
      ...unit.options,
      upperHeight: 0,
      upperDepth: 0,
      upperShelfCount: 0,
      upperDoorCount: 0,
      worktop: false,
      mount: unit.row === 'base' ? (unit.options.mount ?? 'floor') : 'wall',
    })
    // A single wall piece is lifted to its real height off the floor. Inside a
    // composition the layout already places the row, so the unit's own bill is
    // brought back to a zero origin and `buildComposition` shifts it by `y`.
    if (project.options.mount === 'wall') {
      for (const part of project.parts) part.assembly.position[1] -= WALL_MOUNT_HEIGHT
    }
    return {
      unit,
      project,
      x: unit.x,
      y: unit.y,
      width: project.options.width,
      height: project.options.height,
      depth: project.options.depth,
    }
  })
}

/** One worktop board: its span, its height over the floor and its flat depth. */
function worktopPart(
  worktop: CompositionWorktop, code: string, views: CompositionUnitView[],
): ProjectPart | null {
  const covered = views
    .filter((view) => view.unit.row === 'base' && worktop.unitIds.includes(view.unit.id))
    .sort((first, second) => first.x - second.x)
  if (!covered.length) return null
  const first = covered[0]
  const last = covered[covered.length - 1]
  const span = Math.max(20, last.x + last.width - first.x)
  const top = covered.reduce((highest, view) => Math.max(highest, view.y + view.height), 0)
  const depth = covered.reduce((deepest, view) => Math.max(deepest, view.depth), 0)
  // The overhang is cut into the depth only: a run of worktops never creeps
  // sideways over a neighbouring unit.
  const overhang = Math.max(0, worktop.overhang ?? COMPOSITION_WORKTOP_OVERHANG)
  const thickness = Math.max(12, worktop.thickness)
  return {
    id: code,
    code,
    nameKey: 'ui.part_worktop',
    role: 'worktop',
    width: span,
    height: depth + overhang,
    thickness,
    material: worktop.material,
    quantity: 1,
    features: [],
    edgeBanding: { front: 2, back: 1, left: 2, right: 2 },
    assembly: { position: [first.x, top, 0], size: [span, thickness, depth + overhang] },
  }
}

/**
 * Build the whole run as one furniture project.
 *
 * Every unit keeps its own bill of parts; the codes are prefixed with the unit
 * number (`S1-SK-01`) so a long kitchen never prints two labels with the same
 * number, and one worktop part is added for every worktop span. The project
 * options describe the envelope of the run, never a single cabinet.
 */
export function buildComposition(composition: FurnitureComposition, nameKey?: string): FurnitureProject {
  const laid = layoutComposition(composition)
  const views = compositionUnitProjects(laid)
  const parts: ProjectPart[] = []
  for (const [index, view] of views.entries()) {
    const prefix = `S${index + 1}-`
    for (const part of view.project.parts) {
      const code = `${prefix}${part.code}`
      parts.push({
        ...part,
        id: code,
        code,
        assembly: {
          position: [
            part.assembly.position[0] + view.x,
            part.assembly.position[1] + view.y,
            part.assembly.position[2],
          ],
          size: [part.assembly.size[0], part.assembly.size[1], part.assembly.size[2]],
        },
      })
    }
  }
  let worktopIndex = 0
  for (const worktop of laid.worktops) {
    worktopIndex += 1
    const part = worktopPart(worktop, `WT-${String(worktopIndex).padStart(2, '0')}`, views)
    if (part) parts.push(part)
  }
  const firstBase = views.find((view) => view.unit.row === 'base') ?? views[0]
  const baseOptions = firstBase?.project.options ?? defaultProjectOptions('cabinet')
  const totalSpan = views.reduce((span, view) => Math.max(span, view.x + view.width), 0)
  const totalHeight = views.reduce((height, view) => Math.max(height, view.y + view.height), 0)
  const maxDepth = views.reduce((depth, view) => Math.max(depth, view.depth), 0)
  const options: ProjectOptions = {
    ...baseOptions,
    width: Math.max(200, totalSpan),
    height: Math.max(200, totalHeight),
    depth: Math.max(150, maxDepth),
    worktop: false,
    plinthHeight: 0,
    legHeight: 0,
    doorCount: 0,
    drawerCount: 0,
    upperHeight: 0,
  }
  return {
    kind: firstBase?.unit.kind ?? 'cabinet',
    nameKey: nameKey ?? firstBase?.project.nameKey ?? 'ui.project_cabinet',
    options,
    parts,
    edgeThickness: options.edgeThickness,
    composition: laid,
  }
}

/**
 * The hardware bill of a run: every unit is counted with the same rules as a
 * single piece, then the lines are added together, so a kitchen run orders the
 * feet of each base unit, a hanger pair per wall unit and the sliding gear of
 * every leaf.
 */
export function compositionHardwareLines(composition: FurnitureComposition): HardwareLine[] {
  const merged = new Map<string, HardwareLine>()
  for (const view of compositionUnitProjects(composition)) {
    const options = view.project.options
    const lines = hardwareLines({
      parts: view.project.parts,
      handleType: options.handleType,
      handleProfile: options.handleProfile,
      handleModel: options.handleModel,
      handleSpacing: options.handleSpacing,
      handleLength: options.handleLength,
      longLowerHandle: options.longLowerHandle,
      connectorSystem: options.connectorSystem,
      liftSystem: options.liftSystem,
      drawerSystem: options.drawerSystem,
      hingeSystem: options.hingeSystem,
      legHeight: options.legHeight,
      plinthHeight: options.plinthHeight,
      width: options.width,
      mount: options.mount,
      hangingRailLength: railSpecs(view.project).reduce((sum, rail) => sum + rail.length, 0),
      hangingRailSegments: railSpecs(view.project).length,
      customFittings: options.customFittings,
      doorStyle: options.doorStyle,
      slidingWidth: options.width,
    })
    for (const line of lines) {
      // A line is the same article only when key, detail and branded model
      // agree; two different hinges stay two rows in the order.
      const key = `${line.key}\u0000${line.detail ?? ''}\u0000${line.fittingId ?? ''}`
      const current = merged.get(key)
      if (current) current.quantity += line.quantity
      else merged.set(key, { ...line })
    }
  }
  return [...merged.values()]
}
