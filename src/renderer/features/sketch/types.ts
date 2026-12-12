/** Sketch entities are 2D (millimetres) on one of the three working planes. */

/** Colours offered for sketch text; the empty entry restores the theme colour. */
export const SKETCH_TEXT_COLORS = ['', '#e05a5a', '#e6853c', '#e8d24a', '#63c47a', '#4fb3e8', '#4f7de8', '#9b6ee0', '#d76aa6', '#f0f3f7']

export type SketchPlane = 'xy' | 'xz' | 'yz'

export interface Pt {
  x: number
  y: number
}

interface BaseEntity {
  id: string
  /** Construction geometry is dash-drawn and never becomes a solid. */
  construction?: boolean
}

export interface LineEntity extends BaseEntity {
  kind: 'line'
  a: Pt
  b: Pt
}

export interface PolylineEntity extends BaseEntity {
  kind: 'polyline'
  points: Pt[]
  closed: boolean
  /** Created with "rectangle from centre": driving a size keeps it centred. */
  centered?: boolean
}

export interface CircleEntity extends BaseEntity {
  kind: 'circle'
  center: Pt
  radius: number
}

/** Arc runs counter-clockwise from `startAngle` to `endAngle` (degrees). */
export interface ArcEntity extends BaseEntity {
  kind: 'arc'
  center: Pt
  radius: number
  startAngle: number
  endAngle: number
}

export interface EllipseEntity extends BaseEntity {
  kind: 'ellipse'
  center: Pt
  rx: number
  ry: number
  /** Degrees, counter-clockwise. */
  rotation: number
}

export interface SplineEntity extends BaseEntity {
  kind: 'spline'
  points: Pt[]
  closed: boolean
}

export interface PointEntity extends BaseEntity {
  kind: 'point'
  at: Pt
}

export interface TextEntity extends BaseEntity {
  kind: 'text'
  at: Pt
  text: string
  height: number
  /** Optional colour, so notes can be highlighted without changing the sketch theme. */
  color?: string
}

export type SketchEntity =
  | LineEntity
  | PolylineEntity
  | CircleEntity
  | ArcEntity
  | EllipseEntity
  | SplineEntity
  | PointEntity
  | TextEntity

export type DimensionKind = 'linear' | 'angle' | 'radius' | 'diameter'

/** Where a dimension is attached: an entity and one of its characteristic points. */
export type DimensionAnchor = 'a' | 'b' | 'center' | 'at' | 'edge' | number

export interface DimensionRef {
  entity: string
  anchor: DimensionAnchor
  /** `edge` anchor: which segment of a polyline/spline, and where along it (0…1). */
  segment?: number
  t?: number
}

export interface SketchDimension {
  id: string
  kind: DimensionKind
  points: Pt[]
  value: number
  /** Extra hint, e.g. the picked entity name for radius dimensions. */
  target?: string
  /** Geometry the value drives; typing a new value moves exactly these points. */
  refs?: DimensionRef[]
}

/** A sketch kept in the document tree so it can be reopened and edited. */
export interface SavedSketch {
  id: string
  name: string
  plane: SketchPlane
  offset: number
  entities: SketchEntity[]
  dimensions: SketchDimension[]
}

export type SketchTool =
  | 'select'
  | 'line'
  | 'polyline'
  | 'rect'
  | 'rectCenter'
  | 'square'
  | 'squareCenter'
  | 'circle'
  | 'circleCenter'
  | 'circle3pt'
  | 'arc'
  | 'arcCenter'
  | 'polygon'
  | 'slot'
  | 'ellipse'
  | 'spline'
  | 'point'
  | 'text'
  | 'gear'
  | 'move'
  | 'copy'
  | 'rotate'
  | 'offset'
  | 'mirror'
  | 'trim'
  | 'extend'
  | 'break'
  | 'fillet'
  | 'chamfer'
  | 'circularPattern'
  | 'construction'
  | 'project'
  | 'dimLinear'
  | 'dimAngle'
  | 'dimRadius'
  | 'dimDiameter'
  | 'erase'
  | 'horizontal'
  | 'vertical'
  | 'parallel'
  | 'perpendicular'
  | 'equal'
  | 'tangent'
  | 'coincident'

export type SketchSolidOperation = 'extrude' | 'revolve' | 'sweep' | 'loft'

export interface SketchSolidOptions {
  depth: number
  /** Height above the sketch plane where an extrusion starts, in mm. */
  start?: number
  angle: number
  axis: 'x' | 'y'
  symmetric: boolean
}

/** Ribbon command id → sketch tool. */
export const SKETCH_TOOL_COMMANDS: Record<string, SketchTool> = {
  line: 'line',
  circle: 'circle',
  circleCenter: 'circleCenter',
  circle3pt: 'circle3pt',
  arc: 'arc',
  arcCenter: 'arcCenter',
  rect: 'rect',
  rectCenter: 'rectCenter',
  square: 'square',
  squareCenter: 'squareCenter',
  polygon: 'polygon',
  slot: 'slot',
  ellipse: 'ellipse',
  spline: 'spline',
  polyline: 'polyline',
  point: 'point',
  text: 'text',
  sketchGear: 'gear',
  moveSketch: 'move',
  rotateSketch: 'rotate',
  offset: 'offset',
  mirrorSketch: 'mirror',
  copySketch: 'copy',
  trim: 'trim',
  extend: 'extend',
  break: 'break',
  filletAll: 'fillet',
  chamferSketch: 'chamfer',
  patternSketch: 'circularPattern',
  construction: 'construction',
  project: 'project',
  dimLinear: 'dimLinear',
  dimAngle: 'dimAngle',
  dimRadius: 'dimRadius',
  dimDiameter: 'dimDiameter',
  erase: 'erase',
  selectSketch: 'select',
  constrainHorizontal: 'horizontal',
  constrainVertical: 'vertical',
  constrainParallel: 'parallel',
  constrainPerpendicular: 'perpendicular',
  constrainEqual: 'equal',
  constrainTangent: 'tangent',
  constrainCoincident: 'coincident',
  pickPlane: 'select',
  plane: 'select',
}

/** Ribbon command id → solid built from the sketch. */
export const SKETCH_SOLID_COMMANDS: Record<string, SketchSolidOperation> = {
  extrude: 'extrude',
  surfaceExtrude: 'extrude',
  revolve: 'revolve',
  surfaceRevolve: 'revolve',
  sweep: 'sweep',
  surfaceSweep: 'sweep',
  loft: 'loft',
  surfaceLoft: 'loft',
}

/** How many clicks each tool needs before it creates geometry. */
export const TOOL_CLICKS: Partial<Record<SketchTool, number>> = {
  line: 2,
  rect: 2,
  rectCenter: 2,
  square: 2,
  squareCenter: 2,
  circle: 2,
  circleCenter: 2,
  circle3pt: 3,
  arc: 3,
  arcCenter: 3,
  polygon: 2,
  slot: 3,
  ellipse: 2,
  point: 1,
  text: 1,
  gear: 2,
  move: 2,
  copy: 2,
  rotate: 3,
  offset: 2,
  mirror: 2,
  trim: 1,
  extend: 1,
  break: 1,
  fillet: 2,
  construction: 1,
  project: 1,
  dimLinear: 2,
  dimAngle: 3,
  dimRadius: 1,
  dimDiameter: 1,
  erase: 1,
  horizontal: 1,
  vertical: 1,
  parallel: 2,
  perpendicular: 2,
  equal: 2,
  tangent: 2,
  coincident: 2,
}

/** Tools that keep collecting clicks instead of creating an entity after N clicks. */
export const CHAINED_TOOLS: SketchTool[] = ['polyline', 'spline']
