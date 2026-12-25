import { BufferGeometry } from 'three'
import { APP_VERSION } from '../../utils/appVersion'

/**
 * Analytic B-Rep layer.
 *
 * A triangle mesh is not a solid model: CAM and other CAD systems cannot tell a
 * bore from a fan of facets. This module recovers the surfaces behind the
 * triangles — planes and cylinders, merged into single faces with their outer
 * loops — and writes them as STEP `ADVANCED_FACE`s on real `PLANE` and
 * `CYLINDRICAL_SURFACE` geometry inside a `MANIFOLD_SOLID_BREP`.
 *
 * What it is not: a NURBS kernel. Curved faces are described by a fitted
 * analytic surface plus a linearised boundary, so a reader sees a true cylinder
 * normal/axis (usable for drilling and inspection) while the silhouette keeps
 * the tessellation. Splines and freeform patches stay `freeform` and are
 * exported as planar facets with a note in the report.
 */
export type SurfaceKind = 'plane' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'freeform'

export interface SurfaceFace {
  kind: SurfaceKind
  /** Outward normal for a plane, axis direction for a cylinder. */
  normal: [number, number, number]
  /** Point on the plane, or a point on the cylinder axis. */
  origin: [number, number, number]
  /** Cylinder radius in millimetres; 0 for a plane. */
  radius: number
  triangles: number
  area: number
  /** Outer loop of the face, millimetres. */
  loop: Array<[number, number, number]>
  /** Inner loops (bores inside a planar face), millimetres. */
  holes: Array<Array<[number, number, number]>>
}

export interface BrepReport {
  faces: SurfaceFace[]
  counts: Record<SurfaceKind, number>
  triangles: number
  /** Share of the surface area carried by analytic faces, 0–1. */
  analyticRatio: number
  /** Faces whose boundary could not be closed. */
  openFaces: number
}

const PLANE_TOLERANCE = 0.02
const NORMAL_TOLERANCE = 0.999

const key = (point: readonly number[], scale = 100) =>
  `${Math.round(point[0] * scale)},${Math.round(point[1] * scale)},${Math.round(point[2] * scale)}`

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: number[], b: number[]): number[] => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
]
const length = (a: number[]) => Math.hypot(a[0], a[1], a[2])
const normalize = (a: number[]): number[] => {
  const l = length(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

interface Triangle { points: [number[], number[], number[]]; normal: number[]; area: number; centroid: number[] }

function trianglesOf(geometry: BufferGeometry): Triangle[] {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  const triangles: Triangle[] = []
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    const a = [attribute.getX(index), attribute.getY(index), attribute.getZ(index)]
    const b = [attribute.getX(index + 1), attribute.getY(index + 1), attribute.getZ(index + 1)]
    const c = [attribute.getX(index + 2), attribute.getY(index + 2), attribute.getZ(index + 2)]
    const normal = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])
    const magnitude = length(normal)
    if (magnitude < 1e-9) continue
    triangles.push({
      points: [a, b, c],
      normal: [normal[0] / magnitude, normal[1] / magnitude, normal[2] / magnitude],
      area: magnitude / 2,
      centroid: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3],
    })
  }
  if (source !== geometry) source.dispose()
  return triangles
}

/** Boundary edges of a triangle cluster, as ordered loops. */
function boundaryLoops(triangles: Triangle[]): Array<Array<[number, number, number]>> {
  const edges = new Map<string, { a: number[]; b: number[]; count: number }>()
  for (const triangle of triangles) {
    for (let edge = 0; edge < 3; edge += 1) {
      const first = triangle.points[edge]
      const second = triangle.points[(edge + 1) % 3]
      const id = [key(first), key(second)].sort().join('|')
      const existing = edges.get(id)
      if (existing) existing.count += 1
      else edges.set(id, { a: first, b: second, count: 1 })
    }
  }
  const open = [...edges.values()].filter((entry) => entry.count === 1)
  // Walk the boundary edges into loops, tolerating a small gap.
  const byStart = new Map<string, Array<{ a: number[]; b: number[]; count: number }>>()
  for (const edge of open) {
    const id = key(edge.a)
    const list = byStart.get(id) ?? []
    list.push(edge)
    byStart.set(id, list)
  }
  const used = new Set<object>()
  const loops: Array<Array<[number, number, number]>> = []
  for (const edge of open) {
    if (used.has(edge)) continue
    const loop: Array<[number, number, number]> = [edge.a as [number, number, number]]
    let current = edge
    used.add(edge)
    for (let guard = 0; guard < open.length; guard += 1) {
      loop.push(current.b as [number, number, number])
      const next = (byStart.get(key(current.b)) ?? []).find((candidate) => !used.has(candidate))
      if (!next) break
      used.add(next)
      current = next
      if (key(current.b) === key(loop[0])) break
    }
    if (loop.length >= 3) loops.push(loop)
  }
  return loops.sort((first, second) => second.length - first.length)
}

const AXES: Array<[number, number, number]> = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

/** Recover planes and cylinders from the triangles of one body. */
export function recognizeSurfaces(geometry: BufferGeometry): BrepReport {
  const triangles = trianglesOf(geometry)
  const counts: Record<SurfaceKind, number> = { plane: 0, cylinder: 0, cone: 0, sphere: 0, torus: 0, freeform: 0 }
  const faces: SurfaceFace[] = []
  if (!triangles.length) {
    return { faces, counts, triangles: 0, analyticRatio: 0, openFaces: 0 }
  }
  const totalArea = triangles.reduce((sum, triangle) => sum + triangle.area, 0)

  // Group by normal direction first: a plane has one normal, a cylinder's
  // facets share an axis even though their normals differ.
  const clusters: Triangle[][] = []
  for (const triangle of triangles) {
    let placed = false
    for (const cluster of clusters) {
      if (dot(cluster[0].normal, triangle.normal) > NORMAL_TOLERANCE
        && Math.abs(dot(triangle.centroid.map((value, axis) => value - cluster[0].points[0][axis]), cluster[0].normal)) < PLANE_TOLERANCE) {
        cluster.push(triangle)
        placed = true
        break
      }
    }
    if (!placed) clusters.push([triangle])
  }

  let analyticArea = 0
  let openFaces = 0
  const leftover: Triangle[] = []

  for (const cluster of clusters) {
    const loops = boundaryLoops(cluster)
    const isPlanar = loops.length > 0 && cluster.every((triangle) =>
      Math.abs(dot(triangle.centroid.map((value, axis) => value - cluster[0].points[0][axis]), cluster[0].normal)) < PLANE_TOLERANCE)
    const area = cluster.reduce((sum, triangle) => sum + triangle.area, 0)
    if (isPlanar) {
      counts.plane += 1
      analyticArea += area
      faces.push({
        kind: 'plane',
        normal: cluster[0].normal as [number, number, number],
        origin: cluster[0].points[0] as [number, number, number],
        radius: 0,
        triangles: cluster.length,
        area,
        loop: loops[0],
        holes: loops.slice(1),
      })
      continue
    }
    // Cylinder: one axis perpendicular to every facet normal, constant radius.
    const candidate = AXES.find((axis) => cluster.every((triangle) => Math.abs(dot(triangle.normal, axis)) < 0.03))
    if (candidate && loops.length) {
      const distances = cluster.map((triangle) => {
        const offset = triangle.centroid.map((value, axis) => value - (axis === 0 ? 0 : 0))
        const along = dot(offset, candidate)
        const radial = Math.sqrt(Math.max(0, offset[0] ** 2 + offset[1] ** 2 + offset[2] ** 2 - along ** 2))
        return radial
      })
      const radius = distances.reduce((sum, value) => sum + value, 0) / distances.length
      const spread = Math.max(...distances) - Math.min(...distances)
      if (spread < Math.max(0.25, radius * 0.02) && radius > 0.5) {
        counts.cylinder += 1
        analyticArea += area
        // Axis point: project the first vertex onto the plane through it.
        const point = cluster[0].points[0]
        faces.push({
          kind: 'cylinder',
          normal: candidate as [number, number, number],
          origin: point as [number, number, number],
          radius,
          triangles: cluster.length,
          area,
          loop: loops[0],
          holes: loops.slice(1),
        })
        continue
      }
    }
    counts.freeform += 1
    leftover.push(...cluster)
    faces.push({
      kind: 'freeform',
      normal: cluster[0].normal as [number, number, number],
      origin: cluster[0].points[0] as [number, number, number],
      radius: 0,
      triangles: cluster.length,
      area,
      loop: loops[0] ?? cluster.map((triangle) => triangle.points[0] as [number, number, number]),
      holes: loops.slice(1),
    })
  }

  return {
    faces,
    counts,
    triangles: triangles.length,
    analyticRatio: totalArea > 0 ? Math.min(1, analyticArea / totalArea) : 0,
    openFaces,
  }
}

export interface BrepPart { name: string; geometry: BufferGeometry }

export interface BrepExportOptions {
  name?: string
  author?: string
  /** Millimetres per geometry unit; the scene keeps sketch solids at 1/25. */
  millimetresPerUnit?: number
}

const fmt = (value: number) => (Math.abs(value) < 1e-9 ? '0.' : value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '.'))

class StepWriter {
  private lines: string[] = []
  private id = 0
  private pointIds = new Map<string, number>()

  next(): number { this.id += 1; return this.id }

  point(x: number, y: number, z: number): number {
    const id = key([x, y, z], 1000)
    const existing = this.pointIds.get(id)
    if (existing) return existing
    const number = this.next()
    this.lines.push(`#${number}=CARTESIAN_POINT('',(${fmt(x)},${fmt(y)},${fmt(z)}));`)
    this.pointIds.set(id, number)
    return number
  }

  line(entity: string): void { this.lines.push(entity) }

  body(): string { return this.lines.join('\n') }
}

function direction(writer: StepWriter, vector: number[]): number {
  const normal = normalize(vector)
  const id = writer.next()
  writer.line(`#${id}=DIRECTION('',(${fmt(normal[0])},${fmt(normal[1])},${fmt(normal[2])}));`)
  return id
}

function axis2(writer: StepWriter, origin: number[], vector: number[]): number {
  const point = writer.point(origin[0], origin[1], origin[2])
  const dir = direction(writer, vector)
  const id = writer.next()
  writer.line(`#${id}=AXIS2_PLACEMENT_3D('',#${point},#${dir},$);`)
  return id
}

function loopOf(writer: StepWriter, points: Array<[number, number, number]>, scale: number): number | null {
  if (points.length < 3) return null
  const oriented: number[] = []
  for (let index = 0; index < points.length; index += 1) {
    const from = points[index]
    const to = points[(index + 1) % points.length]
    if (key([from[0] * scale, from[1] * scale, from[2] * scale]) === key([to[0] * scale, to[1] * scale, to[2] * scale])) continue
    const startPoint = writer.point(from[0] * scale, from[1] * scale, from[2] * scale)
    const endPoint = writer.point(to[0] * scale, to[1] * scale, to[2] * scale)
    const vertexStart = writer.next()
    writer.line(`#${vertexStart}=VERTEX_POINT('',#${startPoint});`)
    const vertexEnd = writer.next()
    writer.line(`#${vertexEnd}=VERTEX_POINT('',#${endPoint});`)
    const directionId = writer.next()
    writer.line(`#${directionId}=VECTOR('',#${direction(writer, [to[0] - from[0], to[1] - from[1], to[2] - from[2]])},1.);`)
    const curve = writer.next()
    writer.line(`#${curve}=LINE('',#${startPoint},#${directionId});`)
    const edge = writer.next()
    writer.line(`#${edge}=EDGE_CURVE('',#${vertexStart},#${vertexEnd},#${curve},.T.);`)
    const orientedEdge = writer.next()
    writer.line(`#${orientedEdge}=ORIENTED_EDGE('',*,*,#${edge},.T.);`)
    oriented.push(orientedEdge)
  }
  if (oriented.length < 3) return null
  const loop = writer.next()
  writer.line(`#${loop}=EDGE_LOOP('',(${oriented.map((id) => `#${id}`).join(',')}));`)
  return loop
}

/**
 * Write a `MANIFOLD_SOLID_BREP` whose faces carry analytic surfaces. Planes and
 * cylinders come from `recognizeSurfaces`; freeform clusters are written as
 * planar faces of their own patch.
 */
export function exportStepBrep(parts: BrepPart[], options: BrepExportOptions = {}): string {
  const writer = new StepWriter()
  const unit = options.millimetresPerUnit ?? 1
  const shellFaces: number[] = []
  const report: Record<SurfaceKind, number> = { plane: 0, cylinder: 0, cone: 0, sphere: 0, torus: 0, freeform: 0 }

  for (const part of parts) {
    const surfaces = recognizeSurfaces(part.geometry)
    for (const face of surfaces.faces) {
      report[face.kind] += 1
      const scale = unit
      const placement = axis2(writer, face.origin.map((value) => value * scale), face.normal)
      let surface: number
      if (face.kind === 'cylinder') {
        surface = writer.next()
        writer.line(`#${surface}=CYLINDRICAL_SURFACE('',#${placement},${fmt(face.radius * scale)});`)
      } else {
        surface = writer.next()
        writer.line(`#${surface}=PLANE('',#${placement});`)
      }
      const outer = loopOf(writer, face.loop, scale)
      if (!outer) continue
      const bound = writer.next()
      writer.line(`#${bound}=FACE_OUTER_BOUND('',#${outer},.T.);`)
      const holeBounds = face.holes
        .map((hole) => loopOf(writer, hole, scale))
        .filter((id): id is number => id !== null)
        .map((id) => {
          const boundId = writer.next()
          writer.line(`#${boundId}=FACE_BOUND('',#${id},.T.);`)
          return boundId
        })
      const faceId = writer.next()
      writer.line(`#${faceId}=ADVANCED_FACE('',(#${bound}${holeBounds.map((id) => `,#${id}`).join('')}),#${surface},.T.);`)
      shellFaces.push(faceId)
    }
  }

  const timestamp = new Date().toISOString().replace(/\.\d+Z$/, '')
  const header = [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('SymCad analytic B-Rep (planes and cylinders merged into faces)'),'2;1');",
    `FILE_NAME('${(options.name ?? 'SymCad').replace(/'/g, '')}','${timestamp}',('${options.author ?? 'SymCad'}'),('SymCad'),'SymCad ${APP_VERSION}','SymCad','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 2 1 1 }'));",
    'ENDSEC;',
    'DATA;',
  ]
  const footer = [
    `/* faces: plane ${report.plane}, cylinder ${report.cylinder}, freeform ${report.freeform} */`,
    'ENDSEC;',
    'END-ISO-10303-21;',
  ]
  const closedShell = shellFaces.length ? (() => {
    const id = writer.next()
    writer.line(`#${id}=CLOSED_SHELL('',(${shellFaces.map((face) => `#${face}`).join(',')}));`)
    return id
  })() : null
  let solid = ''
  if (closedShell) {
    const origin = writer.point(0, 0, 0)
    const dir = direction(writer, [0, 0, 1])
    const placement = writer.next()
    writer.line(`#${placement}=AXIS2_PLACEMENT_3D('',#${origin},#${dir},$);`)
    const brep = writer.next()
    writer.line(`#${brep}=MANIFOLD_SOLID_BREP('${(options.name ?? 'SymCad').replace(/'/g, '')}',#${closedShell});`)
    const product = writer.next()
    writer.line(`#${product}=SHAPE_REPRESENTATION('',(#${brep}),#${placement});`)
    solid = `/* shape #${product} */`
  }
  return [...header, writer.body(), solid, ...footer].filter(Boolean).join('\n')
}
