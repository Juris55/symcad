import { toolById, type ToolSpec } from './toolLibrary'

/**
 * Furniture joinery and decorative machining.
 *
 * A feature is described the way a joiner thinks about it — "shelf pins every
 * 32 mm", "hinge cup 22 mm from the edge", "laminate groove along the back" —
 * and converted into machining operations. Drilling is either vertical (from
 * the top face, Z−) or horizontal (into an edge, along that edge's normal), so
 * the CAM layer can put the horizontal work into its own setup and, on a
 * 3-axis machine, run it with the part flipped or a right-angle aggregate.
 */
export type FurnitureSetup = 'top' | 'side-left' | 'side-right' | 'side-front' | 'side-back'

export type FurnitureKind =
  | 'dowel' | 'confirmat' | 'minifix' | 'shelfPin' | 'hingeCup' | 'hingePlate'
  | 'railHolderHole' | 'drawerSlide' | 'handleHole' | 'groove' | 'pocket' | 'edgeRebate'
  | 'doorProfile' | 'flutePattern' | 'wavePattern' | 'latticePattern' | 'chevronPattern' | 'engraveLogo'

export type FurnitureOpKind = 'drill' | 'pocket' | 'groove' | 'profile' | 'engrave' | 'contour'

/** Shape of a milled pocket: a rounded rectangle, a circle or an ellipse. */
export type FurniturePocketShape = 'rect' | 'round' | 'oval'

export interface FurniturePart {
  /** Length of the panel along X, mm. */
  width: number
  /** Height of the panel along Y, mm. */
  height: number
  thickness: number
  material: string
}

export interface FurnitureFeature {
  id: string
  kind: FurnitureKind
  /** Position across the part, mm. */
  x: number
  /** Position along the part, mm. */
  y: number
  /** Which face the feature is machined from. */
  setup?: FurnitureSetup
  /** Extra repetition along the part, 32 mm system grids use this. */
  count?: number
  spacing?: number
  diameter?: number
  depth?: number
  length?: number
  width?: number
  angle?: number
  /** Edge distance of a cup or plate, mm. */
  edgeOffset?: number
  /** Genifix cam only: the mating panel receives no Ø5 pin hole. */
  pin?: boolean
  /** Which connector a hole or pocket belongs to, for the hardware list. */
  tag?: 'genifix' | 'genifix-pocket' | 'cabineo' | 'cabineo-pilot'
  toolId?: string
  /** Pocket plan shape: a rectangle, a circle or an ellipse. */
  shape?: FurniturePocketShape
  /** Corner radius of a rectangular pocket, mm. */
  radius?: number
}

export interface FurnitureOp {
  setup: FurnitureSetup
  kind: FurnitureOpKind
  toolId: string
  /** Position on the setup face, mm. */
  x: number
  y: number
  diameter: number
  depth: number
  labelKey: string
  /** Grooves and pockets. */
  length?: number
  width?: number
  angle?: number
  /** Pocket plan shape: rectangle (rounded by `radius`), circle or ellipse. */
  shape?: FurniturePocketShape
  /** Corner radius of a rectangular pocket, mm. */
  radius?: number
  /** Vertical bores come from the top face, horizontal ones from an edge. */
  orientation: 'vertical' | 'horizontal'
}

export interface FeatureSpec {
  kind: FurnitureKind
  labelKey: string
  diameter: number
  depth: number
  setup: FurnitureSetup
  toolId: string
}

export const FEATURE_CATALOG: FeatureSpec[] = [
  { kind: 'dowel', labelKey: 'ui.furn_dowel', diameter: 8, depth: 30, setup: 'top', toolId: 't11-dowel8' },
  { kind: 'confirmat', labelKey: 'ui.furn_confirmat', diameter: 7, depth: 50, setup: 'side-front', toolId: 't15-confirmat7' },
  { kind: 'minifix', labelKey: 'ui.furn_minifix', diameter: 15, depth: 14, setup: 'top', toolId: 't14-cam15' },
  { kind: 'shelfPin', labelKey: 'ui.furn_shelf_pin', diameter: 5, depth: 12, setup: 'top', toolId: 't10-shelf5' },
  { kind: 'hingeCup', labelKey: 'ui.furn_hinge_cup', diameter: 35, depth: 13, setup: 'top', toolId: 't12-hinge35' },
  { kind: 'hingePlate', labelKey: 'ui.furn_hinge_plate', diameter: 3, depth: 10, setup: 'side-front', toolId: 't18-hinge3' },
  // GTV F466 25 mm pipe holder with fixing: the shop drills the three screw
  // pilots smaller and shallower than the screw so the holder goes on in a
  // minute, straight from the CNC panel. Ø3 × 8 mm, from the large face.
  { kind: 'railHolderHole', labelKey: 'ui.furn_rail_holder_hole', diameter: 3, depth: 8, setup: 'top', toolId: 't18-hinge3' },
  { kind: 'drawerSlide', labelKey: 'ui.furn_drawer_slide', diameter: 4, depth: 12, setup: 'side-left', toolId: 't17-drawer4' },
  { kind: 'handleHole', labelKey: 'ui.furn_handle_hole', diameter: 5, depth: 40, setup: 'top', toolId: 't10-shelf5' },
  { kind: 'groove', labelKey: 'ui.furn_groove', diameter: 6, depth: 8, setup: 'top', toolId: 't1-comp6' },
  { kind: 'pocket', labelKey: 'ui.furn_pocket', diameter: 6, depth: 6, setup: 'top', toolId: 't2-up3' },
  { kind: 'edgeRebate', labelKey: 'ui.furn_edge_rebate', diameter: 12.7, depth: 9, setup: 'top', toolId: 't7-cove' },
  { kind: 'doorProfile', labelKey: 'ui.furn_door_profile', diameter: 6, depth: 3, setup: 'top', toolId: 't8-round3' },
  { kind: 'flutePattern', labelKey: 'ui.furn_flutes', diameter: 12.7, depth: 3, setup: 'top', toolId: 't5-vbit' },
  { kind: 'wavePattern', labelKey: 'ui.furn_waves', diameter: 6, depth: 2, setup: 'top', toolId: 't9-ball6' },
  { kind: 'latticePattern', labelKey: 'ui.furn_lattice', diameter: 12.7, depth: 2.5, setup: 'top', toolId: 't5-vbit' },
  { kind: 'chevronPattern', labelKey: 'ui.furn_chevron', diameter: 12.7, depth: 2.5, setup: 'top', toolId: 't5-vbit' },
  { kind: 'engraveLogo', labelKey: 'ui.furn_engrave', diameter: 2, depth: 1.5, setup: 'top', toolId: 't19-engrave2' },
]

export function featureSpec(kind: FurnitureKind): FeatureSpec {
  return FEATURE_CATALOG.find((entry) => entry.kind === kind) ?? FEATURE_CATALOG[0]
}

const TOOL_FALLBACK: Record<FurnitureOpKind, string> = {
  drill: 't10-shelf5',
  pocket: 't2-up3',
  groove: 't1-comp6',
  profile: 't8-round3',
  engrave: 't5-vbit',
  contour: 't1-comp6',
}

const toolFor = (feature: FurnitureFeature, kind: FurnitureOpKind): ToolSpec => {
  if (feature.toolId) return toolById(feature.toolId)
  return toolById(featureSpec(feature.kind).toolId || TOOL_FALLBACK[kind])
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Operations for one feature on one part. */
export function featureOps(feature: FurnitureFeature, part: FurniturePart): FurnitureOp[] {
  const spec = featureSpec(feature.kind)
  const setup = feature.setup ?? spec.setup
  const diameter = feature.diameter ?? spec.diameter
  const depth = feature.depth ?? spec.depth
  const tool = toolFor(feature, 'drill')
  const ops: FurnitureOp[] = []
  const horizontal = setup !== 'top'

  const bore = (x: number, y: number, boreDepth: number, boreDiameter: number, labelKey: string, opTool?: ToolSpec): FurnitureOp => ({
    setup,
    kind: 'drill',
    toolId: (opTool ?? tool).id,
    x: clamp(x, 0, horizontal ? Math.max(part.height, part.width) : part.width),
    y: clamp(y, 0, horizontal ? part.thickness : part.height),
    diameter: boreDiameter,
    depth: Math.min(boreDepth, horizontal ? Math.max(8, part.height) : part.thickness * 3),
    labelKey,
    orientation: horizontal ? 'horizontal' : 'vertical',
  })

  switch (feature.kind) {
    case 'dowel':
    case 'confirmat':
    case 'handleHole':
    case 'railHolderHole': {
      const count = Math.max(1, feature.count ?? 1)
      const spacing = feature.spacing ?? 32
      for (let index = 0; index < count; index += 1) {
        ops.push(bore(feature.x, feature.y + spacing * index, depth, diameter, spec.labelKey))
      }
      break
    }
    case 'shelfPin': {
      const count = Math.max(1, feature.count ?? 4)
      const spacing = feature.spacing ?? 32
      const pins = Math.min(12, count)
      for (let index = 0; index < pins; index += 1) {
        ops.push(bore(feature.x, feature.y + spacing * index, depth, diameter, spec.labelKey))
      }
      break
    }
    case 'hingeCup': {
      // The cup plus the two plate screw holes (Blum 45/9.5 pattern along Y).
      ops.push(bore(feature.x, feature.y, depth, diameter, spec.labelKey, toolById('t12-hinge35')))
      const screwDepth = Math.min(10, part.thickness)
      const insetX = feature.x < part.width / 2 ? 9.5 : -9.5
      for (const offsetY of [-22.5, 22.5]) {
        ops.push(bore(feature.x + insetX, feature.y + offsetY, screwDepth, 3, 'ui.furn_hinge_screw', toolById('t18-hinge3')))
      }
      break
    }
    case 'hingePlate': {
      for (const offset of [-16, 16]) {
        ops.push(bore(feature.x + offset, feature.y, depth, diameter, spec.labelKey, toolById('t18-hinge3')))
      }
      break
    }
    case 'drawerSlide': {
      const holes = Math.max(2, feature.count ?? 2)
      const spacing = feature.spacing ?? 128
      for (let index = 0; index < holes; index += 1) {
        ops.push(bore(feature.x, feature.y + spacing * index, depth, diameter, spec.labelKey, toolById('t17-drawer4')))
      }
      break
    }
    case 'minifix': {
      ops.push(bore(feature.x, feature.y, depth, diameter, spec.labelKey, toolById('t14-cam15')))
      if (feature.pin !== false) ops.push(bore(feature.x + 34, feature.y, Math.min(12, part.thickness), 5, 'ui.furn_minifix_pin', toolById('t10-shelf5')))
      break
    }
    case 'groove':
    case 'edgeRebate': {
      ops.push({
        setup: 'top', kind: 'groove', toolId: tool.id, x: feature.x, y: feature.y,
        diameter, depth, labelKey: spec.labelKey,
        length: feature.length ?? Math.max(10, part.width - feature.x * 2),
        width: feature.width ?? diameter, angle: feature.angle ?? 0,
        orientation: 'vertical',
      })
      break
    }
    case 'pocket': {
      ops.push({
        setup: 'top', kind: 'pocket', toolId: tool.id, x: feature.x, y: feature.y,
        diameter, depth, labelKey: spec.labelKey,
        length: feature.length ?? 200, width: feature.width ?? 120,
        ...(feature.shape ? { shape: feature.shape } : {}),
        ...(feature.radius !== undefined ? { radius: feature.radius } : {}),
        orientation: 'vertical',
      })
      break
    }
    case 'doorProfile': {
      ops.push({
        setup: 'top', kind: 'profile', toolId: tool.id, x: 0, y: 0, diameter, depth,
        labelKey: spec.labelKey, length: part.width, width: part.height,
        angle: Math.min(Math.max(1, feature.angle ?? 90), 179),
        orientation: 'vertical',
      })
      break
    }
    case 'flutePattern': {
      const span = feature.length ?? part.height * 0.7
      const count = Math.max(3, feature.count ?? Math.floor(part.width / 40))
      const pitch = (feature.spacing ?? part.width) / count
      const startX = feature.x + pitch / 2
      for (let index = 0; index < count; index += 1) {
        ops.push({
          setup: 'top', kind: 'groove', toolId: tool.id, x: startX + pitch * index, y: feature.y,
          diameter, depth, labelKey: spec.labelKey, length: span, width: 0,
          orientation: 'vertical',
        })
      }
      break
    }
    case 'wavePattern': {
      const count = Math.max(3, feature.count ?? 5)
      const pitch = (feature.spacing ?? part.height) / count
      for (let index = 0; index < count; index += 1) {
        ops.push({
          setup: 'top', kind: 'engrave', toolId: tool.id,
          x: feature.x, y: feature.y + pitch * index,
          diameter, depth, labelKey: spec.labelKey,
          length: feature.length ?? part.width * 0.9,
          width: Math.min(18, pitch * 0.5), angle: 0,
          orientation: 'vertical',
        })
      }
      break
    }
    case 'latticePattern':
    case 'chevronPattern': {
      const count = Math.max(2, feature.count ?? 4)
      const angle = feature.angle ?? (feature.kind === 'latticePattern' ? 45 : 60)
      const step = (feature.spacing ?? part.width) / count
      for (let index = 0; index < count; index += 1) {
        ops.push({
          setup: 'top', kind: 'engrave', toolId: tool.id, x: feature.x + step * index, y: feature.y,
          diameter, depth, labelKey: spec.labelKey,
          length: Math.min(part.width, part.height), width: 0,
          angle, orientation: 'vertical',
        })
      }
      break
    }
    case 'engraveLogo': {
      ops.push({
        setup: 'top', kind: 'engrave', toolId: tool.id, x: feature.x, y: feature.y,
        diameter, depth, labelKey: spec.labelKey,
        length: feature.length ?? 80, width: feature.width ?? 40,
        orientation: 'vertical',
      })
      break
    }
  }
  // Thin parts cannot take a deep bore: stop just short of the far face.
  return ops.map((op) => op.kind === 'drill' && op.setup === 'top'
    ? { ...op, depth: Math.min(op.depth, Math.max(1, part.thickness - 1.5)) }
    : op)
}

export function allFeatureOps(features: FurnitureFeature[], part: FurniturePart): FurnitureOp[] {
  return features.flatMap((feature) => featureOps(feature, part))
}

/** Group operations by setup, in the order a shop runs them. */
export function opsBySetup(ops: FurnitureOp[]): Array<{ setup: FurnitureSetup; ops: FurnitureOp[] }> {
  const order: FurnitureSetup[] = ['top', 'side-front', 'side-back', 'side-left', 'side-right']
  return order
    .map((setup) => ({ setup, ops: ops.filter((op) => op.setup === setup) }))
    .filter((entry) => entry.ops.length > 0)
}

export interface SetupNote {
  setup: FurnitureSetup
  /** Rotation around Z, degrees, to bring this edge to the top face. */
  rotation: number
  labelKey: string
}

export const SETUP_NOTES: SetupNote[] = [
  { setup: 'top', rotation: 0, labelKey: 'ui.furn_setup_top' },
  { setup: 'side-front', rotation: 90, labelKey: 'ui.furn_setup_front' },
  { setup: 'side-back', rotation: -90, labelKey: 'ui.furn_setup_back' },
  { setup: 'side-left', rotation: 180, labelKey: 'ui.furn_setup_left' },
  { setup: 'side-right', rotation: 0, labelKey: 'ui.furn_setup_right' },
]

/** Feature count by kind, for the summary line above the table. */
export function featureSummary(features: FurnitureFeature[]): Array<{ kind: FurnitureKind; count: number }> {
  const summary = new Map<FurnitureKind, number>()
  for (const feature of features) summary.set(feature.kind, (summary.get(feature.kind) ?? 0) + 1)
  return [...summary.entries()].map(([kind, count]) => ({ kind, count }))
}
