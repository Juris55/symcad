import { BufferGeometry, Vector2 } from 'three'
import { iso2768 } from '../geometry/fits'

/**
 * Technical drawing generation (2D drafting).
 *
 * A drawing sheet is plain data — lines and texts in millimetres on an ISO
 * paper — so it can be previewed as SVG and written as DXF or PDF. Views are
 * orthographic projections of the real triangles: feature edges (boundaries and
 * creases) are drawn solid, occluded edges dashed, and a cut plane produces a
 * section with hatching. Dimensions carry the ISO 2768 general tolerance, and
 * the BOM lists quantity, material and mass.
 */
export type DrawingLayer = 'visible' | 'hidden' | 'section' | 'hatch' | 'dim' | 'frame' | 'table' | 'note'

export interface DrawingPart {
  name: string
  geometry: BufferGeometry
  material?: string
}

export interface DrawingLabels {
  front: string
  top: string
  right: string
  section: string
  scale: string
  number: string
  position: string
  name: string
  material: string
  quantity: string
  mass: string
  generalTolerance: string
  weld: string
  revision: string
  date: string
  description: string
  by: string
}

export interface RevisionRow {
  rev: string
  date: string
  description: string
  author: string
}

export const DRAWING_LABELS_EN: DrawingLabels = {
  front: 'Front', top: 'Top', right: 'Right', section: 'Section A–A', scale: 'Scale', number: 'No.',
  position: 'Item', name: 'Description', material: 'Material', quantity: 'Qty', mass: 'Mass, kg',
  generalTolerance: 'General tolerance', weld: 'Weld: fillet a4',
  revision: 'Rev', date: 'Date', description: 'Description', by: 'By',
}

export interface DrawingOptions {
  title: string
  drawingNumber: string
  paper: 'A4' | 'A3'
  projection: 'first' | 'third'
  scale?: number
  sections: boolean
  dimensions: boolean
  bom: boolean
  roughness: number
  toleranceClass: 'f' | 'm' | 'c' | 'v'
  welding: boolean
  author: string
  date?: string
  /** Revision table rows, newest first; omitted when the sheet has none. */
  revisions?: RevisionRow[]
  labels?: Partial<DrawingLabels>
}

export interface SheetLine {
  x1: number
  y1: number
  x2: number
  y2: number
  layer: DrawingLayer
}

export interface SheetText {
  x: number
  y: number
  text: string
  size: number
  layer: DrawingLayer
  align?: 'left' | 'center' | 'right'
  bold?: boolean
}

export interface BomRow {
  position: number
  name: string
  material: string
  quantity: number
  /** Mass in kilograms. */
  mass: number
}

export interface DrawingSheet {
  width: number
  height: number
  scale: number
  lines: SheetLine[]
  texts: SheetText[]
  bom: BomRow[]
  revisions: RevisionRow[]
  title: string
}

const PAPER: Record<DrawingOptions['paper'], { width: number; height: number }> = {
  A4: { width: 297, height: 210 },
  A3: { width: 420, height: 297 },
}

/** Density in g/cm³, for the BOM mass column. */
const DENSITY: Record<string, number> = {
  steel: 7.85, stainless: 7.9, aluminum: 2.7, brass: 8.5, copper: 8.96,
  titanium: 4.43, wood: 0.7, plastic: 1.2, rubber: 1.1,
}

interface Triangle { a: number[]; b: number[]; c: number[]; normal: number[] }

function trianglesOf(geometry: BufferGeometry): Triangle[] {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  const list: Triangle[] = []
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    const a = [attribute.getX(index), attribute.getY(index), attribute.getZ(index)]
    const b = [attribute.getX(index + 1), attribute.getY(index + 1), attribute.getZ(index + 1)]
    const c = [attribute.getX(index + 2), attribute.getY(index + 2), attribute.getZ(index + 2)]
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const length = Math.hypot(nx, ny, nz) || 1
    nx /= length; ny /= length; nz /= length
    list.push({ a, b, c, normal: [nx, ny, nz] })
  }
  if (source !== geometry) source.dispose()
  return list
}

/** Signed volume in mm³ (sum of tetrahedra through the origin). */
export function meshVolume(geometry: BufferGeometry): number {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  let volume = 0
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    const ax = attribute.getX(index), ay = attribute.getY(index), az = attribute.getZ(index)
    const bx = attribute.getX(index + 1), by = attribute.getY(index + 1), bz = attribute.getZ(index + 1)
    const cx = attribute.getX(index + 2), cy = attribute.getY(index + 2), cz = attribute.getZ(index + 2)
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
  }
  if (source !== geometry) source.dispose()
  return Math.abs(volume)
}

const keyOf = (point: number[]) => `${Math.round(point[0] * 1000)},${Math.round(point[1] * 1000)},${Math.round(point[2] * 1000)}`

interface FeatureEdge { a: number[]; b: number[]; normals: number[][] }

/** Boundary and crease edges, which is what a drawing shows. */
function featureEdges(triangles: Triangle[]): FeatureEdge[] {
  const edges = new Map<string, FeatureEdge>()
  for (const triangle of triangles) {
    const corners = [triangle.a, triangle.b, triangle.c]
    for (let index = 0; index < 3; index += 1) {
      const a = corners[index]
      const b = corners[(index + 1) % 3]
      const ka = keyOf(a)
      const kb = keyOf(b)
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
      const existing = edges.get(key)
      if (existing) existing.normals.push(triangle.normal)
      else edges.set(key, { a, b, normals: [triangle.normal] })
    }
  }
  const result: FeatureEdge[] = []
  for (const edge of edges.values()) {
    if (edge.normals.length === 1) { result.push(edge); continue }
    if (edge.normals.length > 2) { result.push(edge); continue }
    const [first, second] = edge.normals
    const cosine = first[0] * second[0] + first[1] * second[1] + first[2] * second[2]
    if (cosine < Math.cos((20 * Math.PI) / 180)) result.push(edge)
  }
  return result
}

interface ViewDef { key: string; labelKey: string; u: number[]; v: number[]; n: number[] }
const VIEWS: ViewDef[] = [
  { key: 'front', labelKey: 'ui.adv_draw_front', u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] },
  { key: 'top', labelKey: 'ui.adv_draw_top', u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0] },
  { key: 'right', labelKey: 'ui.adv_draw_right', u: [0, 0, 1], v: [0, 1, 0], n: [1, 0, 0] },
]
const SECTION_VIEW: ViewDef = { key: 'section', labelKey: 'ui.adv_draw_section', u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const project = (point: number[], view: ViewDef): Vector2 => new Vector2(dot(point, view.u), dot(point, view.v))

interface Projection {
  triangles: Array<{ a: Vector2; b: Vector2; c: Vector2; depth: number[] }>
  edges: SheetLine[]
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
}

function projectView(triangles: Triangle[], edges: FeatureEdge[], view: ViewDef, scale: number): Projection {
  const projectedTriangles = triangles.map((triangle) => ({
    a: project(triangle.a, view),
    b: project(triangle.b, view),
    c: project(triangle.c, view),
    depth: [dot(triangle.a, view.n), dot(triangle.b, view.n), dot(triangle.c, view.n)],
  }))
  const cell = 12
  const buckets = new Map<string, number[]>()
  projectedTriangles.forEach((triangle, index) => {
    const minX = Math.floor(Math.min(triangle.a.x, triangle.b.x, triangle.c.x) / cell)
    const maxX = Math.floor(Math.max(triangle.a.x, triangle.b.x, triangle.c.x) / cell)
    const minY = Math.floor(Math.min(triangle.a.y, triangle.b.y, triangle.c.y) / cell)
    const maxY = Math.floor(Math.max(triangle.a.y, triangle.b.y, triangle.c.y) / cell)
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        const key = `${x},${y}`
        const list = buckets.get(key) ?? []
        list.push(index)
        buckets.set(key, list)
      }
    }
  })
  const inside = (point: Vector2, triangle: { a: Vector2; b: Vector2; c: Vector2 }): [number, number, number] | null => {
    const det = (triangle.b.y - triangle.c.y) * (triangle.a.x - triangle.c.x) + (triangle.c.x - triangle.b.x) * (triangle.a.y - triangle.c.y)
    if (Math.abs(det) < 1e-9) return null
    const l1 = ((triangle.b.y - triangle.c.y) * (point.x - triangle.c.x) + (triangle.c.x - triangle.b.x) * (point.y - triangle.c.y)) / det
    const l2 = ((triangle.c.y - triangle.a.y) * (point.x - triangle.c.x) + (triangle.a.x - triangle.c.x) * (point.y - triangle.c.y)) / det
    const l3 = 1 - l1 - l2
    return l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6 ? [l1, l2, l3] : null
  }
  const occluded = (point: Vector2, depth: number): boolean => {
    const list = buckets.get(`${Math.floor(point.x / cell)},${Math.floor(point.y / cell)}`)
    if (!list) return false
    for (const index of list) {
      const triangle = projectedTriangles[index]
      const weights = inside(point, triangle)
      if (!weights) continue
      const triangleDepth = weights[0] * triangle.depth[0] + weights[1] * triangle.depth[1] + weights[2] * triangle.depth[2]
      if (triangleDepth > depth + 0.05) return true
    }
    return false
  }
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  const addBounds = (point: Vector2) => {
    bounds.minX = Math.min(bounds.minX, point.x)
    bounds.minY = Math.min(bounds.minY, point.y)
    bounds.maxX = Math.max(bounds.maxX, point.x)
    bounds.maxY = Math.max(bounds.maxY, point.y)
  }
  for (const triangle of projectedTriangles) { addBounds(triangle.a); addBounds(triangle.b); addBounds(triangle.c) }
  const lines: SheetLine[] = []
  for (const edge of edges) {
    const a = project(edge.a, view)
    const b = project(edge.b, view)
    addBounds(a); addBounds(b)
    const depthA = dot(edge.a, view.n)
    const depthB = dot(edge.b, view.n)
    let visible = false
    for (const t of [0.15, 0.5, 0.85]) {
      const point = new Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
      if (!occluded(point, depthA + (depthB - depthA) * t)) { visible = true; break }
    }
    const scaled = (point: Vector2) => ({ x: point.x * scale, y: point.y * scale })
    const pa = scaled(a)
    const pb = scaled(b)
    lines.push({ x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, layer: visible ? 'visible' : 'hidden' })
  }
  return {
    triangles: projectedTriangles,
    edges: lines,
    bounds: { minX: bounds.minX * scale, minY: bounds.minY * scale, maxX: bounds.maxX * scale, maxY: bounds.maxY * scale },
  }
}

interface ViewPlacement {
  view: ViewDef
  projection: Projection
  offsetX: number
  offsetY: number
  label: string
}

function place(projection: Projection, offsetX: number, offsetY: number): SheetLine[] {
  return projection.edges.map((line) => ({
    ...line,
    x1: line.x1 + offsetX, y1: line.y1 + offsetY,
    x2: line.x2 + offsetX, y2: line.y2 + offsetY,
  }))
}

function sectionFor(triangles: Triangle[], view: ViewDef, scale: number, planeDepth: number): { lines: SheetLine[]; polygons: Array<[Vector2, Vector2]> } {
  const segments: Array<[Vector2, Vector2]> = []
  for (const triangle of triangles) {
    const corners = [triangle.a, triangle.b, triangle.c]
    const depths = corners.map((corner) => dot(corner, view.n) - planeDepth)
    const cuts: number[][] = []
    for (let index = 0; index < 3; index += 1) {
      const first = depths[index]
      const second = depths[(index + 1) % 3]
      if ((first > 0) !== (second > 0)) {
        const t = first / (first - second)
        const a = corners[index]
        const b = corners[(index + 1) % 3]
        cuts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
      }
    }
    if (cuts.length === 2) segments.push([project(cuts[0], view), project(cuts[1], view)])
  }
  const lines: SheetLine[] = segments.map(([a, b]) => ({
    x1: a.x * scale, y1: a.y * scale, x2: b.x * scale, y2: b.y * scale, layer: 'section',
  }))
  // 45° hatch: scan along the line, keep every other span between crossings.
  const direction = new Vector2(Math.SQRT1_2, Math.SQRT1_2)
  const normal = new Vector2(-Math.SQRT1_2, Math.SQRT1_2)
  let min = Infinity
  let max = -Infinity
  for (const [a, b] of segments) {
    for (const point of [a, b]) {
      const s = point.dot(normal)
      min = Math.min(min, s)
      max = Math.max(max, s)
    }
  }
  if (Number.isFinite(min) && Number.isFinite(max)) {
    const spacing = 2.5 / scale
    for (let s = Math.ceil(min / spacing) * spacing; s <= max; s += spacing) {
      const crossings: number[] = []
      for (const [a, b] of segments) {
        const da = a.dot(normal) - s
        const db = b.dot(normal) - s
        if ((da > 0) !== (db > 0)) {
          const t = da / (da - db)
          const point = new Vector2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)
          crossings.push(point.dot(direction))
        }
      }
      crossings.sort((first, second) => first - second)
      for (let index = 0; index + 1 < crossings.length; index += 2) {
        const start = direction.clone().multiplyScalar(crossings[index]).addScaledVector(normal, s)
        const end = direction.clone().multiplyScalar(crossings[index + 1]).addScaledVector(normal, s)
        lines.push({ x1: start.x * scale, y1: start.y * scale, x2: end.x * scale, y2: end.y * scale, layer: 'hatch' })
      }
    }
  }
  return { lines, polygons: segments }
}

function dimensionLines(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  offsetX: number,
  offsetY: number,
  tolerance: number,
  unit: string,
): { lines: SheetLine[]; texts: SheetText[] } {
  const lines: SheetLine[] = []
  const texts: SheetText[] = []
  const width = bounds.maxX - bounds.minX
  const height = bounds.maxY - bounds.minY
  const format = (value: number) => `${Math.round(value * 10) / 10} ±${tolerance}`
  const y = bounds.minY + offsetY - 10
  lines.push({ x1: bounds.minX + offsetX, y1: y, x2: bounds.maxX + offsetX, y2: y, layer: 'dim' })
  lines.push({ x1: bounds.minX + offsetX, y1: y - 2, x2: bounds.minX + offsetX, y2: y + 2, layer: 'dim' })
  lines.push({ x1: bounds.maxX + offsetX, y1: y - 2, x2: bounds.maxX + offsetX, y2: y + 2, layer: 'dim' })
  lines.push({ x1: bounds.minX + offsetX, y1: bounds.minY + offsetY, x2: bounds.minX + offsetX, y2: y + 2, layer: 'dim' })
  lines.push({ x1: bounds.maxX + offsetX, y1: bounds.minY + offsetY, x2: bounds.maxX + offsetX, y2: y + 2, layer: 'dim' })
  texts.push({ x: (bounds.minX + bounds.maxX) / 2 + offsetX, y: y + 1.2, text: format(width), size: 3, layer: 'dim', align: 'center' })
  const x = bounds.minX + offsetX - 10
  lines.push({ x1: x, y1: bounds.minY + offsetY, x2: x, y2: bounds.maxY + offsetY, layer: 'dim' })
  lines.push({ x1: x - 2, y1: bounds.minY + offsetY, x2: x + 2, y2: bounds.minY + offsetY, layer: 'dim' })
  lines.push({ x1: x - 2, y1: bounds.maxY + offsetY, x2: x + 2, y2: bounds.maxY + offsetY, layer: 'dim' })
  lines.push({ x1: bounds.minX + offsetX, y1: bounds.minY + offsetY, x2: x - 2, y2: bounds.minY + offsetY, layer: 'dim' })
  lines.push({ x1: bounds.minX + offsetX, y1: bounds.maxY + offsetY, x2: x - 2, y2: bounds.maxY + offsetY, layer: 'dim' })
  texts.push({ x: x - 1.2, y: (bounds.minY + bounds.maxY) / 2 + offsetY, text: format(height) + ` ${unit}`, size: 3, layer: 'dim', align: 'center' })
  return { lines, texts }
}

function roughnessSymbol(x: number, y: number, value: number): { lines: SheetLine[]; texts: SheetText[] } {
  return {
    lines: [
      { x1: x, y1: y, x2: x + 2, y2: y - 4, layer: 'note' },
      { x1: x + 2, y1: y - 4, x2: x + 4, y2: y + 4, layer: 'note' },
      { x1: x + 4, y1: y + 4, x2: x + 12, y2: y + 4, layer: 'note' },
    ],
    texts: [{ x: x + 5, y: y + 5, text: `Ra ${value}`, size: 2.8, layer: 'note' }],
  }
}

/** Build the complete drawing sheet for the given bodies. */
export function buildDrawingSheet(parts: DrawingPart[], options: DrawingOptions): DrawingSheet {
  const labels: DrawingLabels = { ...DRAWING_LABELS_EN, ...(options.labels ?? {}) }
  const paper = PAPER[options.paper]
  const frame = { left: 10, bottom: 10, right: paper.width - 10, top: paper.height - 10 }
  const titleWidth = 180
  const titleHeight = 42
  const titleX = frame.right - titleWidth
  const titleY = frame.bottom
  const bomRows: BomRow[] = []
  const grouped = new Map<string, { name: string; material: string; quantity: number; volume: number }>()
  for (const part of parts) {
    const volume = meshVolume(part.geometry)
    const material = part.material ?? 'steel'
    const key = `${part.name}|${material}`
    const existing = grouped.get(key)
    if (existing) existing.quantity += 1
    else grouped.set(key, { name: part.name, material, quantity: 1, volume })
  }
  let position = 1
  for (const entry of grouped.values()) {
    const density = DENSITY[entry.material] ?? DENSITY.steel
    bomRows.push({
      position, name: entry.name, material: entry.material, quantity: entry.quantity,
      mass: Math.round((entry.volume / 1000) * density * entry.quantity) / 1000,
    })
    position += 1
  }

  // Auto scale: pick the largest standard scale at which every view fits.
  const allTriangles = parts.map((part) => trianglesOf(part.geometry))
  const allEdges = allTriangles.map((triangles) => featureEdges(triangles))
  const scaleOptions = [1, 1.5, 2, 2.5, 5, 10, 20, 25, 50, 100]
  const viewAreaWidth = titleX - frame.left - 35
  const viewAreaHeight = frame.top - frame.bottom - titleHeight - 25
  let scale = options.scale ?? 0
  if (!scale) {
    scale = scaleOptions[scaleOptions.length - 1]
    for (const candidate of scaleOptions) {
      const projections = VIEWS.map((view) => {
        const projected = allTriangles.map((triangles, index) => projectView(triangles, allEdges[index], view, candidate))
        const width = Math.max(...projected.map((entry) => entry.bounds.maxX - entry.bounds.minX), 0)
        const height = Math.max(...projected.map((entry) => entry.bounds.maxY - entry.bounds.minY), 0)
        return { width, height }
      })
      const widthTotal = projections[0].width + projections[2].width + 30
      const heightTotal = projections[0].height + projections[1].height + 20
      if (widthTotal <= viewAreaWidth && heightTotal <= viewAreaHeight) { scale = candidate; break }
    }
  }
  const lines: SheetLine[] = []
  const texts: SheetText[] = []
  const projectedViews = VIEWS.map((view) => ({
    view,
    projections: allTriangles.map((triangles, index) => projectView(triangles, allEdges[index], view, scale)),
  }))
  const front = projectedViews[0].projections[0]
  const top = projectedViews[1].projections[0]
  const right = projectedViews[2].projections[0]
  const frontHeight = front.bounds.maxY - front.bounds.minY
  const frontWidth = front.bounds.maxX - front.bounds.minX
  const originX = frame.left + 22 - front.bounds.minX
  const originY = frame.top - titleHeight - 18 - front.bounds.maxY
  const placements: ViewPlacement[] = [
    { view: VIEWS[0], projection: front, offsetX: originX, offsetY: originY, label: VIEWS[0].key },
    {
      view: VIEWS[1], projection: top,
      offsetX: originX,
      offsetY: options.projection === 'first' ? originY - frontHeight - 22 : originY + frontHeight + 22,
      label: VIEWS[1].key,
    },
    {
      view: VIEWS[2], projection: right,
      offsetX: originX + frontWidth + 35,
      offsetY: originY,
      label: VIEWS[2].key,
    },
  ]
  for (const placement of placements) {
    for (const partProjections of projectedViews[placements.indexOf(placement)].projections) {
      lines.push(...place(partProjections, placement.offsetX, placement.offsetY))
    }
    const label = placement.view.key === 'front' ? labels.front : placement.view.key === 'top' ? labels.top : labels.right
    texts.push({ x: placement.offsetX, y: placement.offsetY + placement.projection.bounds.minY - 6, text: label, size: 3.2, layer: 'note', align: 'center' })
    if (options.dimensions) {
      const tolerance = iso2768(Math.max(placement.projection.bounds.maxX - placement.projection.bounds.minX, placement.projection.bounds.maxY - placement.projection.bounds.minY) / scale, options.toleranceClass)
      const dimension = dimensionLines(placement.projection.bounds, placement.offsetX, placement.offsetY, tolerance, 'mm')
      lines.push(...dimension.lines)
      texts.push(...dimension.texts)
    }
  }
  const symbol = roughnessSymbol(originX + frontWidth + 6, originY + frontHeight + 12, options.roughness)
  lines.push(...symbol.lines)
  texts.push(...symbol.texts)

  if (options.sections) {
    const centre = allTriangles.length
      ? (() => {
        let min = Infinity
        let max = -Infinity
        for (const triangles of allTriangles) {
          for (const triangle of triangles) {
            for (const point of [triangle.a, triangle.b, triangle.c]) {
              const depth = dot(point, SECTION_VIEW.n)
              min = Math.min(min, depth)
              max = Math.max(max, depth)
            }
          }
        }
        return (min + max) / 2
      })()
      : 0
    const sectionX = originX + frontWidth + 35
    const sectionY = originY - frontHeight - 22
    for (const triangles of allTriangles) {
      const section = sectionFor(triangles, SECTION_VIEW, scale, centre)
      for (const line of section.lines) lines.push({ ...line, x1: line.x1 + sectionX, y1: line.y1 + sectionY, x2: line.x2 + sectionX, y2: line.y2 + sectionY })
    }
    texts.push({ x: sectionX + frontWidth / 2, y: sectionY - 8, text: labels.section, size: 3.2, layer: 'note', align: 'center' })
    lines.push({ x1: originX + frontWidth / 2 - 12, y1: originY + frontHeight + 3, x2: originX + frontWidth / 2 + 12, y2: originY + frontHeight + 3, layer: 'dim' })
    texts.push({ x: originX + frontWidth / 2 + 14, y: originY + frontHeight + 2, text: 'A', size: 3.2, layer: 'note' })
  }

  if (options.welding) {
    texts.push({ x: frame.left + 12, y: frame.top - 12, text: `${labels.weld} · Ra ${options.roughness}`, size: 3, layer: 'note' })
  }
  // Datum and a perpendicularity control frame (GD&T) on the front view.
  const datumX = originX + frontWidth + 2
  lines.push({ x1: datumX, y1: originY, x2: datumX, y2: originY + 5, layer: 'note' })
  lines.push({ x1: datumX, y1: originY, x2: datumX - 4, y2: originY - 2, layer: 'note' })
  lines.push({ x1: datumX, y1: originY, x2: datumX + 4, y2: originY - 2, layer: 'note' })
  lines.push({ x1: datumX, y1: originY, x2: datumX, y2: originY - 2, layer: 'note' })
  texts.push({ x: datumX + 2, y: originY - 2, text: 'A', size: 3.4, layer: 'note' })
  lines.push({ x1: datumX - 10, y1: originY + 16, x2: datumX + 22, y2: originY + 16, layer: 'note' })
  lines.push({ x1: datumX - 10, y1: originY + 10, x2: datumX + 22, y2: originY + 10, layer: 'note' })
  lines.push({ x1: datumX - 10, y1: originY + 10, x2: datumX - 10, y2: originY + 16, layer: 'note' })
  lines.push({ x1: datumX + 22, y1: originY + 10, x2: datumX + 22, y2: originY + 16, layer: 'note' })
  texts.push({ x: datumX - 7, y: originY + 11.5, text: '⊥ 0.05 A', size: 3, layer: 'note' })

  // Frame and title block.
  lines.push(
    { x1: frame.left, y1: frame.bottom, x2: frame.right, y2: frame.bottom, layer: 'frame' },
    { x1: frame.right, y1: frame.bottom, x2: frame.right, y2: frame.top, layer: 'frame' },
    { x1: frame.right, y1: frame.top, x2: frame.left, y2: frame.top, layer: 'frame' },
    { x1: frame.left, y1: frame.top, x2: frame.left, y2: frame.bottom, layer: 'frame' },
    { x1: titleX, y1: titleY, x2: titleX, y2: titleY + titleHeight, layer: 'frame' },
    { x1: titleX, y1: titleY + 20, x2: frame.right, y2: titleY + 20, layer: 'frame' },
    { x1: titleX + 110, y1: titleY, x2: titleX + 110, y2: titleY + 20, layer: 'frame' },
  )
  const date = options.date ?? new Date().toISOString().slice(0, 10)
  texts.push(
    { x: titleX + 4, y: titleY + 31, text: options.title || 'SymCad', size: 6, layer: 'table', bold: true },
    { x: titleX + 4, y: titleY + 23, text: `${labels.number} ${options.drawingNumber || '—'}`, size: 3.4, layer: 'table' },
    { x: titleX + 4, y: titleY + 13, text: `${labels.scale} 1:${Math.round(scale * 100) / 100}`, size: 3, layer: 'table' },
    { x: titleX + 4, y: titleY + 6, text: `${options.author} · ${date}`, size: 3, layer: 'table' },
    { x: titleX + 114, y: titleY + 13, text: `ISO 2768-${options.toleranceClass}`, size: 3, layer: 'table' },
    { x: titleX + 114, y: titleY + 6, text: 'SymCad 0.13.75', size: 3, layer: 'table' },
    { x: frame.left + 2, y: frame.bottom - 7, text: `Ra ${options.roughness} · ${labels.generalTolerance} ISO 2768-${options.toleranceClass}`, size: 2.8, layer: 'note' },
  )
  if (options.bom) {
    const rowHeight = 7
    const top = titleY + titleHeight + 8 + rowHeight * (bomRows.length + 1)
    const columns = [titleX, titleX + 10, titleX + 100, titleX + 132, titleX + 156, frame.right]
    lines.push(
      { x1: columns[0], y1: top, x2: frame.right, y2: top, layer: 'table' },
      { x1: columns[0], y1: top - rowHeight, x2: frame.right, y2: top - rowHeight, layer: 'table' },
    )
    for (const x of columns.slice(1, -1)) lines.push({ x1: x, y1: top, x2: x, y2: top - rowHeight * (bomRows.length + 1), layer: 'table' })
    lines.push({ x1: columns[0], y1: top - rowHeight * (bomRows.length + 1), x2: frame.right, y2: top - rowHeight * (bomRows.length + 1), layer: 'table' })
    texts.push(
      { x: columns[0] + 2, y: top - 5, text: labels.position, size: 2.8, layer: 'table' },
      { x: columns[1] + 2, y: top - 5, text: labels.name, size: 2.8, layer: 'table' },
      { x: columns[2] + 2, y: top - 5, text: labels.material, size: 2.8, layer: 'table' },
      { x: columns[3] + 2, y: top - 5, text: labels.quantity, size: 2.8, layer: 'table' },
      { x: columns[4] + 2, y: top - 5, text: labels.mass, size: 2.8, layer: 'table' },
    )
    bomRows.forEach((row, index) => {
      const y = top - rowHeight * (index + 2) + 2.2
      lines.push({ x1: columns[0], y1: top - rowHeight * (index + 2), x2: frame.right, y2: top - rowHeight * (index + 2), layer: 'table' })
      texts.push(
        { x: columns[0] + 2, y, text: String(row.position), size: 2.8, layer: 'table' },
        { x: columns[1] + 2, y, text: row.name.slice(0, 40), size: 2.8, layer: 'table' },
        { x: columns[2] + 2, y, text: row.material, size: 2.8, layer: 'table' },
        { x: columns[3] + 2, y, text: String(row.quantity), size: 2.8, layer: 'table' },
        { x: columns[4] + 2, y, text: row.mass.toFixed(3), size: 2.8, layer: 'table' },
      )
    })
  }

  const revisions = (options.revisions ?? []).slice(0, 6)
  if (revisions.length) {
    const rowHeight = 6
    const columns = [titleX, titleX + 14, titleX + 38, frame.right - 26, frame.right]
    const bomHeight = options.bom ? (bomRows.length + 1) * 7 + 8 : 0
    const top = titleY + titleHeight + bomHeight + 8 + rowHeight * (revisions.length + 1)
    lines.push(
      { x1: columns[0], y1: top, x2: frame.right, y2: top, layer: 'table' },
      { x1: columns[0], y1: top - rowHeight, x2: frame.right, y2: top - rowHeight, layer: 'table' },
      { x1: columns[0], y1: top - rowHeight * (revisions.length + 1), x2: frame.right, y2: top - rowHeight * (revisions.length + 1), layer: 'table' },
    )
    for (const x of columns.slice(1, -1)) {
      lines.push({ x1: x, y1: top, x2: x, y2: top - rowHeight * (revisions.length + 1), layer: 'table' })
    }
    texts.push(
      { x: columns[0] + 1.5, y: top - 4, text: labels.revision, size: 2.6, layer: 'table', bold: true },
      { x: columns[1] + 1.5, y: top - 4, text: labels.date, size: 2.6, layer: 'table', bold: true },
      { x: columns[2] + 1.5, y: top - 4, text: labels.description, size: 2.6, layer: 'table', bold: true },
      { x: columns[3] + 1.5, y: top - 4, text: labels.by, size: 2.6, layer: 'table', bold: true },
    )
    revisions.forEach((row, index) => {
      const y = top - rowHeight * (index + 2) + 2
      lines.push({ x1: columns[0], y1: top - rowHeight * (index + 2), x2: frame.right, y2: top - rowHeight * (index + 2), layer: 'table' })
      texts.push(
        { x: columns[0] + 1.5, y, text: row.rev, size: 2.6, layer: 'table' },
        { x: columns[1] + 1.5, y, text: row.date, size: 2.6, layer: 'table' },
        { x: columns[2] + 1.5, y, text: row.description.slice(0, 52), size: 2.6, layer: 'table' },
        { x: columns[3] + 1.5, y, text: row.author.slice(0, 12), size: 2.6, layer: 'table' },
      )
    })
  }

  return { width: paper.width, height: paper.height, scale, lines, texts, bom: bomRows, revisions, title: options.title }
}


/** SVG preview of the sheet, with the sheet's bottom-left origin flipped. */
export function drawingToSvg(sheet: DrawingSheet): string {
  const stroke: Record<DrawingLayer, string> = {
    visible: '#111', hidden: '#777', section: '#111', hatch: '#555', dim: '#1f6feb',
    frame: '#111', table: '#111', note: '#7a3fa0',
  }
  const width: Record<DrawingLayer, number> = {
    visible: 0.35, hidden: 0.22, section: 0.4, hatch: 0.18, dim: 0.2, frame: 0.5, table: 0.25, note: 0.25,
  }
  const dashed = new Set<DrawingLayer>(['hidden'])
  const lines = sheet.lines.map((line) => {
    const y1 = sheet.height - line.y1
    const y2 = sheet.height - line.y2
    return `<line x1="${line.x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${line.x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${stroke[line.layer]}" stroke-width="${width[line.layer]}"${dashed.has(line.layer) ? ' stroke-dasharray="2 1.4"' : ''} />`
  }).join('')
  const texts = sheet.texts.map((text) => {
    const anchor = text.align === 'center' ? 'middle' : text.align === 'right' ? 'end' : 'start'
    return `<text x="${text.x.toFixed(2)}" y="${(sheet.height - text.y).toFixed(2)}" font-size="${text.size}" font-family="Arial, Helvetica, sans-serif" fill="${stroke[text.layer]}"${text.bold ? ' font-weight="700"' : ''} text-anchor="${anchor}">${escapeXml(text.text)}</text>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.width} ${sheet.height}" width="${sheet.width}" height="${sheet.height}" style="background:#fff"><rect width="${sheet.width}" height="${sheet.height}" fill="#fff"/>${lines}${texts}</svg>`
}

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const DXF_LAYERS: Array<[DrawingLayer, number]> = [
  ['visible', 7], ['hidden', 8], ['section', 7], ['hatch', 8], ['dim', 5], ['frame', 7], ['table', 7], ['note', 6],
]

/** ASCII DXF R12, one layer per drawing layer. */
export function drawingToDxf(sheet: DrawingSheet): string {
  const parts: string[] = []
  const push = (...values: Array<string | number>) => { for (const value of values) parts.push(String(value)) }
  push('0', 'SECTION', '2', 'HEADER')
  push('9', '$ACADVER', '1', 'AC1009')
  push('9', '$INSUNITS', '70', 4)
  push('9', '$EXTMIN', '10', 0, '20', 0)
  push('9', '$EXTMAX', '10', sheet.width, '20', sheet.height)
  push('0', 'ENDSEC')
  push('0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', DXF_LAYERS.length)
  for (const [layer, color] of DXF_LAYERS) {
    push('0', 'LAYER', '2', layer.toUpperCase(), '70', 0, '62', color, '6', layer === 'hidden' ? 'DASHED' : 'CONTINUOUS')
  }
  push('0', 'ENDTAB', '0', 'ENDSEC')
  push('0', 'SECTION', '2', 'ENTITIES')
  for (const line of sheet.lines) {
    push('0', 'LINE', '8', line.layer.toUpperCase(), '10', line.x1.toFixed(4), '20', line.y1.toFixed(4), '30', 0,
      '11', line.x2.toFixed(4), '21', line.y2.toFixed(4), '31', 0)
  }
  for (const text of sheet.texts) {
    push('0', 'TEXT', '8', text.layer.toUpperCase(), '10', text.x.toFixed(4), '20', text.y.toFixed(4), '30', 0,
      '40', text.size, '1', text.text, '7', 'STANDARD', '72', text.align === 'center' ? 1 : text.align === 'right' ? 2 : 0,
      '11', text.x.toFixed(4), '21', text.y.toFixed(4), '31', 0)
  }
  push('0', 'ENDSEC', '0', 'EOF')
  return `${parts.join('\n')}\n`
}

/** PDF-safe text: the fourteen standard fonts carry WinAnsi, not full Unicode. */
function pdfText(text: string): string {
  const map: Record<string, string> = {
    ā: 'a', č: 'c', ē: 'e', ģ: 'g', ī: 'i', ķ: 'k', ļ: 'l', ņ: 'n', š: 's', ū: 'u', ž: 'z',
    Ā: 'A', Č: 'C', Ē: 'E', Ģ: 'G', Ī: 'I', Ķ: 'K', Ļ: 'L', Ņ: 'N', Š: 'S', Ū: 'U', Ž: 'Z',
    ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z',
    ė: 'e', ų: 'u', į: 'i',
    ә: 'a', ғ: 'g', қ: 'k', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i',
    Ә: 'A', Ғ: 'G', Қ: 'K', Ң: 'N', Ө: 'O', Ұ: 'U', Ү: 'U', Һ: 'H', І: 'I',
    '–': '-', '—': '-', '·': '.', '⊥': '|', '⌀': 'O', '±': '+/-',
  }
  return [...text].map((character) => map[character] ?? (character.charCodeAt(0) < 256 ? character : '?')).join('')
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

const mmToPt = 2.834645669

/** Vector PDF (one page) with Helvetica text, built without a PDF library. */
export function drawingToPdf(sheet: DrawingSheet): Uint8Array {
  const content: string[] = []
  const layers = new Map<DrawingLayer, string[]>()
  const put = (layer: DrawingLayer, text: string) => {
    const list = layers.get(layer) ?? []
    list.push(text)
    layers.set(layer, list)
  }
  for (const line of sheet.lines) {
    put(line.layer, `${(line.x1 * mmToPt).toFixed(2)} ${(line.y1 * mmToPt).toFixed(2)} m ${(line.x2 * mmToPt).toFixed(2)} ${(line.y2 * mmToPt).toFixed(2)} l S`)
  }
  const widths: Record<DrawingLayer, number> = {
    visible: 0.35, hidden: 0.2, section: 0.4, hatch: 0.15, dim: 0.2, frame: 0.5, table: 0.22, note: 0.22,
  }
  for (const [layer, list] of layers) {
    content.push(`q 0 ${widths[layer]} ${layer === 'dim' ? '0 0.1 0.7' : '0 0 0'} RG ${list.join(' ')} Q`)
  }
  for (const text of sheet.texts) {
    const size = text.size * mmToPt
    const estimated = pdfText(text.text).length * size * 0.52
    const x = (text.align === 'center' ? text.x * mmToPt - estimated / 2 : text.align === 'right' ? text.x * mmToPt - estimated : text.x * mmToPt).toFixed(2)
    const y = (text.y * mmToPt).toFixed(2)
    content.push(`BT /${text.bold ? 'F2' : 'F1'} ${size.toFixed(2)} Tf ${x} ${y} Td (${pdfText(text.text)}) Tj ET`)
  }
  const stream = content.join('\n')
  const objects: string[] = []
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'
  objects[3] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(sheet.width * mmToPt).toFixed(2)} ${(sheet.height * mmToPt).toFixed(2)}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`
  objects[4] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objects[6] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  const header = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n'
  let body = header
  const offsets: number[] = []
  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = body.length
    body += `${index} 0 obj\n${objects[index]}\nendobj\n`
  }
  const xrefStart = body.length
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let index = 1; index < objects.length; index += 1) {
    body += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return new TextEncoder().encode(body)
}

export interface BomCsvHeaders {
  position: string
  name: string
  material: string
  quantity: string
  mass: string
}

/** CSV for a spreadsheet (semicolon separated). The headers are passed in the
 *  interface language; the default keeps the Latvian column names for callers
 *  that export without a language context. */
export function bomToCsv(rows: BomRow[], headers?: BomCsvHeaders, decimal: ',' | '.' = ','): string {
  const labels = headers ?? {
    position: 'Poz.', name: 'Nosaukums', material: 'Materiāls', quantity: 'Daudzums', mass: 'Masa, kg',
  }
  const quoted = (value: string) => `"${value.replace(/"/g, '""')}"`
  const header = [labels.position, labels.name, labels.material, labels.quantity, labels.mass].join(';')
  const body = rows.map((row) => [
    row.position, quoted(row.name), quoted(row.material), row.quantity, row.mass.toFixed(3).replace('.', decimal),
  ].join(';'))
  return [header, ...body, ''].join('\r\n')
}

/** Total projected size of a view, used by the layout tests. */
export function sheetExtent(sheet: DrawingSheet): { width: number; height: number } {
  let minX = 0, minY = 0, maxX = sheet.width, maxY = sheet.height
  for (const line of sheet.lines) {
    minX = Math.min(minX, line.x1, line.x2)
    minY = Math.min(minY, line.y1, line.y2)
    maxX = Math.max(maxX, line.x1, line.x2)
    maxY = Math.max(maxY, line.y1, line.y2)
  }
  return { width: maxX - minX, height: maxY - minY }
}
