import { BufferGeometry, Vector2 } from 'three'
import { iso2768 } from '../geometry/fits'
import { encodePdfText, pdfFont } from './pdfFont'
import { APP_VERSION } from '../../utils/appVersion'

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
export type DimensionArrow = 'arrow' | 'open' | 'tick'
export type DimensionTolerance = 'symmetric' | 'limits' | 'basic'
export interface DimensionStyle {
  arrow: DimensionArrow
  tolerance: DimensionTolerance
}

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
  page: string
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
  revision: 'Rev', date: 'Date', description: 'Description', by: 'By', page: 'Page',
}

export interface DrawingLogo {
  /** JPEG data URL, ready to embed in PDF and SVG. */
  dataUrl: string
  pixelWidth: number
  pixelHeight: number
}

export interface DrawingOptions {
  title: string
  drawingNumber: string
  paper: 'A4' | 'A3' | 'A2'
  projection: 'first' | 'third'
  scale?: number
  sections: boolean
  dimensions: boolean
  bom: boolean
  roughness: number
  toleranceClass: 'f' | 'm' | 'c' | 'v'
  welding: boolean
  author: string
  /** Optional company name in the title block. */
  company?: string
  /** Optional logo in the title block. */
  logo?: DrawingLogo
  date?: string
  /** Revision table rows, newest first; omitted when the sheet has none. */
  revisions?: RevisionRow[]
  /** Page numbering for multi-page PDF exports; omitted on a single-page sheet. */
  page?: { index: number; total: number }
  /** Arrowhead and tolerance presentation for dimensions. */
  dimensionStyle?: DimensionStyle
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
  /** Counter-clockwise rotation in sheet degrees; omitted when horizontal. */
  rotate?: number
}

export interface BomRow {
  position: number
  name: string
  material: string
  quantity: number
  /** Mass in kilograms. */
  mass: number
}

export interface SheetPolygon {
  points: Array<[number, number]>
  layer: DrawingLayer
}

export interface SheetLogo {
  dataUrl: string
  pixelWidth: number
  pixelHeight: number
  x: number
  y: number
  width: number
  height: number
}

export interface DrawingSheet {
  width: number
  height: number
  scale: number
  lines: SheetLine[]
  polygons: SheetPolygon[]
  texts: SheetText[]
  logo?: SheetLogo
  bom: BomRow[]
  revisions: RevisionRow[]
  title: string
}

const PAPER: Record<DrawingOptions['paper'], { width: number; height: number }> = {
  A4: { width: 297, height: 210 },
  A3: { width: 420, height: 297 },
  A2: { width: 594, height: 420 },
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

interface FeatureEdge { a: number[]; b: number[]; normals: number[][]; curved?: boolean }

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

interface CircleFeature { center: number[]; axis: number[]; radius: number; span: number; closed: boolean; anchors?: number[][] }

const subtract = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const crossProduct = (a: number[], b: number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

/** Least-squares circle through ordered 3D points, with the angular span of the chain. */
function fitCircle(points: number[][], closed: boolean): { center: number[]; axis: number[]; radius: number; span: number } | null {
  let nx = 0, ny = 0, nz = 0
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index]
    const b = points[(index + 1) % points.length]
    nx += (a[1] - b[1]) * (a[2] + b[2])
    ny += (a[2] - b[2]) * (a[0] + b[0])
    nz += (a[0] - b[0]) * (a[1] + b[1])
  }
  const normalLength = Math.hypot(nx, ny, nz)
  if (normalLength < 1e-9) return null
  const axis = [nx / normalLength, ny / normalLength, nz / normalLength]
  const origin = points[0]
  const seed = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const along = seed[0] * axis[0] + seed[1] * axis[1] + seed[2] * axis[2]
  const raw = [seed[0] - axis[0] * along, seed[1] - axis[1] * along, seed[2] - axis[2] * along]
  const rawLength = Math.hypot(raw[0], raw[1], raw[2]) || 1
  const e1 = [raw[0] / rawLength, raw[1] / rawLength, raw[2] / rawLength]
  const e2 = crossProduct(axis, e1)
  let su = 0, sv = 0, suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, suuv = 0, sum2 = 0
  let maxPlane = 0
  const coords: Array<[number, number]> = []
  for (const point of points) {
    const d = subtract(point, origin)
    maxPlane = Math.max(maxPlane, Math.abs(d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]))
    const u = d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2]
    const v = d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2]
    coords.push([u, v])
    su += u; sv += v; suu += u * u; svv += v * v; suv += u * v
    suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; suuv += u * u * v
    sum2 += u * u + v * v
  }
  const count = points.length
  const determinant = (m: number[][]) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
    - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
    + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  // Algebraic fit: u² + v² + A·u + B·v + C = 0.
  const rows = [[suu, suv, su], [suv, svv, sv], [su, sv, count]]
  const right = [-suuu - suvv, -suuv - svvv, -sum2]
  const d0 = determinant(rows)
  if (Math.abs(d0) < 1e-12) return null
  const A = determinant([[right[0], rows[0][1], rows[0][2]], [right[1], rows[1][1], rows[1][2]], [right[2], rows[2][1], rows[2][2]]]) / d0
  const B = determinant([[rows[0][0], right[0], rows[0][2]], [rows[1][0], right[1], rows[1][2]], [rows[2][0], right[2], rows[2][2]]]) / d0
  const C = determinant([[rows[0][0], rows[0][1], right[0]], [rows[1][0], rows[1][1], right[1]], [rows[2][0], rows[2][1], right[2]]]) / d0
  const cu = -A / 2
  const cv = -B / 2
  const squared = cu * cu + cv * cv - C
  if (!(squared > 1e-8)) return null
  const radius = Math.sqrt(squared)
  // Cap the tolerance so a nearly straight chain cannot pass as a huge-radius arc.
  const tolerance = Math.min(Math.max(radius * 0.02, 0.05), 0.2)
  if (maxPlane > tolerance) return null
  let span = 0
  const angles: number[] = []
  for (const [u, v] of coords) {
    if (Math.abs(Math.hypot(u - cu, v - cv) - radius) > tolerance) return null
    angles.push(Math.atan2(v - cv, u - cu))
  }
  const steps = closed ? angles.length : angles.length - 1
  for (let index = 0; index < steps; index += 1) {
    let delta = angles[(index + 1) % angles.length] - angles[index]
    while (delta > Math.PI) delta -= 2 * Math.PI
    while (delta < -Math.PI) delta += 2 * Math.PI
    span += Math.abs(delta)
  }
  const center = [
    origin[0] + e1[0] * cu + e2[0] * cv,
    origin[1] + e1[1] * cu + e2[1] * cv,
    origin[2] + e1[2] * cu + e2[2] * cv,
  ]
  return { center, axis, radius, span }
}

/** Round rims (diameter) and round arcs (radius) found in the crease edges. */
function featureCircles(edges: FeatureEdge[]): CircleFeature[] {
  const usable = edges.filter((edge) => keyOf(edge.a) !== keyOf(edge.b))
  const adjacency = new Map<string, { edges: number[] }>()
  const link = (point: number[], index: number) => {
    const key = keyOf(point)
    const entry = adjacency.get(key)
    if (entry) entry.edges.push(index)
    else adjacency.set(key, { edges: [index] })
  }
  usable.forEach((edge, index) => { link(edge.a, index); link(edge.b, index) })
  const used = usable.map(() => false)
  const trace = (startEdge: number, startKey: string) => {
    const first = usable[startEdge]
    const points: number[][] = [keyOf(first.a) === startKey ? first.a : first.b]
    const usedEdges: number[] = []
    let current = points[0]
    let index: number | undefined = startEdge
    while (index !== undefined && !used[index]) {
      used[index] = true
      usedEdges.push(index)
      const edge: FeatureEdge = usable[index]
      const from: string = keyOf(current)
      const next: number[] = keyOf(edge.a) === from ? edge.b : edge.a
      points.push(next)
      const entry: { edges: number[] } = adjacency.get(keyOf(next))!
      if (entry.edges.length !== 2) break
      current = next
      index = entry.edges.find((candidate: number) => !used[candidate])
    }
    const closed = points.length > 2 && keyOf(points[0]) === keyOf(points[points.length - 1])
    if (closed) points.pop()
    return { points, usedEdges, closed }
  }
  const result: CircleFeature[] = []
  const check = (chain: { points: number[][]; usedEdges: number[]; closed: boolean }) => {
    if (chain.points.length < 4) return
    const circle = fitCircle(chain.points, chain.closed)
    if (!circle || circle.radius < 0.25) return
    if (chain.closed) {
      if (Math.abs(circle.span - 2 * Math.PI) > 0.2) return
    } else if (circle.span < 0.2 || circle.span > 2 * Math.PI - 0.1) return
    for (const index of chain.usedEdges) usable[index].curved = true
    // Open arcs keep a few points on the chain so the radius leader lands on the arc itself.
    const count = chain.points.length
    const anchors = chain.closed
      ? undefined
      : [...new Set([Math.floor(count / 2), Math.floor(count / 4), Math.floor((count * 3) / 4)])].map((index) => chain.points[index])
    result.push({ center: circle.center, axis: circle.axis, radius: circle.radius, span: circle.span, closed: chain.closed, anchors })
  }
  // Open chains start where the edge graph branches or ends; the rest are loops.
  for (const [key, entry] of adjacency) {
    if (entry.edges.length === 2) continue
    for (const edgeIndex of entry.edges) {
      if (used[edgeIndex]) continue
      check(trace(edgeIndex, key))
    }
  }
  for (let index = 0; index < usable.length; index += 1) {
    if (used[index]) continue
    check(trace(index, keyOf(usable[index].a)))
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

interface Rect {
  x1: number
  y1: number
  x2: number
  y2: number
}

const rectsOverlap = (a: Rect, b: Rect, pad = 1.5) =>
  a.x1 < b.x2 + pad && a.x2 > b.x1 - pad && a.y1 < b.y2 + pad && a.y2 > b.y1 - pad

/** Bounding box of a placed sheet text, including its alignment and rotation. */
function sheetTextRect(text: SheetText): Rect {
  const width = estimateTextWidth(text.text, text.size)
  const anchor = text.align === 'center' ? 0.5 : text.align === 'right' ? 1 : 0
  const left = -width * anchor
  const right = left + width
  const bottom = -text.size * 0.25
  const top = text.size
  if (!text.rotate) {
    return { x1: text.x + left, y1: text.y + bottom, x2: text.x + right, y2: text.y + top }
  }
  const angle = (text.rotate * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const corners = [[left, bottom], [right, bottom], [left, top], [right, top]]
    .map(([x, y]) => [text.x + x * cos - y * sin, text.y + x * sin + y * cos])
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) }
}

/** Bounding boxes of existing sheet content, used as automatic obstacles for new dimensions. */
function sheetContentRects(lines: SheetLine[], texts: SheetText[]): Rect[] {
  const rects: Rect[] = []
  for (const line of lines) {
    rects.push({
      x1: Math.min(line.x1, line.x2), y1: Math.min(line.y1, line.y2),
      x2: Math.max(line.x1, line.x2), y2: Math.max(line.y1, line.y2),
    })
  }
  for (const text of texts) rects.push(sheetTextRect(text))
  return rects
}

const rectInside = (inner: Rect, outer: Rect) =>
  inner.x1 >= outer.x1 && inner.y1 >= outer.y1 && inner.x2 <= outer.x2 && inner.y2 <= outer.y2

type DimensionShape = { lines: SheetLine[]; texts: SheetText[]; polygons: SheetPolygon[] }

/** True when every line and text of a candidate stays inside the frame. */
const fitsLimit = (shape: DimensionShape, limit: Rect) =>
  sheetContentRects(shape.lines, shape.texts).every((rect) => rectInside(rect, limit))

/** True when a candidate neither overlaps itself nor an occupied zone. */
const isClear = (shape: DimensionShape, occupied: Rect[]) => {
  const lineRects = sheetContentRects(shape.lines, [])
  const rects = sheetContentRects(shape.lines, shape.texts)
  if (!shape.texts.map(sheetTextRect).every((text) => lineRects.every((line) => !rectsOverlap(text, line, 0)))) return false
  return rects.every((rect) => !occupied.some((other) => rectsOverlap(rect, other, 0)))
}

/** Number of label boxes that would cover another text. */
const textOverlapCount = (shape: DimensionShape, textObstacles: Rect[]) => {
  let hits = 0
  for (const rect of shape.texts.map(sheetTextRect)) {
    if (textObstacles.some((other) => rectsOverlap(rect, other, 0))) hits += 1
  }
  return hits
}

/** Number of candidate lines that would cross another text. */
const lineTextOverlapCount = (shape: DimensionShape, textObstacles: Rect[]) => {
  let hits = 0
  for (const rect of sheetContentRects(shape.lines, [])) {
    if (textObstacles.some((other) => rectsOverlap(rect, other, 0))) hits += 1
  }
  return hits
}

/** Overlap penalty for a crowded fallback lane: label collisions weigh most. */
const overlapCost = (shape: DimensionShape, occupied: Rect[], textObstacles: Rect[]) => {
  let cost = 0
  for (const rect of shape.texts.map(sheetTextRect)) {
    for (const other of occupied) if (rectsOverlap(rect, other, 0)) cost += 10
  }
  for (const rect of sheetContentRects(shape.lines, [])) {
    for (const other of occupied) if (rectsOverlap(rect, other, 0)) cost += 1
    for (const other of textObstacles) if (rectsOverlap(rect, other, 0)) cost += 100
  }
  return cost
}

const estimateTextWidth = (text: string, size: number) => text.length * size * 0.56

/** Text lines for a dimension value: symmetric ±, stacked limits or basic. */
function decimalsOf(value: number): number {
  return (String(value).split('.')[1] ?? '').length
}

function dimensionTextLines(value: number, tolerance: number, style: DimensionTolerance, unit: string, symbol = ''): string[] {
  const rounded = Math.round(value * 10) / 10
  const suffix = unit ? ` ${unit}` : ''
  if (style === 'basic') return [`${symbol}${rounded}${suffix}`]
  if (style === 'limits') {
    // Both limits must use the same precision as the shown nominal value.
    const decimals = Math.max(decimalsOf(tolerance), decimalsOf(rounded))
    const upper = (rounded + tolerance).toFixed(decimals)
    const lower = (rounded - tolerance).toFixed(decimals)
    return [`${symbol}${upper}`, `${symbol}${lower}${suffix}`]
  }
  return [`${symbol}${rounded} ±${tolerance}${suffix}`]
}

type DimensionOrientation = 'horizontal' | 'vertical'
type DimensionSide = 'below' | 'above' | 'left' | 'right'

const ARROW_HALF = 0.85

/** One arrowhead on the dimension layer, in the requested style. */
function addDimensionArrow(style: DimensionStyle, lines: SheetLine[], polygons: SheetPolygon[], tipX: number, tipY: number, dx: number, dy: number, length: number): void {
  if (style.arrow === 'arrow') {
    const baseX = tipX + dx * length
    const baseY = tipY + dy * length
    const px = -dy * ARROW_HALF
    const py = dx * ARROW_HALF
    polygons.push({ layer: 'dim', points: [[tipX, tipY], [baseX + px, baseY + py], [baseX - px, baseY - py]] })
  } else if (style.arrow === 'open') {
    const baseX = tipX + dx * length
    const baseY = tipY + dy * length
    const px = -dy * ARROW_HALF
    const py = dx * ARROW_HALF
    lines.push({ x1: tipX, y1: tipY, x2: baseX + px, y2: baseY + py, layer: 'dim' })
    lines.push({ x1: tipX, y1: tipY, x2: baseX - px, y2: baseY - py, layer: 'dim' })
  } else {
    lines.push({ x1: tipX - 1.2, y1: tipY - 1.2, x2: tipX + 1.2, y2: tipY + 1.2, layer: 'dim' })
  }
}

function dimensionGeometry(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  offsetX: number,
  offsetY: number,
  tolerance: number,
  unit: string,
  style: DimensionStyle,
  orientation: DimensionOrientation,
  side: DimensionSide,
  offset: number,
  shift = 0,
): DimensionShape {
  const lines: SheetLine[] = []
  const texts: SheetText[] = []
  const polygons: SheetPolygon[] = []
  const minX = bounds.minX + offsetX
  const maxX = bounds.maxX + offsetX
  const minY = bounds.minY + offsetY
  const maxY = bounds.maxY + offsetY
  const size = 3
  const lineGap = size * 1.15

  if (orientation === 'horizontal') {
    const span = maxX - minX
    const length = Math.min(2.4, Math.max(0.8, span / 3))
    const dimY = side === 'below' ? minY - offset : maxY + offset
    const edgeY = side === 'below' ? minY : maxY
    const overshoot = side === 'below' ? -2 : 2
    const belowGap = 1.8
    lines.push({ x1: minX, y1: dimY, x2: maxX, y2: dimY, layer: 'dim' })
    lines.push({ x1: minX, y1: edgeY, x2: minX, y2: dimY + overshoot, layer: 'dim' })
    lines.push({ x1: maxX, y1: edgeY, x2: maxX, y2: dimY + overshoot, layer: 'dim' })
    addDimensionArrow(style, lines, polygons, minX, dimY, 1, 0, length)
    addDimensionArrow(style, lines, polygons, maxX, dimY, -1, 0, length)
    const labelLines = dimensionTextLines(span, tolerance, style.tolerance, unit)
    const centerX = (minX + maxX) / 2 + shift
    if (side === 'below') {
      labelLines.forEach((text, index) => {
        const baseline = dimY + belowGap + (labelLines.length - 1 - index) * lineGap
        texts.push({ x: centerX, y: baseline, text, size, layer: 'dim', align: 'center' })
      })
    } else {
      labelLines.forEach((text, index) => {
        const baseline = dimY - 1.2 - size - index * lineGap
        texts.push({ x: centerX, y: baseline, text, size, layer: 'dim', align: 'center' })
      })
    }
    return { lines, texts, polygons }
  }

  const span = maxY - minY
  const length = Math.min(2.4, Math.max(0.8, span / 3))
  const dimX = side === 'left' ? minX - offset : maxX + offset
  const edgeX = side === 'left' ? minX : maxX
  const overshoot = side === 'left' ? -2 : 2
  lines.push({ x1: dimX, y1: minY, x2: dimX, y2: maxY, layer: 'dim' })
  lines.push({ x1: edgeX, y1: minY, x2: dimX + overshoot, y2: minY, layer: 'dim' })
  lines.push({ x1: edgeX, y1: maxY, x2: dimX + overshoot, y2: maxY, layer: 'dim' })
  addDimensionArrow(style, lines, polygons, dimX, minY, 0, 1, length)
  addDimensionArrow(style, lines, polygons, dimX, maxY, 0, -1, length)
  const labelLines = dimensionTextLines(span, tolerance, style.tolerance, unit)
  const midY = (minY + maxY) / 2 + shift
  const align = side === 'left' ? 'right' : 'left'
  const textX = side === 'left' ? dimX - 1.5 : dimX + 1.5
  labelLines.forEach((text, index) => {
    const baseline = midY + size * 0.35 + ((labelLines.length - 1) / 2 - index) * lineGap
    texts.push({ x: textX, y: baseline, text, size, layer: 'dim', align })
  })
  return { lines, texts, polygons }
}

/** Find the nearest free lane outside a view for one dimension. */
function placeDimension(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  offsetX: number,
  offsetY: number,
  tolerance: number,
  unit: string,
  style: DimensionStyle,
  orientation: DimensionOrientation,
  occupied: Rect[],
  limit: Rect,
  textObstacles: Rect[] = [],
): DimensionShape {
  const horizontal = orientation === 'horizontal'
  const sides: DimensionSide[] = horizontal ? ['below', 'above'] : ['left', 'right']
  const firstOffset = horizontal ? 15 : 10
  const step = 8
  const maxOffset = horizontal ? limit.y2 - limit.y1 : limit.x2 - limit.x1
  const span = horizontal ? bounds.maxX - bounds.minX : bounds.maxY - bounds.minY
  const labelLines = dimensionTextLines(span, tolerance, style.tolerance, unit)
  const blockExtent = horizontal
    ? Math.max(...labelLines.map((text) => estimateTextWidth(text, 3)))
    : 3 + (labelLines.length - 1) * 3 * 1.15
  // A label can slide along its dimension line to dodge a nearby view or note.
  // Short dimensions may push the label past an extension line so it stays readable.
  const maxShift = Math.max(0, (span + blockExtent) / 2 + 1)
  const shifts = [...new Set([0, maxShift, -maxShift, maxShift / 2, -maxShift / 2])]
  let fallback: ReturnType<typeof dimensionGeometry> | null = null
  let fallbackScore = Infinity
  // Try both sides at the same distance first, so a free lane above a view wins
  // over a far lane below another view.
  for (let offset = firstOffset; offset <= maxOffset; offset += step) {
    for (const side of sides) {
      for (const shift of shifts) {
        const geometry = dimensionGeometry(bounds, offsetX, offsetY, tolerance, unit, style, orientation, side, offset, shift)
        if (!fitsLimit(geometry, limit)) continue
        if (isClear(geometry, occupied)) return geometry
        const score = textOverlapCount(geometry, textObstacles) * 10000 + overlapCost(geometry, occupied, textObstacles)
        if (score < fallbackScore) { fallback = geometry; fallbackScore = score }
      }
    }
  }
  // A very crowded sheet still gets the lane with the least content on top.
  return fallback ?? dimensionGeometry(bounds, offsetX, offsetY, tolerance, unit, style, orientation, sides[0], firstOffset)
}

/** Aligned dimension for an inclined edge: parallel line, extension lines and text outside. */
function alignedDimensionGeometry(
  a: Vector2,
  b: Vector2,
  normal: Vector2,
  tolerance: number,
  unit: string,
  style: DimensionStyle,
  offset: number,
  shift = 0,
): DimensionShape {
  const lines: SheetLine[] = []
  const texts: SheetText[] = []
  const polygons: SheetPolygon[] = []
  const dx = b.x - a.x
  const dy = b.y - a.y
  const span = Math.hypot(dx, dy)
  const ux = dx / span
  const uy = dy / span
  const size = 3
  const lineGap = size * 1.15
  const length = Math.min(2.4, Math.max(0.8, span / 3))
  const a2 = new Vector2(a.x + normal.x * offset, a.y + normal.y * offset)
  const b2 = new Vector2(b.x + normal.x * offset, b.y + normal.y * offset)
  const overshoot = 2
  lines.push({ x1: a2.x, y1: a2.y, x2: b2.x, y2: b2.y, layer: 'dim' })
  lines.push({ x1: a.x, y1: a.y, x2: a2.x + normal.x * overshoot, y2: a2.y + normal.y * overshoot, layer: 'dim' })
  lines.push({ x1: b.x, y1: b.y, x2: b2.x + normal.x * overshoot, y2: b2.y + normal.y * overshoot, layer: 'dim' })
  addDimensionArrow(style, lines, polygons, a2.x, a2.y, ux, uy, length)
  addDimensionArrow(style, lines, polygons, b2.x, b2.y, -ux, -uy, length)
  const labelLines = dimensionTextLines(span, tolerance, style.tolerance, unit)
  const blockHeight = size + (labelLines.length - 1) * lineGap
  const gap = 2
  const midX = (a2.x + b2.x) / 2
  const midY = (a2.y + b2.y) / 2
  // Text runs along the dimension line, kept upright (never upside down).
  let angle = Math.atan2(uy, ux)
  if (angle > Math.PI / 2) angle -= Math.PI
  if (angle <= -Math.PI / 2) angle += Math.PI
  const alongX = Math.cos(angle)
  const alongY = Math.sin(angle)
  const upX = -alongY
  const upY = alongX
  const centerX = midX + alongX * shift + normal.x * (gap + blockHeight / 2)
  const centerY = midY + alongY * shift + normal.y * (gap + blockHeight / 2)
  const flip = upX * normal.x + upY * normal.y < 0
  const rotate = (angle * 180) / Math.PI
  labelLines.forEach((text, index) => {
    const row = flip ? labelLines.length - 1 - index : index
    const offset = blockHeight / 2 - size - row * lineGap
    texts.push({
      x: centerX + upX * offset, y: centerY + upY * offset, text, size, layer: 'dim', align: 'center',
      ...(Math.abs(rotate) > 1e-6 ? { rotate } : {}),
    })
  })
  return { lines, texts, polygons }
}

/** Place an aligned dimension in the nearest free lane outside the view. */
function placeAlignedDimension(
  a: Vector2,
  b: Vector2,
  viewCenter: Vector2,
  tolerance: number,
  unit: string,
  style: DimensionStyle,
  occupied: Rect[],
  limit: Rect,
  textObstacles: Rect[] = [],
): DimensionShape | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const span = Math.hypot(dx, dy) || 1
  let nx = -dy / span
  let ny = dx / span
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  const outward = nx * (midX - viewCenter.x) + ny * (midY - viewCenter.y)
  if (outward < -1e-6 || (Math.abs(outward) <= 1e-6 && ny < 0)) { nx = -nx; ny = -ny }
  const normal = new Vector2(nx, ny)
  const maxOffset = limit.x2 - limit.x1 + limit.y2 - limit.y1
  const labelLines = dimensionTextLines(span, tolerance, style.tolerance, unit)
  const blockExtent = Math.max(...labelLines.map((text) => estimateTextWidth(text, 3)))
  const maxShift = Math.max(0, (span + blockExtent) / 2 + 1)
  const shifts = [...new Set([0, maxShift, -maxShift, maxShift / 2, -maxShift / 2])]
  let fallback: DimensionShape | null = null
  let fallbackScore = Infinity
  let fallbackClean = false
  for (let offset = 10; offset <= maxOffset; offset += 8) {
    for (const shift of shifts) {
      const geometry = alignedDimensionGeometry(a, b, normal, tolerance, unit, style, offset, shift)
      if (!fitsLimit(geometry, limit)) continue
      if (isClear(geometry, occupied)) return geometry
      const textHits = textOverlapCount(geometry, textObstacles) + lineTextOverlapCount(geometry, textObstacles) + textOverlapCount(geometry, occupied)
      const score = textHits * 10000 + overlapCost(geometry, occupied, textObstacles)
      if (score < fallbackScore) { fallback = geometry; fallbackScore = score; fallbackClean = textHits === 0 }
    }
  }
  // Drop an extra aligned dimension when its lines or label would cover other text.
  return fallback && fallbackClean ? fallback : null
}

type CircleDimensionKind = 'diameter' | 'radius'

interface CircleCallout {
  center: Vector2
  radius: number
  kind: CircleDimensionKind
  nominal: number
  angles: number[]
}

/** Preferred leader directions: vertical and horizontal first, diagonals as fallbacks. */
const CIRCLE_LEADER_ANGLES = [90, 270, 0, 180, 45, 135, 315, 225, 67.5, 112.5, 247.5, 292.5, 22.5, 157.5, 202.5, 337.5]
  .map((degrees) => (degrees * Math.PI) / 180)

/** Diameter or radius dimension for a round feature seen face-on, with a leader. */
function circularDimensionGeometry(
  center: Vector2,
  radius: number,
  kind: CircleDimensionKind,
  angle: number,
  tolerance: number,
  unit: string,
  style: DimensionStyle,
  extra = 0,
): DimensionShape {
  const lines: SheetLine[] = []
  const texts: SheetText[] = []
  const polygons: SheetPolygon[] = []
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const size = 3
  const lineGap = size * 1.15
  const arrowLength = Math.min(2.4, Math.max(0.8, radius / 3))
  const edgeX = center.x + ux * radius
  const edgeY = center.y + uy * radius
  // A diameter line crosses the circle; a radius gets a short leader from the arc only,
  // so large radii do not draw long lines across the sheet.
  const leader = Math.max(4, arrowLength + 2) + extra
  const endX = edgeX + ux * leader
  const endY = edgeY + uy * leader
  if (kind === 'diameter') {
    const startX = center.x - ux * radius
    const startY = center.y - uy * radius
    lines.push({ x1: startX, y1: startY, x2: endX, y2: endY, layer: 'dim' })
    addDimensionArrow(style, lines, polygons, startX, startY, ux, uy, arrowLength)
    addDimensionArrow(style, lines, polygons, edgeX, edgeY, -ux, -uy, arrowLength)
  } else {
    lines.push({ x1: edgeX, y1: edgeY, x2: endX, y2: endY, layer: 'dim' })
    addDimensionArrow(style, lines, polygons, edgeX, edgeY, ux, uy, arrowLength)
  }
  const value = kind === 'diameter' ? radius * 2 : radius
  const labelLines = dimensionTextLines(value, tolerance, style.tolerance, unit, kind === 'diameter' ? 'Ø' : 'R')
  const textWidth = Math.max(...labelLines.map((text) => estimateTextWidth(text, size)))
  const blockHeight = size + (labelLines.length - 1) * lineGap
  const gap = 2
  // Horizontal text stays readable in SVG, PDF and DXF alike. Keep it clear of the
  // leader end by the text box extent along the leader direction.
  const reach = gap + Math.abs(ux) * textWidth / 2 + Math.abs(uy) * blockHeight / 2
  const centerX = endX + ux * reach
  const centerY = endY + uy * reach
  labelLines.forEach((text, index) => {
    const baseline = centerY + blockHeight / 2 - size - index * lineGap
    texts.push({ x: centerX, y: baseline, text, size, layer: 'dim', align: 'center' })
  })
  return { lines, texts, polygons }
}

/** A circular callout may cross its own view with the leader, but its label stays outside every view. */
function isCircularClear(shape: DimensionShape, occupied: Rect[], viewBoxes: Rect[], textObstacles: Rect[]): boolean {
  const lineRects = sheetContentRects(shape.lines, [])
  const textRects = shape.texts.map(sheetTextRect)
  if (!textRects.every((text) => lineRects.every((line) => !rectsOverlap(text, line, 0)))) return false
  if (textRects.some((text) => occupied.some((other) => rectsOverlap(text, other, 0)))) return false
  if (textRects.some((text) => viewBoxes.some((view) => rectsOverlap(text, view, 0)))) return false
  // A leader may cross drawing lines, but never run through another label.
  if (lineRects.some((line) => textObstacles.some((other) => rectsOverlap(line, other, 0)))) return false
  return true
}

/** Pick a free leader direction around the circle, then keep the label inside the frame. */
function placeCircularDimension(
  center: Vector2,
  radius: number,
  kind: CircleDimensionKind,
  tolerance: number,
  unit: string,
  style: DimensionStyle,
  occupied: Rect[],
  limit: Rect,
  angles: number[],
  viewBoxes: Rect[],
  textObstacles: Rect[],
): DimensionShape | null {
  const extras = [0, 4, 8, 12, 16, 24, 32, 40, 48, 56, 64]
  for (const extra of extras) {
    for (const angle of angles) {
      const geometry = circularDimensionGeometry(center, radius, kind, angle, tolerance, unit, style, extra)
      if (!fitsLimit(geometry, limit)) continue
      if (isCircularClear(geometry, occupied, viewBoxes, textObstacles)) return geometry
    }
  }
  return null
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
  const polygons: SheetPolygon[] = []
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
  }
  const symbol = roughnessSymbol(originX + frontWidth + 6, originY + frontHeight + 12, options.roughness)
  lines.push(...symbol.lines)
  texts.push(...symbol.texts)

  if (options.sections) {
    const cutX = originX + (front.bounds.minX + front.bounds.maxX) / 2
    const cutY = originY + front.bounds.maxY + 3
    lines.push({ x1: cutX - 12, y1: cutY, x2: cutX + 12, y2: cutY, layer: 'dim' })
    texts.push({ x: cutX + 14, y: cutY - 1, text: 'A', size: 3.2, layer: 'note' })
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
  let sheetLogo: SheetLogo | undefined
  if (options.logo) {
    const boxX = titleX + 140
    const boxY = titleY + 24
    const boxW = 36
    const boxH = 16
    const ratio = options.logo.pixelWidth / Math.max(1, options.logo.pixelHeight)
    let logoWidth = boxW
    let logoHeight = logoWidth / ratio
    if (logoHeight > boxH) { logoHeight = boxH; logoWidth = logoHeight * ratio }
    sheetLogo = {
      dataUrl: options.logo.dataUrl, pixelWidth: options.logo.pixelWidth, pixelHeight: options.logo.pixelHeight,
      x: boxX + (boxW - logoWidth) / 2, y: boxY + (boxH - logoHeight) / 2, width: logoWidth, height: logoHeight,
    }
  }
  const titleText = options.title || 'SymCad'
  const titleAvailable = sheetLogo ? 132 : 170
  const titleSize = Math.max(3.2, Math.min(6, (6 * titleAvailable) / Math.max(1, estimateTextWidth(titleText, 6))))
  const company = (options.company ?? '').trim()
  texts.push(
    { x: titleX + 4, y: titleY + 31, text: titleText, size: titleSize, layer: 'table', bold: true },
    { x: titleX + 4, y: titleY + 23, text: `${labels.number} ${options.drawingNumber || '—'}`, size: 3.4, layer: 'table' },
    { x: titleX + 4, y: titleY + 15, text: `${labels.scale} 1:${Math.round(scale * 100) / 100}`, size: 3, layer: 'table' },
    { x: titleX + 4, y: titleY + 9, text: `${options.author} · ${date}`, size: 2.8, layer: 'table' },
    ...(company ? [{ x: titleX + 4, y: titleY + 3, text: company, size: 2.6, layer: 'table' as const, bold: true }] : []),
    { x: titleX + 114, y: titleY + 13, text: `ISO 2768-${options.toleranceClass}`, size: 3, layer: 'table' },
    {
      x: titleX + 114, y: titleY + 6,
      text: options.page ? `SymCad ${APP_VERSION} · ${labels.page} ${options.page.index}/${options.page.total}` : `SymCad ${APP_VERSION}`,
      size: 3, layer: 'table',
    },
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

  if (options.sections && allTriangles.length) {
    const centre = (() => {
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
    const rawLines: SheetLine[] = []
    for (const triangles of allTriangles) {
      const section = sectionFor(triangles, SECTION_VIEW, scale, centre)
      rawLines.push(...section.lines)
    }
    if (rawLines.length) {
      const boundsOf = (list: SheetLine[]) => {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
        for (const line of list) {
          minX = Math.min(minX, line.x1, line.x2)
          maxX = Math.max(maxX, line.x1, line.x2)
          minY = Math.min(minY, line.y1, line.y2)
          maxY = Math.max(maxY, line.y1, line.y2)
        }
        return { minX, maxX, minY, maxY }
      }
      let bounds = boundsOf(rawLines)
      const labelSize = 3.2
      const labelGap = 6
      const labelSpace = labelGap + labelSize + 0.8
      const limit: Rect = { x1: frame.left + 4, y1: frame.bottom + 4, x2: frame.right - 4, y2: frame.top - 4 }
      const frameWidth = limit.x2 - limit.x1
      const frameHeight = limit.y2 - limit.y1
      let labelWidth = estimateTextWidth(labels.section, labelSize)
      const viewWidth = bounds.maxX - bounds.minX
      const viewHeight = bounds.maxY - bounds.minY
      const initialWidth = Math.max(viewWidth, labelWidth)
      const initialHeight = viewHeight + labelSpace
      const fitScale = Math.min(1, frameWidth / Math.max(1, initialWidth), frameHeight / Math.max(1, initialHeight))
      if (fitScale < 1) {
        for (const line of rawLines) {
          line.x1 *= fitScale; line.x2 *= fitScale; line.y1 *= fitScale; line.y2 *= fitScale
        }
        bounds = boundsOf(rawLines)
      }
      labelWidth = Math.min(labelWidth, frameWidth)
      const width = bounds.maxX - bounds.minX
      const height = bounds.maxY - bounds.minY
      const boxWidth = Math.max(width, labelWidth)
      const boxHeight = height + labelSpace
      // Existing views, labels, notes and title tables are obstacles; the section
      // must fit inside the frame and stay clear of all of them.
      let tableTop = titleY + titleHeight
      if (options.bom) tableTop = Math.max(tableTop, titleY + titleHeight + 8 + 7 * (bomRows.length + 1))
      if (revisions.length) {
        const bomHeight = options.bom ? (bomRows.length + 1) * 7 + 8 : 0
        tableTop = Math.max(tableTop, titleY + titleHeight + bomHeight + 8 + 6 * (revisions.length + 1))
      }
      const obstacles: Rect[] = [
        { x1: titleX, y1: titleY, x2: frame.right, y2: tableTop },
        ...texts.map(sheetTextRect),
        ...placements.map((placement) => ({
          x1: placement.projection.bounds.minX + placement.offsetX,
          y1: placement.projection.bounds.minY + placement.offsetY - 12,
          x2: placement.projection.bounds.maxX + placement.offsetX,
          y2: placement.projection.bounds.maxY + placement.offsetY,
        })),
      ]
      const rightBox = placements[2]
      const rightBounds = rightBox.projection.bounds
      const rightView = {
        x1: rightBounds.minX + rightBox.offsetX, y1: rightBounds.minY + rightBox.offsetY,
        x2: rightBounds.maxX + rightBox.offsetX, y2: rightBounds.maxY + rightBox.offsetY,
      }
      const frontBox = placements[0]
      const frontBounds = frontBox.projection.bounds
      const frontView = {
        x1: frontBounds.minX + frontBox.offsetX, y1: frontBounds.minY + frontBox.offsetY,
        x2: frontBounds.maxX + frontBox.offsetX, y2: frontBounds.maxY + frontBox.offsetY,
      }
      const overlapArea = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1))
      const anchor = { x: rightView.x2 + 14, y: frontView.y2 }
      let bestFree: { x: number; y: number; score: number } | null = null
      let bestFallback: { x: number; y: number; score: number } | null = null
      const consider = (left: number, top: number) => {
        const rect: Rect = { x1: left, y1: top - boxHeight, x2: left + boxWidth, y2: top }
        if (rect.x1 < limit.x1 - 0.01 || rect.x2 > limit.x2 + 0.01 || rect.y1 < limit.y1 - 0.01 || rect.y2 > limit.y2 + 0.01) return
        let overlap = 0
        for (const obstacle of obstacles) {
          if (rectsOverlap(rect, obstacle, 2)) overlap += overlapArea(rect, obstacle) + 1
        }
        const distance = Math.abs(rect.x1 - anchor.x) + Math.abs(rect.y2 - anchor.y) * 0.4
        if (overlap === 0) {
          if (!bestFree || distance < bestFree.score) bestFree = { x: left, y: top, score: distance }
        } else if (!bestFallback || overlap * 1000 + distance < bestFallback.score) {
          bestFallback = { x: left, y: top, score: overlap * 1000 + distance }
        }
      }
      consider(rightView.x2 + 14, frontView.y2)
      consider(rightView.x2 + 14, (frontView.y1 + frontView.y2 + boxHeight) / 2)
      consider(rightView.x2 + 14, limit.y2)
      consider(limit.x1, frontView.y2)
      if (!bestFree) {
        const step = 3
        for (let left = limit.x1; left <= limit.x2 - boxWidth + 0.001; left += step) {
          for (let top = limit.y1 + boxHeight; top <= limit.y2 + 0.001; top += step) consider(left, top)
        }
      }
      const placed = (bestFree as { x: number; y: number; score: number } | null)
        ?? (bestFallback as { x: number; y: number; score: number } | null)
      if (placed) {
        // Shift so the placed box centre matches the chosen box centre.
        const centerX = placed.x + boxWidth / 2
        const offsetX = centerX - (bounds.minX + bounds.maxX) / 2
        const offsetY = placed.y - bounds.maxY
        for (const line of rawLines) {
          lines.push({ ...line, x1: line.x1 + offsetX, y1: line.y1 + offsetY, x2: line.x2 + offsetX, y2: line.y2 + offsetY })
        }
        texts.push({ x: offsetX + (bounds.minX + bounds.maxX) / 2, y: offsetY + bounds.minY - labelGap, text: labels.section, size: labelSize, layer: 'note', align: 'center' })
      }
    }
  }

  if (options.dimensions) {
    const style = options.dimensionStyle ?? { arrow: 'arrow', tolerance: 'symmetric' }
    // Circular features are only needed for dimensions; this also marks their edges as curved.
    const allCircles = allEdges.map((edges) => featureCircles(edges))
    // Obstacles come from the content already on the sheet: its placed lines and texts.
    // `occupied` adds view outlines so line dimensions stay outside the views.
    // `annotations` keeps texts and note/table/frame lines only: hole callouts sit inside views.
    const annotationLayers = new Set<DrawingLayer>(['note', 'dim', 'table', 'frame'])
    const baseLines = lines.slice()
    const baseTexts = texts.slice()
    const annotations: Rect[] = [
      ...baseTexts.map(sheetTextRect),
      ...sheetContentRects(baseLines.filter((line) => annotationLayers.has(line.layer)), []),
    ]
    // View outlines are added as whole boxes below, so part edge boxes are not needed here.
    const occupied: Rect[] = annotations.slice()
    const reserve = (rect: Rect) => { occupied.push(rect); annotations.push(rect) }
    const textObstacles: Rect[] = baseTexts.map(sheetTextRect)
    // New dimensions join the obstacle lists through their actual lines and texts.
    const reserveContent = (result: DimensionShape) => {
      for (const rect of sheetContentRects(result.lines, result.texts)) reserve(rect)
      for (const text of result.texts) textObstacles.push(sheetTextRect(text))
    }
    for (const placement of placements) {
      const bounds = placement.projection.bounds
      occupied.push({
        x1: bounds.minX + placement.offsetX, y1: bounds.minY + placement.offsetY,
        x2: bounds.maxX + placement.offsetX, y2: bounds.maxY + placement.offsetY,
      })
    }
    const sectionLines = lines.filter((line) => line.layer === 'section' || line.layer === 'hatch')
    if (sectionLines.length) {
      const sx1 = Math.min(...sectionLines.map((line) => Math.min(line.x1, line.x2)))
      const sx2 = Math.max(...sectionLines.map((line) => Math.max(line.x1, line.x2)))
      const sy1 = Math.min(...sectionLines.map((line) => Math.min(line.y1, line.y2)))
      const sy2 = Math.max(...sectionLines.map((line) => Math.max(line.y1, line.y2)))
      reserve({ x1: sx1, y1: sy1, x2: sx2, y2: sy2 })
    }
    let tableTop = titleY + titleHeight
    if (options.bom) tableTop = Math.max(tableTop, titleY + titleHeight + 8 + 7 * (bomRows.length + 1))
    if (revisions.length) {
      const bomHeight = options.bom ? (bomRows.length + 1) * 7 + 8 : 0
      tableTop = Math.max(tableTop, titleY + titleHeight + bomHeight + 8 + 6 * (revisions.length + 1))
    }
    reserve({ x1: titleX, y1: titleY, x2: frame.right, y2: tableTop })
    const limit: Rect = { x1: frame.left + 2, y1: frame.bottom + 2, x2: frame.right - 2, y2: frame.top - 2 }
    const viewBoxes: Rect[] = placements.map((placement) => ({
      x1: placement.projection.bounds.minX + placement.offsetX, y1: placement.projection.bounds.minY + placement.offsetY,
      x2: placement.projection.bounds.maxX + placement.offsetX, y2: placement.projection.bounds.maxY + placement.offsetY,
    }))
    // Keep circular callout labels out of the corner columns where line dimensions run extension lines.
    const far = 1000
    const cornerBands: Rect[] = viewBoxes.flatMap((box) => [
      { x1: box.x2, y1: box.y2, x2: box.x2, y2: box.y2 + far }, { x1: box.x1, y1: box.y2, x2: box.x1, y2: box.y2 + far },
      { x1: box.x2, y1: box.y1 - far, x2: box.x2, y2: box.y1 }, { x1: box.x1, y1: box.y1 - far, x2: box.x1, y2: box.y1 },
      { x1: box.x1 - far, y1: box.y1, x2: box.x1, y2: box.y1 }, { x1: box.x1 - far, y1: box.y2, x2: box.x1, y2: box.y2 },
      { x1: box.x2, y1: box.y1, x2: box.x2 + far, y2: box.y1 }, { x1: box.x2, y1: box.y2, x2: box.x2 + far, y2: box.y2 },
    ])
    const labelZones = [...viewBoxes, ...cornerBands]
    placements.forEach((placement, placementIndex) => {
      const bounds = placement.projection.bounds
      const viewCenter = new Vector2((bounds.minX + bounds.maxX) / 2 + placement.offsetX, (bounds.minY + bounds.maxY) / 2 + placement.offsetY)
      const partProjections = projectedViews[placementIndex].projections
      // Diameter and radius dimensions for round features seen face-on.
      const maxViewSize = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / scale
      const circlesForView: CircleCallout[] = []
      for (const circles of allCircles) {
        for (const circle of circles) {
          // The circle plane must face the view (view direction parallel to its axis).
          if (Math.abs(dot(circle.axis, placement.view.n)) < 0.995) continue
          // A nearly closed chain is a full hole or boss, not a radius arc.
          const full = circle.closed || circle.span >= 5
          // Skip short mesh fragments and arcs larger than the whole view; they only add noise.
          if (!full && (circle.span < 1 || circle.radius < 0.8 || circle.radius > maxViewSize)) continue
          const projected = project(circle.center, placement.view)
          const center = new Vector2(projected.x * scale + placement.offsetX, projected.y * scale + placement.offsetY)
          const radius = circle.radius * scale
          const kind: CircleDimensionKind = full ? 'diameter' : 'radius'
          // One callout per feature: merge duplicate arcs that fit the same round edge.
          const duplicateIndex = circlesForView.findIndex((existing) =>
            Math.hypot(existing.center.x - center.x, existing.center.y - center.y) <= Math.max(0.4, Math.min(existing.radius, radius) * 0.5)
            && Math.abs(existing.radius - radius) <= Math.max(0.15, Math.max(existing.radius, radius) * 0.08))
          if (duplicateIndex >= 0) {
            const duplicate = circlesForView[duplicateIndex]
            if (duplicate.kind === 'diameter' || kind === 'radius') continue
            // A full circle wins over an arc of the same edge.
            circlesForView.splice(duplicateIndex, 1)
          }
          const angles = circle.anchors
            ? circle.anchors.map((point) => {
              const anchor = project(point, placement.view)
              return Math.atan2(anchor.y - projected.y, anchor.x - projected.x)
            })
            : CIRCLE_LEADER_ANGLES
          circlesForView.push({
            center, radius, kind,
            nominal: kind === 'diameter' ? circle.radius * 2 : circle.radius,
            angles,
          })
        }
      }
      // Holes first, then the largest rounds; skip a callout when no free slot is left.
      circlesForView.sort((a, b) => (a.kind === b.kind ? b.radius - a.radius : a.kind === 'diameter' ? -1 : 1))
      const placedRadii: number[] = []
      let placedArcCount = 0
      let placedDiameterCount = 0
      for (const circle of circlesForView) {
        // Repeated fillets of the same size are called out once, and two arcs per view is enough.
        if (circle.kind === 'radius') {
          if (placedArcCount >= 2) continue
          if (placedRadii.some((value) => Math.abs(value - circle.radius) <= 0.35)) continue
        } else if (placedDiameterCount >= 6) continue
        const tolerance = iso2768(circle.nominal, options.toleranceClass)
        const round = placeCircularDimension(circle.center, circle.radius, circle.kind, tolerance, 'mm', style, annotations, limit, circle.angles, labelZones, textObstacles)
        if (!round) continue
        lines.push(...round.lines)
        texts.push(...round.texts)
        polygons.push(...round.polygons)
        reserveContent(round)
        if (circle.kind === 'radius') { placedArcCount += 1; placedRadii.push(circle.radius) }
        else placedDiameterCount += 1
      }
      // Aligned dimensions on the longest inclined visible edges, one per direction and length.
      const slanted: Array<{ a: Vector2; b: Vector2; length: number; shape: string }> = []
      // One dimension per direction (5° buckets) and length, so repeated parts add no duplicates.
      const placedShapes = new Set<string>()
      partProjections.forEach((projection, partIndex) => {
        const sourceEdges = allEdges[partIndex] ?? []
        projection.edges.forEach((line, edgeIndex) => {
          if (line.layer !== 'visible' || sourceEdges[edgeIndex]?.curved) return
          const a = new Vector2(line.x1 + placement.offsetX, line.y1 + placement.offsetY)
          const b = new Vector2(line.x2 + placement.offsetX, line.y2 + placement.offsetY)
          const dx = b.x - a.x
          const dy = b.y - a.y
          const length = Math.hypot(dx, dy)
          // Ignore short edges and edges within 5° of horizontal or vertical.
          if (length < 4) return
          if (Math.abs(dy) < length * 0.087 || Math.abs(dx) < length * 0.087) return
          const direction = Math.round((((Math.atan2(dy, dx) + Math.PI) % Math.PI) * 36) / Math.PI) % 36
          const shape = `${direction}|${Math.round(length * 10)}`
          slanted.push({ a, b, length, shape })
        })
      })
      slanted.sort((first, second) => second.length - first.length)
      let alignedPlaced = 0
      const maxAligned = 2
      for (const edge of slanted.slice(0, 12)) {
        if (alignedPlaced >= maxAligned) break
        if (placedShapes.has(edge.shape)) continue
        const tolerance = iso2768(edge.length / scale, options.toleranceClass)
        const aligned = placeAlignedDimension(edge.a, edge.b, viewCenter, tolerance, 'mm', style, annotations, limit, textObstacles)
        if (!aligned) continue
        lines.push(...aligned.lines)
        texts.push(...aligned.texts)
        polygons.push(...aligned.polygons)
        reserveContent(aligned)
        placedShapes.add(edge.shape)
        alignedPlaced += 1
      }
      // ISO 2768 tolerance follows each nominal size, not the largest view size.
      const toleranceX = iso2768((bounds.maxX - bounds.minX) / scale, options.toleranceClass)
      const toleranceY = iso2768((bounds.maxY - bounds.minY) / scale, options.toleranceClass)
      const horizontal = placeDimension(bounds, placement.offsetX, placement.offsetY, toleranceX, 'mm', style, 'horizontal', occupied, limit, textObstacles)
      lines.push(...horizontal.lines)
      texts.push(...horizontal.texts)
      polygons.push(...horizontal.polygons)
      reserveContent(horizontal)
      const vertical = placeDimension(bounds, placement.offsetX, placement.offsetY, toleranceY, 'mm', style, 'vertical', occupied, limit, textObstacles)
      lines.push(...vertical.lines)
      texts.push(...vertical.texts)
      polygons.push(...vertical.polygons)
      reserveContent(vertical)
    })
  }

  return { width: paper.width, height: paper.height, scale, lines, polygons, texts, logo: sheetLogo, bom: bomRows, revisions, title: options.title }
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
  const polygons = sheet.polygons.map((polygon) => {
    const points = polygon.points.map(([x, y]) => `${x.toFixed(2)},${(sheet.height - y).toFixed(2)}`).join(' ')
    return `<polygon points="${points}" fill="${stroke[polygon.layer]}" stroke="none" />`
  }).join('')
  const texts = sheet.texts.map((text) => {
    const anchor = text.align === 'center' ? 'middle' : text.align === 'right' ? 'end' : 'start'
    const x = text.x.toFixed(2)
    const y = (sheet.height - text.y).toFixed(2)
    const rotate = text.rotate ? ` transform="rotate(${(-text.rotate).toFixed(2)} ${x} ${y})"` : ''
    return `<text x="${x}" y="${y}" font-size="${text.size}" font-family="Arial, Helvetica, sans-serif" fill="${stroke[text.layer]}"${text.bold ? ' font-weight="700"' : ''} text-anchor="${anchor}"${rotate}>${escapeXml(text.text)}</text>`
  }).join('')
  const logo = sheet.logo
    ? `<image x="${sheet.logo.x.toFixed(2)}" y="${(sheet.height - sheet.logo.y - sheet.logo.height).toFixed(2)}" width="${sheet.logo.width.toFixed(2)}" height="${sheet.logo.height.toFixed(2)}" preserveAspectRatio="xMidYMid meet" href="${sheet.logo.dataUrl}" />`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.width} ${sheet.height}" width="${sheet.width}" height="${sheet.height}" style="background:#fff"><rect width="${sheet.width}" height="${sheet.height}" fill="#fff"/>${lines}${polygons}${logo}${texts}</svg>`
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
  for (const polygon of sheet.polygons) {
    if (polygon.points.length < 3) continue
    const [a, b, c] = polygon.points
    push('0', 'SOLID', '8', polygon.layer.toUpperCase(),
      '10', a[0].toFixed(4), '20', a[1].toFixed(4), '30', 0,
      '11', b[0].toFixed(4), '21', b[1].toFixed(4), '31', 0,
      '12', c[0].toFixed(4), '22', c[1].toFixed(4), '32', 0,
      '13', c[0].toFixed(4), '23', c[1].toFixed(4), '33', 0)
  }
  for (const text of sheet.texts) {
    push('0', 'TEXT', '8', text.layer.toUpperCase(), '10', text.x.toFixed(4), '20', text.y.toFixed(4), '30', 0,
      '40', text.size, '1', text.text, '7', 'STANDARD', '72', text.align === 'center' ? 1 : text.align === 'right' ? 2 : 0,
      '11', text.x.toFixed(4), '21', text.y.toFixed(4), '31', 0)
    if (text.rotate) push('50', text.rotate.toFixed(3))
  }
  push('0', 'ENDSEC', '0', 'EOF')
  return `${parts.join('\n')}\n`
}

const mmToPt = 2.834645669

/** CMap so viewers can copy and search the embedded Unicode text. */
function toUnicodeCmap(used: Map<number, number>): string {
  const entries = [...used.entries()].sort((a, b) => a[0] - b[0])
  const lines = [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
  ]
  for (let start = 0; start < entries.length; start += 100) {
    const chunk = entries.slice(start, start + 100)
    lines.push(`${chunk.length} beginbfchar`)
    for (const [glyphId, codePoint] of chunk) {
      lines.push(`<${glyphId.toString(16).padStart(4, '0').toUpperCase()}> <${codePoint.toString(16).padStart(4, '0').toUpperCase()}>`)
    }
    lines.push('endbfchar')
  }
  lines.push('endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end')
  return lines.join('\n')
}

/** Decode a JPEG data URL into raw bytes for a PDF image stream. */
function jpegBytesFromDataUrl(dataUrl: string): Uint8Array | null {
  const match = /^data:image\/jpe?g;base64,(.+)$/i.exec(dataUrl)
  if (!match) return null
  try {
    const binary = atob(match[1])
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
    return bytes
  } catch {
    return null
  }
}

/** Content stream for one sheet; collects the glyphs used by all pages. */
function sheetContent(sheet: DrawingSheet, usedGlyphs: Map<number, number>, drawLogo = false): string {
  const font = pdfFont()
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
  const polygonLayers = new Map<DrawingLayer, SheetPolygon[]>()
  for (const polygon of sheet.polygons) {
    const list = polygonLayers.get(polygon.layer) ?? []
    list.push(polygon)
    polygonLayers.set(polygon.layer, list)
  }
  for (const [layer, list] of polygonLayers) {
    const fill = layer === 'dim' ? '0 0.1 0.7' : '0 0 0'
    const paths = list.map((polygon) => polygon.points
      .map(([x, y], index) => `${(x * mmToPt).toFixed(2)} ${(y * mmToPt).toFixed(2)} ${index === 0 ? 'm' : 'l'}`)
      .join(' ') + ' h').join(' ')
    content.push(`q ${fill} rg ${paths} f Q`)
  }
  if (drawLogo && sheet.logo) {
    const x = (sheet.logo.x * mmToPt).toFixed(2)
    const y = (sheet.logo.y * mmToPt).toFixed(2)
    const width = (sheet.logo.width * mmToPt).toFixed(2)
    const height = (sheet.logo.height * mmToPt).toFixed(2)
    content.push(`q ${width} 0 0 ${height} ${x} ${y} cm /Im1 Do Q`)
  }
  for (const text of sheet.texts) {
    const size = text.size * mmToPt
    const run = encodePdfText(font, text.text)
    for (let index = 0; index < run.glyphs.length; index += 1) {
      if (run.glyphs[index] !== 0 && !usedGlyphs.has(run.glyphs[index])) usedGlyphs.set(run.glyphs[index], run.chars[index])
    }
    const widthPt = (run.width / font.unitsPerEm) * size
    const shift = text.align === 'center' ? widthPt / 2 : text.align === 'right' ? widthPt : 0
    const runText = text.rotate
      ? (() => {
        const angle = (text.rotate * Math.PI) / 180
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        const x = (text.x * mmToPt - cos * shift).toFixed(2)
        const y = (text.y * mmToPt - sin * shift).toFixed(2)
        return `BT /F1 ${size.toFixed(2)} Tf ${cos.toFixed(5)} ${sin.toFixed(5)} ${(-sin).toFixed(5)} ${cos.toFixed(5)} ${x} ${y} Tm <${run.hex}> Tj ET`
      })()
      : (() => {
        const x = (text.x * mmToPt - shift).toFixed(2)
        const y = (text.y * mmToPt).toFixed(2)
        return `BT /F1 ${size.toFixed(2)} Tf ${x} ${y} Td <${run.hex}> Tj ET`
      })()
    // The bundled subset has one weight; bold text is filled and stroked.
    content.push(text.bold ? `q 0 0 0 RG ${(size * 0.03).toFixed(2)} w 2 Tr ${runText} Q` : runText)
  }
  return content.join('\n')
}

/** Vector PDF with an embedded Unicode font and one page per drawing sheet. */
export function drawingToPdfPages(sheets: DrawingSheet[]): Uint8Array {
  if (!sheets.length) throw new Error('A PDF needs at least one drawing sheet')
  const font = pdfFont()
  const encoder = new TextEncoder()
  const usedGlyphs = new Map<number, number>()
  const logoImages = sheets.map((sheet) => (sheet.logo ? jpegBytesFromDataUrl(sheet.logo.dataUrl) : null))
  const streams = sheets.map((sheet, index) => sheetContent(sheet, usedGlyphs, Boolean(logoImages[index])))
  const scale = 1000 / font.unitsPerEm
  const glyphWidths = [...usedGlyphs.keys()].sort((a, b) => a - b)
    .map((glyphId) => `${glyphId} [${Math.round(font.advance(glyphId) * scale)}]`).join(' ')
  const cmap = toUnicodeCmap(usedGlyphs)
  const fontName = 'SYMCAD+DejaVuSans'
  const pageCount = sheets.length
  let nextObject = 3 + pageCount * 2
  const logoObjectIds = sheets.map((sheet, index) => {
    if (!sheet.logo || !logoImages[index]) return null
    const id = nextObject
    nextObject += 1
    return id
  })
  const fontObject = nextObject
  const cidFontObject = fontObject + 1
  const descriptorObject = fontObject + 2
  const fontFileObject = fontObject + 3
  const toUnicodeObject = fontObject + 4
  const objects: string[] = []
  const binaryStreams = new Map<number, { dict: string; bytes: Uint8Array }>()
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${sheets.map((_, index) => `${3 + index * 2} 0 R`).join(' ')}] /Count ${pageCount} >>`
  sheets.forEach((sheet, index) => {
    const pageObject = 3 + index * 2
    const contentObject = pageObject + 1
    const xObject = logoObjectIds[index] !== null ? ` /XObject << /Im1 ${logoObjectIds[index]} 0 R >>` : ''
    objects[pageObject] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(sheet.width * mmToPt).toFixed(2)} ${(sheet.height * mmToPt).toFixed(2)}] /Resources << /Font << /F1 ${fontObject} 0 R >>${xObject} >> /Contents ${contentObject} 0 R >>`
    objects[contentObject] = `<< /Length ${encoder.encode(streams[index]).length} >>\nstream\n${streams[index]}\nendstream`
  })
  sheets.forEach((sheet, index) => {
    const objectId = logoObjectIds[index]
    const bytes = logoImages[index]
    if (objectId === null || !bytes || !sheet.logo) return
    binaryStreams.set(objectId, {
      dict: `<< /Type /XObject /Subtype /Image /Width ${sheet.logo.pixelWidth} /Height ${sheet.logo.pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`,
      bytes,
    })
  })
  objects[fontObject] = `<< /Type /Font /Subtype /Type0 /BaseFont /${fontName} /Encoding /Identity-H /DescendantFonts [${cidFontObject} 0 R] /ToUnicode ${toUnicodeObject} 0 R >>`
  objects[cidFontObject] = `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${fontName} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptorObject} 0 R /CIDToGIDMap /Identity /DW 1000 /W [${glyphWidths}] >>`
  objects[descriptorObject] = `<< /Type /FontDescriptor /FontName /${fontName} /Flags 32 /FontBBox [${font.bbox.map((value) => Math.round(value * scale)).join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(font.ascent * scale)} /Descent ${Math.round(font.descent * scale)} /CapHeight ${Math.round(font.capHeight * scale)} /StemV 80 /FontFile2 ${fontFileObject} 0 R >>`
  binaryStreams.set(fontFileObject, { dict: `<< /Length ${font.data.length} /Length1 ${font.data.length} >>`, bytes: font.data })
  objects[toUnicodeObject] = `<< /Length ${encoder.encode(cmap).length} >>\nstream\n${cmap}\nendstream`

  const chunks: Uint8Array[] = []
  let total = 0
  const pushText = (value: string) => {
    const bytes = encoder.encode(value)
    chunks.push(bytes)
    total += bytes.length
  }
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes)
    total += bytes.length
  }
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))
  const offsets: number[] = []
  for (let index = 1; index <= toUnicodeObject; index += 1) {
    offsets[index] = total
    const binary = binaryStreams.get(index)
    if (binary) {
      pushText(`${index} 0 obj\n${binary.dict}\nstream\n`)
      pushBytes(binary.bytes)
      pushText('\nendstream\nendobj\n')
    } else {
      pushText(`${index} 0 obj\n${objects[index]}\nendobj\n`)
    }
  }
  const xrefStart = total
  let trailer = `xref\n0 ${toUnicodeObject + 1}\n0000000000 65535 f \n`
  for (let index = 1; index <= toUnicodeObject; index += 1) {
    trailer += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`
  }
  trailer += `trailer\n<< /Size ${toUnicodeObject + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  pushText(trailer)
  const output = new Uint8Array(total)
  let cursor = 0
  for (const chunk of chunks) {
    output.set(chunk, cursor)
    cursor += chunk.length
  }
  return output
}

/** Single-page vector PDF; kept for callers that export one sheet. */
export function drawingToPdf(sheet: DrawingSheet): Uint8Array {
  return drawingToPdfPages([sheet])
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
