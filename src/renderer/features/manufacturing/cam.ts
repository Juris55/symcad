import type { BufferGeometry } from 'three'
import { recognizeSurfaces } from './brep'
import { customTools, type ToolSpec } from './toolLibrary'
import { gcodeT } from './gcodeText'

/**
 * 2.5D milling: facing, contour and drilling, with a G-code writer for the
 * common hobby and shop controllers.
 *
 * The toolpaths are derived from the body itself — the silhouette comes from a
 * raster trace of the triangles, the holes from the cylinder recognition in the
 * B-Rep layer — so a part that was modelled parametrically produces a program
 * without a separate CAM model. This is 2.5D (constant Z levels), which covers
 * plates, brackets, flanges and pockets; full 3D surfacing is a later step.
 */
export interface CamTool {
  id: string
  name: string
  diameter: number
  flutes: number
  kind: 'flat' | 'ball' | 'drill'
}

export const CAM_TOOLS: CamTool[] = [
  { id: 'd3', name: 'Ø3 flat', diameter: 3, flutes: 2, kind: 'flat' },
  { id: 'd6', name: 'Ø6 flat', diameter: 6, flutes: 3, kind: 'flat' },
  { id: 'd8', name: 'Ø8 flat', diameter: 8, flutes: 3, kind: 'flat' },
  { id: 'd12', name: 'Ø12 flat', diameter: 12, flutes: 3, kind: 'flat' },
  { id: 'drill5', name: 'Ø5 drill', diameter: 5, flutes: 2, kind: 'drill' },
  { id: 'drill8', name: 'Ø8 drill', diameter: 8, flutes: 2, kind: 'drill' },
]

/** A shop-made furniture cutter, presented as a CAM tool. */
export function camToolFromSpec(spec: ToolSpec): CamTool {
  const drilling = spec.kind === 'drill' || spec.kind === 'hinge' || spec.kind === 'countersink'
  return {
    id: spec.id,
    name: spec.name,
    diameter: Math.max(0.1, spec.diameter),
    flutes: Math.max(1, Math.round(spec.flutes)),
    kind: spec.kind === 'ballnose' ? 'ball' : drilling ? 'drill' : 'flat',
  }
}

/** Built-in CAM tools plus the cutters added in the settings tab. */
export function allCamTools(): CamTool[] {
  return [...CAM_TOOLS, ...customTools().map(camToolFromSpec)]
}

export interface CamMaterial {
  id: string
  labelKey: string
  /** Surface speed, m/min. */
  cuttingSpeed: number
  /** Feed per tooth, mm. */
  chipLoad: number
}

export const CAM_MATERIALS: CamMaterial[] = [
  { id: 'aluminum', labelKey: 'ui.cam_mat_aluminum', cuttingSpeed: 300, chipLoad: 0.05 },
  { id: 'steel', labelKey: 'ui.cam_mat_steel', cuttingSpeed: 90, chipLoad: 0.03 },
  { id: 'stainless', labelKey: 'ui.cam_mat_stainless', cuttingSpeed: 60, chipLoad: 0.02 },
  { id: 'brass', labelKey: 'ui.cam_mat_brass', cuttingSpeed: 200, chipLoad: 0.04 },
  { id: 'plastic', labelKey: 'ui.cam_mat_plastic', cuttingSpeed: 400, chipLoad: 0.08 },
  { id: 'wood', labelKey: 'ui.cam_mat_wood', cuttingSpeed: 500, chipLoad: 0.1 },
]

export type PostKind = 'grbl' | 'linuxcnc' | 'mach3' | 'fanuc'

export const POSTS: Array<{ id: PostKind; labelKey: string }> = [
  { id: 'grbl', labelKey: 'ui.cam_post_grbl' },
  { id: 'linuxcnc', labelKey: 'ui.cam_post_linuxcnc' },
  { id: 'mach3', labelKey: 'ui.cam_post_mach3' },
  { id: 'fanuc', labelKey: 'ui.cam_post_fanuc' },
]

export interface CamStock { width: number; depth: number; top: number; bottom: number }

export interface CamOptions {
  toolId: string
  materialId: string
  post: PostKind
  stock: CamStock
  /** Depth of one Z pass, mm. */
  stepdown: number
  /** Stepover as a fraction of the tool diameter. */
  stepover: number
  clearance?: number
  ops: { face: boolean; contour: boolean; drill: boolean }
}

export interface CamMove { x: number; y: number; z: number; rapid?: boolean }
export interface CamOp { kind: 'face' | 'contour' | 'drill'; label: string; layer: string; moves: CamMove[] }
export interface CamStats { cutLength: number; rapidLength: number; minutes: number; plungeCount: number }
export interface CamJob { ops: CamOp[]; stock: CamStock; tool: CamTool; rpm: number; feed: number; plunge: number; stats: CamStats; holes: number }

export type Point2 = [number, number]

const RAD = Math.PI / 180

/** Silhouette of the triangles, traced on a raster, in millimetres. */
export function silhouette(geometry: BufferGeometry, resolution = 140): Point2[] {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  const triangles: Array<[number, number, number, number, number, number]> = []
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    const ax = attribute.getX(index), ay = attribute.getZ(index)
    const bx = attribute.getX(index + 1), by = attribute.getZ(index + 1)
    const cx = attribute.getX(index + 2), cy = attribute.getZ(index + 2)
    triangles.push([ax, ay, bx, by, cx, cy])
    minX = Math.min(minX, ax, bx, cx); maxX = Math.max(maxX, ax, bx, cx)
    minY = Math.min(minY, ay, by, cy); maxY = Math.max(maxY, ay, by, cy)
  }
  if (source !== geometry) source.dispose()
  if (!triangles.length || !Number.isFinite(minX)) return []
  const size = Math.max(maxX - minX, maxY - minY, 0.001)
  const cell = size / resolution
  const columns = Math.max(2, Math.ceil((maxX - minX) / cell) + 2)
  const rows = Math.max(2, Math.ceil((maxY - minY) / cell) + 2)
  const filled = new Uint8Array(columns * rows)
  const originX = minX - cell
  const originY = minY - cell

  for (const [ax, ay, bx, by, cx, cy] of triangles) {
    const from = Math.max(0, Math.floor((Math.min(ax, bx, cx) - originX) / cell))
    const to = Math.min(columns - 1, Math.ceil((Math.max(ax, bx, cx) - originX) / cell))
    const bottom = Math.max(0, Math.floor((Math.min(ay, by, cy) - originY) / cell))
    const top = Math.min(rows - 1, Math.ceil((Math.max(ay, by, cy) - originY) / cell))
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    for (let column = from; column <= to; column += 1) {
      for (let row = bottom; row <= top; row += 1) {
        const px = originX + (column + 0.5) * cell
        const py = originY + (row + 0.5) * cell
        if (Math.abs(det) > 1e-12) {
          const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / det
          const l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / det
          if (l1 < -1e-9 || l2 < -1e-9 || l1 + l2 > 1 + 1e-9) continue
        }
        filled[row * columns + column] = 1
      }
    }
  }

  const at = (column: number, row: number) =>
    column >= 0 && row >= 0 && column < columns && row < rows ? filled[row * columns + column] === 1 : false
  let start: [number, number] | null = null
  for (let row = 0; row < rows && !start; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (at(column, row)) { start = [column, row]; break }
    }
  }
  if (!start) return []

  // Moore neighbourhood tracing around the filled region.
  const neighbours: Array<[number, number]> = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
  const contour: Point2[] = []
  let current = start
  let backtrack = 0
  const limit = columns * rows * 4
  for (let step = 0; step < limit; step += 1) {
    contour.push([originX + current[0] * cell, originY + current[1] * cell])
    let found: [number, number] | null = null
    for (let offset = 0; offset < 8; offset += 1) {
      const direction = (backtrack + offset) % 8
      const neighbour = neighbours[direction]
      const column = current[0] + neighbour[0]
      const row = current[1] + neighbour[1]
      if (at(column, row)) {
        found = [column, row]
        backtrack = (direction + 5) % 8
        break
      }
    }
    if (!found) break
    if (found[0] === start[0] && found[1] === start[1]) break
    current = found
  }
  // Raster stair-steps are noise on a cut path: drop collinear points.
  const simplified: Point2[] = []
  for (let index = 0; index < contour.length; index += 1) {
    const previous = contour[(index - 1 + contour.length) % contour.length]
    const point = contour[index]
    const next = contour[(index + 1) % contour.length]
    const cross = (point[0] - previous[0]) * (next[1] - point[1]) - (point[1] - previous[1]) * (next[0] - point[0])
    if (Math.abs(cross) > 1e-9) simplified.push(point)
  }
  return simplified.length >= 3 ? simplified : contour
}

/** Offset a closed polygon outwards by `distance` (positive = outside). */
export function offsetPolygon(points: Point2[], distance: number): Point2[] {
  if (points.length < 3 || Math.abs(distance) < 1e-6) return points.map((point) => [...point] as Point2)
  const area = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length]
    return sum + point[0] * next[1] - next[0] * point[1]
  }, 0)
  const orientation = area >= 0 ? 1 : -1
  return points.map((point, index) => {
    const previous = points[(index - 1 + points.length) % points.length]
    const next = points[(index + 1) % points.length]
    const inNormal = normalize([-(point[1] - previous[1]), point[0] - previous[0]])
    const outNormal = normalize([-(next[1] - point[1]), next[0] - point[0]])
    const normal: Point2 = normalize([(inNormal[0] + outNormal[0]) / 2, (inNormal[1] + outNormal[1]) / 2])
    const cosine = Math.max(0.35, normal[0] * inNormal[0] + normal[1] * inNormal[1])
    return [point[0] + normal[0] * distance / cosine * orientation, point[1] + normal[1] * distance / cosine * orientation] as Point2
  })
}

function normalize(vector: number[]): Point2 {
  const magnitude = Math.hypot(vector[0], vector[1]) || 1
  return [vector[0] / magnitude, vector[1] / magnitude]
}

export interface CamHole { x: number; y: number; diameter: number; depth: number }

/** Vertical bores, taken from the analytic faces of the body. */
export function detectHoles(geometry: BufferGeometry, stock: CamStock): CamHole[] {
  const surfaces = recognizeSurfaces(geometry)
  const holes: CamHole[] = []
  const limit = Math.min(stock.width, stock.depth) * 0.45
  for (const face of surfaces.faces) {
    if (face.kind !== 'cylinder' || Math.abs(face.normal[2]) < 0.9) continue
    if (face.radius * 2 > limit) continue
    const loop = face.loop
    if (loop.length < 3) continue
    const x = loop.reduce((sum, point) => sum + point[0], 0) / loop.length
    const y = loop.reduce((sum, point) => sum + point[1], 0) / loop.length
    const depth = Math.max(0.5, stock.top - stock.bottom)
    if (holes.some((hole) => Math.hypot(hole.x - x, hole.y - y) < Math.max(0.5, face.radius))) continue
    holes.push({ x, y, diameter: face.radius * 2, depth })
  }
  return holes
}

const toolById = (id: string) => allCamTools().find((tool) => tool.id === id) ?? CAM_TOOLS[1]
const materialById = (id: string) => CAM_MATERIALS.find((entry) => entry.id === id) ?? CAM_MATERIALS[0]

/** Spindle speed and feed from the material, the tool and the radial depth. */
export function cuttingData(tool: CamTool, material: CamMaterial): { rpm: number; feed: number; plunge: number } {
  const rpm = Math.max(500, Math.min(24000, Math.round((material.cuttingSpeed * 1000) / (Math.PI * Math.max(0.5, tool.diameter)))))
  const feed = Math.max(40, Math.round(rpm * tool.flutes * material.chipLoad))
  return { rpm, feed, plunge: Math.round(feed * 0.35) }
}

/** Build the toolpath for every body in the selection against one stock block. */
export function planCam(meshes: Array<{ name: string; geometry: BufferGeometry }>, options: CamOptions): CamJob {
  const tool = toolById(options.toolId)
  const material = materialById(options.materialId)
  const { rpm, feed, plunge } = cuttingData(tool, material)
  const radius = tool.diameter / 2
  const clearance = Math.max(1, options.clearance ?? 5)
  const safeZ = options.stock.top + clearance
  const stepdown = Math.max(0.2, options.stepdown)
  const ops: CamOp[] = []

  for (const mesh of meshes) {
    const outline = silhouette(mesh.geometry)
    if (outline.length < 3) continue
    const passes = Math.max(1, Math.ceil((options.stock.top - options.stock.bottom) / stepdown))

    if (options.ops.face && tool.kind !== 'drill') {
      const moves: CamMove[] = []
      const path = offsetPolygon(outline, radius * 0.9)
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
      for (const [x, y] of path) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
      const spacing = Math.max(0.4, tool.diameter * options.stepover)
      moves.push({ x: minX, y: minY, z: safeZ, rapid: true })
      let flip = false
      for (let y = minY; y <= maxY + 1e-6; y += spacing) {
        moves.push({ x: flip ? maxX : minX, y, z: options.stock.top + 0.2, rapid: true })
        moves.push({ x: flip ? minX : maxX, y, z: options.stock.top - 0.2 })
        flip = !flip
      }
      moves.push({ x: moves[moves.length - 1].x, y: moves[moves.length - 1].y, z: safeZ, rapid: true })
      ops.push({ kind: 'face', label: `${mesh.name} · ${gcodeT('ui.man_face')}`, layer: 'FACE', moves })
    }

    if (options.ops.contour && tool.kind !== 'drill') {
      const path = offsetPolygon(outline, radius)
      const moves: CamMove[] = []
      for (let pass = 0; pass < passes; pass += 1) {
        const z = Math.max(options.stock.bottom, options.stock.top - stepdown * (pass + 1))
        moves.push({ x: path[0][0], y: path[0][1], z: safeZ, rapid: true })
        moves.push({ x: path[0][0], y: path[0][1], z })
        for (const [x, y] of path.slice(1)) moves.push({ x, y, z })
        moves.push({ x: path[0][0], y: path[0][1], z })
      }
      moves.push({ x: path[0][0], y: path[0][1], z: safeZ, rapid: true })
      ops.push({ kind: 'contour', label: `${mesh.name} · ${gcodeT('ui.man_contour')}`, layer: 'CUT', moves })
    }

    if (options.ops.drill) {
      const holes = detectHoles(mesh.geometry, options.stock)
      const moves: CamMove[] = []
      for (const hole of holes) {
        moves.push({ x: hole.x, y: hole.y, z: safeZ, rapid: true })
        const passes = Math.max(1, Math.ceil(hole.depth / Math.max(0.5, stepdown)))
        for (let pass = 0; pass < passes; pass += 1) {
          const z = Math.max(options.stock.bottom, options.stock.top - (hole.depth * (pass + 1)) / passes)
          moves.push({ x: hole.x, y: hole.y, z: options.stock.top + 1, rapid: true })
          moves.push({ x: hole.x, y: hole.y, z })
          moves.push({ x: hole.x, y: hole.y, z: safeZ, rapid: true })
        }
      }
      if (moves.length) ops.push({ kind: 'drill', label: `${mesh.name} · ${gcodeT('ui.man_drill')}`, layer: 'DRILL', moves })
    }
  }

  const stats = jobStats(ops, feed, plunge)
  const holes = meshes.reduce((sum, mesh) => sum + detectHoles(mesh.geometry, options.stock).length, 0)
  return { ops, stock: options.stock, tool, rpm, feed, plunge, stats, holes }
}

function jobStats(ops: CamOp[], feed: number, plunge: number): CamStats {
  let cutLength = 0
  let rapidLength = 0
  let minutes = 0
  let plungeCount = 0
  for (const op of ops) {
    for (let index = 1; index < op.moves.length; index += 1) {
      const from = op.moves[index - 1]
      const to = op.moves[index]
      const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
      if (to.rapid) { rapidLength += distance; minutes += distance / 6000; continue }
      cutLength += distance
      const vertical = Math.abs(to.z - from.z) > 1e-6 && Math.abs(to.x - from.x) < 1e-6 && Math.abs(to.y - from.y) < 1e-6
      if (vertical) { minutes += (distance / plunge) * 1.0; plungeCount += 1 }
      else minutes += distance / feed
    }
  }
  return { cutLength, rapidLength, minutes: Math.round(minutes * 100) / 100, plungeCount }
}

const POST_HEADERS: Record<PostKind, (name: string, rpm: number) => string[]> = {
  grbl: (name, rpm) => ['G21', 'G90', 'G94', 'G17', `; ${name}`, `M3 S${rpm}`],
  linuxcnc: (name, rpm) => ['G21 G90 G94 G17 G40 G49 G80', `( ${name} )`, 'G54', `S${rpm} M3`],
  mach3: (name, rpm) => ['G21 G90 G94 G17', `( ${name} )`, 'G54', `S${rpm} M3`],
  fanuc: (name, rpm) => ['%', 'O0001', `( ${name} )`, 'G21 G90 G94 G17 G40 G49 G80', 'G54', `S${rpm} M3`],
}

const POST_FOOTERS: Record<PostKind, string[]> = {
  grbl: ['M5', 'M30'],
  linuxcnc: ['M5', 'G0 Z50', 'M30'],
  mach3: ['M5', 'M30'],
  fanuc: ['M5', 'G91 G28 Z0', 'G90', 'M30', '%'],
}

const num = (value: number) => (Math.abs(value) < 1e-9 ? '0' : value.toFixed(3))

/** Write the program for one post-processor. */
export function toGcode(job: CamJob, post: PostKind, name = 'SYMCAD'): { text: string; stats: CamStats } {
  const lines: string[] = POST_HEADERS[post](name, job.rpm)
  const safeZ = Math.max(job.stock.top + 5, ...job.ops.flatMap((op) => op.moves.map((move) => move.z)))
  lines.push(`G0 Z${num(safeZ)}`)
  for (const op of job.ops) {
    const layer = gcodeT(op.kind === 'face' ? 'ui.man_face' : op.kind === 'contour' ? 'ui.man_contour' : 'ui.man_drill')
    lines.push('', `( ${op.label} )`, `; ${gcodeT('ui.gcode_layer')}: ${layer}`)
    for (const move of op.moves) {
      lines.push(`${move.rapid ? 'G0' : 'G1'} X${num(move.x)} Y${num(move.y)} Z${num(move.z)}${move.rapid ? '' : ` F${job.feed}`}`)
    }
  }
  lines.push('', 'G0 Z' + num(safeZ), ...POST_FOOTERS[post])
  return { text: lines.join('\n') + '\n', stats: job.stats }
}

/** Backplot of the toolpath as SVG, with rapids dashed. */
export function toolpathSvg(job: CamJob, light = false): string {
  const points = job.ops.flatMap((op) => op.moves)
  if (!points.length) return ''
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs)
  const minY = Math.min(...ys), maxY = Math.max(...ys)
  const width = Math.max(1, maxX - minX)
  const height = Math.max(1, maxY - minY)
  const paths = job.ops.map((op) => {
    const cut = op.moves.filter((move) => !move.rapid)
    const d = cut.map((move, index) => `${index === 0 ? 'M' : 'L'}${(move.x - minX).toFixed(2)} ${(maxY - move.y).toFixed(2)}`).join(' ')
    const colour = op.kind === 'contour' ? (light ? '#c2410c' : '#f97316') : op.kind === 'drill' ? (light ? '#7e22ce' : '#a855f7') : (light ? '#0e7490' : '#22d3ee')
    return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${Math.max(0.15, width / 500)}"/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" style="background:${light ? '#f8fafc' : '#0b1220'}">${paths}</svg>`
}

export const CAM_RAD = RAD
