import {
  BufferGeometry, Euler, Float32BufferAttribute, Matrix4, Mesh, Object3D, Quaternion, ShapeUtils, Vector2, Vector3,
} from 'three'
import { APP_VERSION } from '../../utils/appVersion'
import { fileError } from '../../i18n/fileErrors'

/**
 * STEP (ISO 10303-21) exchange.
 *
 * SymCad's kernel is a mesh modeller, so the exported STEP is a *faceted B-Rep*
 * (`FACETED_BREP` with `POLY_LOOP` faces), the representation CAD systems use
 * when they exchange tessellated solids. The reader accepts that form and also
 * planar `ADVANCED_FACE` shells with straight or circular edges, which is what
 * SolidWorks, FreeCAD and Fusion write for prismatic parts.
 */
export interface ExchangeMesh {
  name: string
  geometry: BufferGeometry
}

const MM_TEXT = (value: number): string => {
  if (!Number.isFinite(value)) return '0.'
  const fixed = value.toFixed(6)
  const trimmed = fixed.replace(/0+$/, '')
  return trimmed.endsWith('.') ? trimmed : `${trimmed}.`
}

/** Bake every scene object into millimetre triangle geometry. */
export function sceneToExchangeMeshes(objects: Object3D[], millimetresPerUnit = 25): ExchangeMesh[] {
  const meshes: ExchangeMesh[] = []
  for (const object of objects) {
    object.updateMatrixWorld(true)
    object.traverse((child) => {
      if (!(child instanceof Mesh)) return
      const position = child.geometry.getAttribute('position')
      if (!position || position.count < 3) return
      const geometry = child.geometry.clone()
      geometry.applyMatrix4(child.matrixWorld)
      geometry.scale(millimetresPerUnit, millimetresPerUnit, millimetresPerUnit)
      if (geometry.getIndex()) {
        const flat = geometry.toNonIndexed()
        geometry.dispose()
        meshes.push({ name: child.name || object.name || 'Body', geometry: flat })
        return
      }
      meshes.push({ name: child.name || object.name || 'Body', geometry })
    })
  }
  return meshes
}

/** Triangle soup of a geometry, transformed by position/rotation/scale. */
export function transformedTriangles(
  geometry: BufferGeometry,
  position: [number, number, number] = [0, 0, 0],
  rotationDegrees: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
  millimetresPerUnit = 1,
): number[][] {
  const matrix = new Matrix4().compose(
    new Vector3(...position),
    new Quaternion().setFromEuler(new Euler(
      (rotationDegrees[0] * Math.PI) / 180,
      (rotationDegrees[1] * Math.PI) / 180,
      (rotationDegrees[2] * Math.PI) / 180,
    )),
    new Vector3(...scale),
  )
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  const triangles: number[][] = []
  const point = new Vector3()
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    const triangle: number[] = []
    for (let corner = 0; corner < 3; corner += 1) {
      point.set(attribute.getX(index + corner), attribute.getY(index + corner), attribute.getZ(index + corner))
      point.applyMatrix4(matrix).multiplyScalar(millimetresPerUnit)
      triangle.push(point.x, point.y, point.z)
    }
    triangles.push(triangle)
  }
  if (source !== geometry) source.dispose()
  return triangles
}

interface StepTriangle {
  points: number[]
}

function meshTriangles(mesh: ExchangeMesh): number[][] {
  const source = mesh.geometry.getIndex() ? mesh.geometry.toNonIndexed() : mesh.geometry
  const attribute = source.getAttribute('position')
  const triangles: number[][] = []
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    triangles.push([
      attribute.getX(index), attribute.getY(index), attribute.getZ(index),
      attribute.getX(index + 1), attribute.getY(index + 1), attribute.getZ(index + 1),
      attribute.getX(index + 2), attribute.getY(index + 2), attribute.getZ(index + 2),
    ])
  }
  if (source !== mesh.geometry) source.dispose()
  return triangles
}

export interface StepExportOptions {
  /** Product name written into the STEP header. */
  name?: string
  author?: string
  organization?: string
  /** ISO timestamp; defaults to now. */
  timestamp?: string
}

/**
 * Write one STEP file for all bodies. Triangles are welded by position, and
 * coplanar triangles share one PLANE, which keeps the file an order of
 * magnitude smaller than a plane per face.
 */
export function exportStep(meshes: ExchangeMesh[], options: StepExportOptions = {}): string {
  const trianglesByMesh: StepTriangle[][] = []
  for (const mesh of meshes) {
    const triangles = meshTriangles(mesh)
    if (!triangles.length) continue
    trianglesByMesh.push(triangles.map((points) => ({ points })))
  }
  if (!trianglesByMesh.length) throw fileError('file_err_no_solid_to_export')

  let nextId = 1
  const lines: string[] = []
  const add = (text: string): number => {
    const id = nextId
    nextId += 1
    lines.push(`#${id}=${text};`)
    return id
  }

  const pointIds = new Map<string, number>()
  const pointId = (x: number, y: number, z: number): number => {
    const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`
    const existing = pointIds.get(key)
    if (existing !== undefined) return existing
    const id = add(`CARTESIAN_POINT('',(${MM_TEXT(x)},${MM_TEXT(y)},${MM_TEXT(z)}))`)
    pointIds.set(key, id)
    return id
  }
  const directions = new Map<string, number>()
  const directionId = (x: number, y: number, z: number): number => {
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`
    const existing = directions.get(key)
    if (existing !== undefined) return existing
    const id = add(`DIRECTION('',(${MM_TEXT(x)},${MM_TEXT(y)},${MM_TEXT(z)}))`)
    directions.set(key, id)
    return id
  }
  const planes = new Map<string, number>()
  const planeId = (point: number[], normal: number[], direction: number[]): number => {
    const key = [
      Math.round(normal[0] * 1000), Math.round(normal[1] * 1000), Math.round(normal[2] * 1000),
      Math.round((normal[0] * point[0] + normal[1] * point[1] + normal[2] * point[2]) * 100),
    ].join(',')
    const existing = planes.get(key)
    if (existing !== undefined) return existing
    const origin = add(`CARTESIAN_POINT('',(${MM_TEXT(point[0])},${MM_TEXT(point[1])},${MM_TEXT(point[2])}))`)
    const axis = directionId(normal[0], normal[1], normal[2])
    const ref = directionId(direction[0], direction[1], direction[2])
    const placement = add(`AXIS2_PLACEMENT_3D('',#${origin},#${axis},#${ref})`)
    const id = add(`PLANE('',#${placement})`)
    planes.set(key, id)
    return id
  }

  const edgeCountFor = (triangles: StepTriangle[]): Map<string, number> => {
    const counts = new Map<string, number>()
    for (const triangle of triangles) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = triangle.points
      const keys = [
        `${Math.round(ax * 1000)},${Math.round(ay * 1000)},${Math.round(az * 1000)}`,
        `${Math.round(bx * 1000)},${Math.round(by * 1000)},${Math.round(bz * 1000)}`,
        `${Math.round(cx * 1000)},${Math.round(cy * 1000)},${Math.round(cz * 1000)}`,
      ]
      for (let index = 0; index < 3; index += 1) {
        const edge = [keys[index], keys[(index + 1) % 3]].sort().join('|')
        counts.set(edge, (counts.get(edge) ?? 0) + 1)
      }
    }
    return counts
  }
  const isOpen = (triangles: StepTriangle[]) => [...edgeCountFor(triangles).values()].some((count) => count !== 2)
  const anyOpen = trianglesByMesh.some((triangles) => isOpen(triangles))
  const brepIds: number[] = []
  for (const triangles of trianglesByMesh) {
    const faces: number[] = []
    for (const triangle of triangles) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = triangle.points
      const ux = bx - ax, uy = by - ay, uz = bz - az
      const vx = cx - ax, vy = cy - ay, vz = cz - az
      let nx = uy * vz - uz * vy
      let ny = uz * vx - ux * vz
      let nz = ux * vy - uy * vx
      const length = Math.hypot(nx, ny, nz)
      if (length < 1e-9) continue
      nx /= length; ny /= length; nz /= length
      const a = pointId(ax, ay, az)
      const b = pointId(bx, by, bz)
      const c = pointId(cx, cy, cz)
      const loop = add(`POLY_LOOP('',(#${a},#${b},#${c}))`)
      const bound = add(`FACE_OUTER_BOUND('',#${loop},.T.)`)
      const plane = planeId([ax, ay, az], [nx, ny, nz], [ux, uy, uz])
      faces.push(add(`FACE_SURFACE('',(#${bound}),#${plane},.T.)`))
    }
    if (!faces.length) continue
    const shell = add(`${anyOpen ? 'OPEN_SHELL' : 'CLOSED_SHELL'}('',(${faces.map((id) => `#${id}`).join(',')}))`)
    const brep = anyOpen
      ? add(`SHELL_BASED_SURFACE_MODEL('${stepName('Body')}',(#${shell}))`)
      : add(`FACETED_BREP('${stepName('Body')}',#${shell})`)
    brepIds.push(brep)
  }
  if (!brepIds.length) throw fileError('file_err_no_solid_to_export')

  const unit = add("(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))")
  const angle = add('(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))')
  const solidAngle = add('(NAMED_UNIT(*) SOLID_ANGLE_UNIT() SI_UNIT($,.STERADIAN.))')
  const uncertainty = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04),#${unit},'distance_accuracy_value','confusion accuracy')`)
  const context = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${unit},#${angle},#${solidAngle})) REPRESENTATION_CONTEXT('',''))`)
  const axisOrigin = add("CARTESIAN_POINT('',(0.,0.,0.))")
  const axisZ = directionId(0, 0, 1)
  const axisX = directionId(1, 0, 0)
  const axis = add(`AXIS2_PLACEMENT_3D('',#${axisOrigin},#${axisZ},#${axisX})`)
  const representationType = anyOpen ? 'MANIFOLD_SURFACE_SHAPE_REPRESENTATION' : 'ADVANCED_BREP_SHAPE_REPRESENTATION'
  const representation = add(`${representationType}('',(#${axis}${brepIds.map((id) => `,#${id}`).join('')}),#${context})`)

  const appContext = nextId
  nextId += 1
  lines.unshift(`#${appContext}=APPLICATION_CONTEXT('core data for automotive mechanical design processes');`)
  add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appContext})`)
  const productContext = add(`PRODUCT_CONTEXT('',#${appContext},'mechanical')`)
  const productName = stepName(options.name ?? 'SymCad part')
  const product = add(`PRODUCT('${productName}','${productName}','',(#${productContext}))`)
  const formation = add(`PRODUCT_DEFINITION_FORMATION('','',#${product})`)
  const definitionContext = add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appContext},'design')`)
  const definition = add(`PRODUCT_DEFINITION('design','',#${formation},#${definitionContext})`)
  const shapeDefinition = add(`PRODUCT_DEFINITION_SHAPE('','',#${definition})`)
  add(`SHAPE_DEFINITION_REPRESENTATION(#${shapeDefinition},#${representation})`)

  const timestamp = (options.timestamp ?? new Date().toISOString()).replace(/\.\d+Z$/, '')
  const author = options.author ?? 'SymCad'
  const organization = options.organization ?? 'SymCad'
  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('SymCad faceted B-Rep exchange'),'2;1');`,
    `FILE_NAME('${stepName(options.name ?? 'symcad')}','${timestamp}',('${author}'),('${organization}'),'SymCad ${APP_VERSION}','SymCad','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n')
}

const stepName = (value: string) => value.replace(/['\\]/g, '').slice(0, 80)

interface StepEntity {
  type: string
  args: string
}

interface StepModel {
  entities: Map<number, StepEntity>
  points: Map<number, number[]>
  headerName: string
}

function statements(data: string): string[] {
  const list: string[] = []
  let current = ''
  let quoted = false
  for (const character of data) {
    if (character === "'") quoted = !quoted
    if (character === ';' && !quoted) {
      if (current.trim()) list.push(current.trim())
      current = ''
      continue
    }
    current += character
  }
  if (current.trim()) list.push(current.trim())
  return list
}

const refsIn = (text: string): number[] => [...text.matchAll(/#(\d+)/g)].map((match) => Number(match[1]))

function numbersInAggregate(text: string): number[] | null {
  const match = /\(\s*([-+0-9.eE,\s]+)\)/.exec(text)
  if (!match) return null
  const values = match[1].split(',').map((part) => Number(part.trim()))
  return values.every((value) => Number.isFinite(value)) ? values : null
}

function parseStep(text: string): StepModel {
  const headerMatch = /FILE_NAME\s*\(\s*'([^']*)'/.exec(text)
  const dataStart = text.indexOf('DATA;')
  const dataEnd = text.lastIndexOf('ENDSEC;')
  if (dataStart < 0) throw fileError('file_err_step_no_data')
  const data = text.slice(dataStart + 5, dataEnd > dataStart ? dataEnd : undefined)
  const entities = new Map<number, StepEntity>()
  for (const statement of statements(data)) {
    const match = /^#(\d+)\s*=\s*([A-Za-z0-9_]+)\s*\(([\s\S]*)\)\s*$/.exec(statement)
    if (!match) continue
    entities.set(Number(match[1]), { type: match[2].toUpperCase(), args: match[3] })
  }
  const points = new Map<number, number[]>()
  for (const [id, entity] of entities) {
    if (entity.type !== 'CARTESIAN_POINT') continue
    const values = numbersInAggregate(entity.args)
    if (values && values.length >= 3) points.set(id, [values[0], values[1], values[2]])
  }
  return { entities, points, headerName: headerMatch?.[1] ?? 'STEP import' }
}

function axisPlacement(model: StepModel, id: number): { origin: number[]; axis: number[]; ref: number[] } | null {
  const entity = model.entities.get(id)
  if (!entity) return null
  const refs = refsIn(entity.args)
  const origin = model.points.get(refs[0])
  if (!origin) return null
  const direction = (directionId?: number): number[] => {
    if (directionId === undefined) return [0, 0, 1]
    const directionEntity = model.entities.get(directionId)
    const values = directionEntity ? numbersInAggregate(directionEntity.args) : null
    return values && values.length >= 3 ? [values[0], values[1], values[2]] : [0, 0, 1]
  }
  return { origin, axis: direction(refs[1]), ref: direction(refs[2]) }
}

function cross(a: number[], b: number[]): number[] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
const normalize = (v: number[]): number[] => {
  const length = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Points of an EDGE_LOOP, tessellating circular edges when present. */
function edgeLoopPolygon(model: StepModel, loopId: number): number[][] {
  const loop = model.entities.get(loopId)
  if (!loop) return []
  const polygon: number[][] = []
  const push = (point: number[]) => {
    const last = polygon[polygon.length - 1]
    if (last && Math.hypot(last[0] - point[0], last[1] - point[1], last[2] - point[2]) < 1e-6) return
    polygon.push(point)
  }
  for (const orientedId of refsIn(loop.args)) {
    const oriented = model.entities.get(orientedId)
    if (!oriented) continue
    const forward = !/\.F\./.test(oriented.args)
    const edgeId = refsIn(oriented.args)[0]
    const edge = model.entities.get(edgeId)
    if (!edge) continue
    const ids = refsIn(edge.args)
    const vertexPoint = (vertexId?: number): number[] | null => {
      const vertex = vertexId !== undefined ? model.entities.get(vertexId) : undefined
      if (!vertex) return null
      const pointRef = refsIn(vertex.args)[0]
      return pointRef !== undefined ? model.points.get(pointRef) ?? null : null
    }
    const start = vertexPoint(ids[0])
    const end = vertexPoint(ids[1])
    if (!start || !end) continue
    const curve = ids[2] !== undefined ? model.entities.get(ids[2]) : undefined
    if (curve && curve.type === 'CIRCLE') {
      const curveRefs = refsIn(curve.args)
      const placement = axisPlacement(model, curveRefs[0])
      const radiusMatch = /,\s*([-+0-9.eE]+)\s*\)\s*$/.exec(curve.args)
      const radius = radiusMatch ? Number(radiusMatch[1]) : 0
      if (placement && radius > 0) {
        const normal = normalize(placement.axis)
        const xAxis = normalize(placement.ref)
        const yAxis = cross(normal, xAxis)
        const angleOf = (point: number[]) => {
          const dx = point[0] - placement.origin[0]
          const dy = point[1] - placement.origin[1]
          const dz = point[2] - placement.origin[2]
          return Math.atan2(dot([dx, dy, dz], yAxis), dot([dx, dy, dz], xAxis))
        }
        let a0 = angleOf(start)
        let a1 = angleOf(end)
        if (forward && a1 <= a0) a1 += Math.PI * 2
        if (!forward && a1 >= a0) a1 -= Math.PI * 2
        const steps = 16
        for (let index = 0; index <= steps; index += 1) {
          const angle = a0 + ((a1 - a0) * index) / steps
          push([
            placement.origin[0] + (xAxis[0] * Math.cos(angle) + yAxis[0] * Math.sin(angle)) * radius,
            placement.origin[1] + (xAxis[1] * Math.cos(angle) + yAxis[1] * Math.sin(angle)) * radius,
            placement.origin[2] + (xAxis[2] * Math.cos(angle) + yAxis[2] * Math.sin(angle)) * radius,
          ])
        }
        continue
      }
    }
    if (forward) { push(start); push(end) } else { push(end); push(start) }
  }
  if (polygon.length > 2) {
    const first = polygon[0]
    const last = polygon[polygon.length - 1]
    if (Math.hypot(first[0] - last[0], first[1] - last[1], first[2] - last[2]) < 1e-6) polygon.pop()
  }
  return polygon
}

/** Triangulate a planar 3D polygon, with holes, in the face plane. */
function triangulatePolygon(outer: number[][], holes: number[][][]): number[][] {
  if (outer.length < 3) return []
  const normal = (() => {
    const result = [0, 0, 0]
    for (let index = 0; index < outer.length; index += 1) {
      const current = outer[index]
      const next = outer[(index + 1) % outer.length]
      result[0] += (current[1] - next[1]) * (current[2] + next[2])
      result[1] += (current[2] - next[2]) * (current[0] + next[0])
      result[2] += (current[0] - next[0]) * (current[1] + next[1])
    }
    const length = Math.hypot(result[0], result[1], result[2])
    return length < 1e-9 ? [0, 0, 1] : [result[0] / length, result[1] / length, result[2] / length]
  })()
  const helper = Math.abs(normal[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  const u = normalize(cross(helper, normal))
  const v = normalize(cross(normal, u))
  const project = (point: number[]) => new Vector2(dot(point, u), dot(point, v))
  const outer2d = outer.map(project)
  const holes2d = holes.map((hole) => hole.map(project))
  let faces: number[][] = []
  try {
    faces = ShapeUtils.triangulateShape(outer2d, holes2d) as number[][]
  } catch {
    faces = []
  }
  const all = [...outer, ...holes.flat()]
  if (!faces.length && outer.length >= 3) {
    for (let index = 1; index < outer.length - 1; index += 1) faces.push([0, index, index + 1])
  }
  const triangles: number[][] = []
  const faceNormal = new Vector3(normal[0], normal[1], normal[2])
  for (const face of faces) {
    const [a, b, c] = face.map((index) => all[index])
    if (!a || !b || !c) continue
    const normalOfTriangle = new Vector3(
      (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
      (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    )
    const ordered = normalOfTriangle.dot(faceNormal) < 0 ? [a, c, b] : [a, b, c]
    triangles.push([...ordered[0], ...ordered[1], ...ordered[2]])
  }
  return triangles
}

export interface StepImportResult {
  name: string
  geometry: BufferGeometry
}

/** Read faceted and planar-B-Rep STEP files into one triangle geometry. */
export function importStep(text: string): StepImportResult {
  const model = parseStep(text)
  const triangles: number[][] = []

  // Faceted B-Rep: POLY_LOOP triangles, exactly what this app writes.
  for (const entity of model.entities.values()) {
    if (entity.type !== 'POLY_LOOP' && entity.type !== 'VERTEX_LOOP') continue
    const points = refsIn(entity.args).map((ref) => model.points.get(ref)).filter((point): point is number[] => Boolean(point))
    if (points.length < 3) continue
    for (let index = 1; index < points.length - 1; index += 1) {
      triangles.push([...points[0], ...points[index], ...points[index + 1]])
    }
  }

  // Planar B-Rep: ADVANCED_FACE with outer and inner bounds.
  for (const entity of model.entities.values()) {
    if (entity.type !== 'ADVANCED_FACE' && entity.type !== 'FACE_SURFACE') continue
    const boundsMatch = /\(([^()]*)\)/.exec(entity.args)
    if (!boundsMatch) continue
    const outer: number[][] = []
    const holes: number[][][] = []
    for (const boundId of refsIn(boundsMatch[1])) {
      const bound = model.entities.get(boundId)
      if (!bound) continue
      const loopId = refsIn(bound.args)[0]
      const loop = loopId !== undefined ? model.entities.get(loopId) : undefined
      if (!loop) continue
      const polygon = loop.type === 'EDGE_LOOP' ? edgeLoopPolygon(model, loopId!) : []
      if (polygon.length < 3) continue
      if (bound.type === 'FACE_OUTER_BOUND' && !outer.length) outer.push(...polygon)
      else holes.push(polygon)
    }
    if (outer.length >= 3) triangles.push(...triangulatePolygon(outer, holes))
  }

  // A shell whose faces are only POLY_LOOPs is already covered; a file that
  // only carries loops is fine. Nothing found means unsupported geometry.
  if (!triangles.length) {
    throw fileError('file_err_step_no_geometry')
  }
  const positions = new Float32Array(triangles.length * 9)
  let cursor = 0
  for (const triangle of triangles) {
    for (const value of triangle) {
      positions[cursor] = value
      cursor += 1
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return { name: model.headerName.replace(/\.[^.]+$/, '') || 'STEP import', geometry }
}

/** Convert an indexed/non-indexed geometry to a flat triangle list (tests). */
export function geometryTriangles(geometry: BufferGeometry): number[][] {
  if (!geometry.getAttribute('position')) return []
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry
  const attribute = source.getAttribute('position')
  const triangles: number[][] = []
  for (let index = 0; index + 2 < attribute.count; index += 3) {
    triangles.push([
      attribute.getX(index), attribute.getY(index), attribute.getZ(index),
      attribute.getX(index + 1), attribute.getY(index + 1), attribute.getZ(index + 1),
      attribute.getX(index + 2), attribute.getY(index + 2), attribute.getZ(index + 2),
    ])
  }
  return triangles
}
