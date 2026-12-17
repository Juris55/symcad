import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three'
import { ADDITION, Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { surfaceBounds, type SurfaceAxis, type SurfaceSide } from './surfaceOps'

/**
 * Mesh-level sheet-metal tools: Vent and Tab and Slot.
 *
 * Vent cuts a row of louver slots through the chosen outer face. Tab and Slot
 * adds tabs on the selected body and cuts matching slots into another body.
 * Both use CSG brushes on the triangle mesh, like the other solid features.
 */
export type SheetAxis = SurfaceAxis
export type SheetSide = SurfaceSide
export type SheetToolKind = 'vent' | 'tabSlot'
export type SheetApplyParams =
  | ({ kind: 'vent' } & VentParams)
  | ({ kind: 'tabSlot' } & TabSlotParams)

export interface VentParams {
  axis: SheetAxis
  /** Slot length, millimetres. */
  length: number
  /** Total width across the slot row, millimetres. */
  width: number
  /** Number of slots. */
  slats: number
  /** Width of one slot, millimetres. */
  slotWidth: number
}

export interface TabSlotParams {
  axis: SheetAxis
  side: SheetSide
  /** Body that receives the matching slots; null makes only tabs. */
  targetId: string | null
  count: number
  tabWidth: number
  tabLength: number
  clearance: number
}

export interface MeshFrame {
  position: [number, number, number]
  scale: [number, number, number]
}

export interface TabSlotInput {
  tabGeometry: BufferGeometry
  tabFrame: MeshFrame
  slotGeometry: BufferGeometry | null
  slotFrame: MeshFrame | null
  params: TabSlotParams
}

export interface TabSlotResult {
  tab: BufferGeometry
  slot: BufferGeometry | null
}

const AXIS: Record<SheetAxis, number> = { x: 0, y: 1, z: 2 }
const evaluator = new Evaluator()
evaluator.useGroups = false

function brushOf(geometry: BufferGeometry): Brush {
  const source = geometry.clone()
  const count = source.getAttribute('position')?.count ?? 0
  if (!source.getAttribute('uv')) source.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  if (!source.getAttribute('normal')) source.computeVertexNormals()
  const brush = new Brush(source)
  brush.updateMatrixWorld(true)
  return brush
}

function runCsg(base: BufferGeometry, tools: BufferGeometry[], operation: number): BufferGeometry {
  let result = brushOf(base)
  for (const tool of tools) {
    result = evaluator.evaluate(result, brushOf(tool), operation)
  }
  const geometry = result.geometry.clone()
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('color')
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function perpendicularAxes(axis: number): [number, number] {
  const others = [0, 1, 2].filter((index) => index !== axis)
  return [others[0], others[1]]
}

function boxAt(dims: [number, number, number], center: [number, number, number]): BoxGeometry {
  const geometry = new BoxGeometry(dims[0], dims[1], dims[2])
  geometry.translate(center[0], center[1], center[2])
  return geometry
}

/** Cut a row of slots through the chosen face of a sheet body. */
export function cutVent(geometry: BufferGeometry, params: VentParams): BufferGeometry {
  const slats = Math.round(params.slats)
  if (!Number.isFinite(params.length) || !Number.isFinite(params.width) || !Number.isFinite(params.slotWidth)
    || params.length <= 0 || params.width <= 0 || params.slotWidth <= 0 || slats < 1 || slats > 40) {
    throw new Error('sheet: invalid vent sizes')
  }
  const axis = AXIS[params.axis]
  const [p, q] = perpendicularAxes(axis)
  const { min, max } = surfaceBounds(geometry)
  const sizeP = max[p] - min[p]
  const sizeQ = max[q] - min[q]
  const sizeA = max[axis] - min[axis]
  if (sizeP <= 0 || sizeQ <= 0 || sizeA <= 0) throw new Error('sheet: empty body')
  const length = Math.min(params.length, sizeP * 0.98)
  const ventWidth = Math.min(params.width, sizeQ * 0.98)
  const slotWidth = Math.min(params.slotWidth, (ventWidth / slats) * 0.9)
  if (length <= 0.05 || slotWidth <= 0.02) throw new Error('sheet: vent does not fit the face')
  const centerP = (min[p] + max[p]) / 2
  const centerQ = (min[q] + max[q]) / 2
  const centerA = (min[axis] + max[axis]) / 2
  const cutters: BufferGeometry[] = []
  for (let index = 0; index < slats; index += 1) {
    const offset = -ventWidth / 2 + ventWidth * ((index + 0.5) / slats)
    const dims: [number, number, number] = [0, 0, 0]
    dims[axis] = sizeA + 4
    dims[p] = length
    dims[q] = slotWidth
    const center: [number, number, number] = [0, 0, 0]
    center[axis] = centerA
    center[p] = centerP
    center[q] = centerQ + offset
    cutters.push(boxAt(dims, center))
  }
  return runCsg(geometry, cutters, SUBTRACTION)
}

/** Add tabs to one body and matching slots into a second body. */
export function applyTabAndSlot(input: TabSlotInput): TabSlotResult {
  const { params } = input
  const count = Math.round(params.count)
  if (!Number.isFinite(params.tabWidth) || !Number.isFinite(params.tabLength) || !Number.isFinite(params.clearance)
    || params.tabWidth <= 0 || params.tabLength <= 0 || params.clearance < 0 || count < 1 || count > 30) {
    throw new Error('sheet: invalid tab sizes')
  }
  const axis = AXIS[params.axis]
  const [p, q] = perpendicularAxes(axis)
  const tabBounds = surfaceBounds(input.tabGeometry)
  const tabSizeQ = tabBounds.max[q] - tabBounds.min[q]
  const extreme = params.side === 'positive' ? tabBounds.max[axis] : tabBounds.min[axis]
  const sign = params.side === 'positive' ? 1 : -1
  // Spread the tabs across 70% of the edge, but never let a wide requested
  // tab push the row beyond the body itself.
  const span = Math.min(Math.max(params.tabWidth, tabSizeQ * 0.7), tabSizeQ)
  const tabSize = Math.min(params.tabWidth, (span / count) * 0.9)
  if (tabSize <= 0.02) throw new Error('sheet: tabs do not fit the edge')
  const centerP = (tabBounds.min[p] + tabBounds.max[p]) / 2
  const centerQ = (tabBounds.min[q] + tabBounds.max[q]) / 2
  const tabBoxes: BufferGeometry[] = []
  const offsets: number[] = []
  for (let index = 0; index < count; index += 1) {
    const offset = -span / 2 + span * ((index + 0.5) / count)
    offsets.push(offset)
    const dims: [number, number, number] = [0, 0, 0]
    dims[axis] = params.tabLength + 0.2
    dims[p] = tabSize
    dims[q] = tabSize
    const center: [number, number, number] = [0, 0, 0]
    center[axis] = extreme + sign * (params.tabLength / 2 - 0.1)
    center[p] = centerP
    center[q] = centerQ + offset
    tabBoxes.push(boxAt(dims, center))
  }
  const tab = runCsg(input.tabGeometry, tabBoxes, ADDITION)

  if (!input.slotGeometry || !input.slotFrame) return { tab, slot: null }
  const slotBounds = surfaceBounds(input.slotGeometry)
  const slotCenterA = (slotBounds.min[axis] + slotBounds.max[axis]) / 2
  const slotSizeA = slotBounds.max[axis] - slotBounds.min[axis]
  if (slotSizeA <= 0) return { tab, slot: input.slotGeometry.clone() }
  const safeScale = (value: number) => (Math.abs(value) > 1e-9 ? value : 1)
  const slotBoxes: BufferGeometry[] = []
  for (const offset of offsets) {
    const worldP = input.tabFrame.position[p] + centerP * input.tabFrame.scale[p]
    const worldQ = input.tabFrame.position[q] + (centerQ + offset) * input.tabFrame.scale[q]
    const localP = (worldP - input.slotFrame.position[p]) / safeScale(input.slotFrame.scale[p])
    const localQ = (worldQ - input.slotFrame.position[q]) / safeScale(input.slotFrame.scale[q])
    const slotP = (tabSize * Math.abs(input.tabFrame.scale[p])) / Math.abs(safeScale(input.slotFrame.scale[p])) + params.clearance
    const slotQ = (tabSize * Math.abs(input.tabFrame.scale[q])) / Math.abs(safeScale(input.slotFrame.scale[q])) + params.clearance
    const dims: [number, number, number] = [0, 0, 0]
    dims[axis] = slotSizeA + 4
    dims[p] = slotP
    dims[q] = slotQ
    const center: [number, number, number] = [0, 0, 0]
    center[axis] = slotCenterA
    center[p] = localP
    center[q] = localQ
    slotBoxes.push(boxAt(dims, center))
  }
  const slot = runCsg(input.slotGeometry, slotBoxes, SUBTRACTION)
  return { tab, slot }
}
