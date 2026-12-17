import { BufferGeometry, Mesh, Raycaster, Vector3 } from 'three'
import { mergeVertices } from 'three-stdlib'

/**
 * Recover the editable features of an imported plate from its triangles.
 *
 * The recogniser looks at horizontal faces only: their circular boundaries are
 * hole rims, pocket rims and pocket floors. A coaxial circle below the opening
 * gives the depth; a column that is empty all the way down marks a through
 * hole. The recognized circles drive a local vertex morph, so the user can
 * change a diameter or depth without rebuilding the whole STL.
 */

export type RecognizedKind = 'hole' | 'pocket'

export interface RecognizedFeature {
  id: string
  kind: RecognizedKind
  /** Centre in the geometry's own millimetres. */
  x: number
  z: number
  /** Current opening diameter and depth, millimetres. */
  diameter: number
  depth: number
  through: boolean
  /** Diameter and depth the geometry was recognized with. */
  baseDiameter: number
  baseDepth: number
  /** Opening height, floor height and the wall radius range (millimetres). */
  top: number
  floor: number
  minRadius: number
  maxRadius: number
  /** Wall radii that belong to this bore (not a surrounding boss). */
  radii: number[]
}

export interface RecognizedPlate {
  width: number
  depth: number
  thickness: number
  baseWidth: number
  baseDepth: number
  baseThickness: number
  /** Plate top and the original bounds, in geometry millimetres. */
  top: number
  minY: number
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface MeshRecognition {
  plate: RecognizedPlate
  features: RecognizedFeature[]
  /** Untouched welded geometry; every edit is rebuilt from it. */
  base: BufferGeometry
}

interface Circle {
  x: number
  z: number
  radius: number
  y: number
  dir: 'up' | 'down'
}

const round = (value: number) => Math.round(value * 1000) / 1000
const keyOf = (x: number, y: number, z: number) => `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`

/** Least-squares circle through the XZ projections of a boundary loop. */
function fitCircle(points: Array<[number, number, number]>): { x: number; z: number; radius: number; spread: number } | null {
  let sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0, sx3 = 0, sz3 = 0, sxzz = 0, sxxz = 0
  for (const [x, , z] of points) {
    sx += x; sz += z
    sxx += x * x; szz += z * z; sxz += x * z
    sx3 += x ** 3; sz3 += z ** 3
    sxzz += x * z * z; sxxz += x * x * z
  }
  const n = points.length
  const a11 = 2 * (sxx - (sx * sx) / n)
  const a12 = 2 * (sxz - (sx * sz) / n)
  const a22 = 2 * (szz - (sz * sz) / n)
  const b1 = sx3 + sxzz - ((sxx + szz) * sx) / n
  const b2 = sz3 + sxxz - ((sxx + szz) * sz) / n
  const det = a11 * a22 - a12 * a12
  if (Math.abs(det) < 1e-9) return null
  const x = (b1 * a22 - b2 * a12) / det
  const z = (a11 * b2 - a12 * b1) / det
  const radii = points.map(([px, , pz]) => Math.hypot(px - x, pz - z))
  const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length
  return { x, z, radius, spread: Math.max(...radii) - Math.min(...radii) }
}

/** Circular boundary loops on every horizontal plane of the welded mesh. */
function circlesOf(geometry: BufferGeometry): Circle[] {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  const corner = (at: number) => (index ? index.getX(at) : at)
  const point = (at: number): [number, number, number] => {
    const i = corner(at)
    return [position.getX(i), position.getY(i), position.getZ(i)]
  }

  const planes = new Map<string, Array<[[number, number, number], [number, number, number], [number, number, number]]>>()
  for (let at = 0; at + 2 < count; at += 3) {
    const a = point(at)
    const b = point(at + 1)
    const c = point(at + 2)
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2]
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2]
    const nx = aby * acz - abz * acy
    const ny = abz * acx - abx * acz
    const nz = abx * acy - aby * acx
    const length = Math.hypot(nx, ny, nz)
    if (length < 1e-9) continue
    if (Math.abs(ny / length) < 0.95) continue
    const y = Math.round(((a[1] + b[1] + c[1]) / 3) * 20) / 20
    const id = `${ny > 0 ? 'up' : 'down'}|${y}`
    const list = planes.get(id) ?? []
    list.push([a, b, c])
    planes.set(id, list)
  }

  const circles: Circle[] = []
  for (const [id, triangles] of planes) {
    const edges = new Map<string, { a: [number, number, number]; b: [number, number, number]; count: number }>()
    for (const [a, b, c] of triangles) {
      for (const [from, to] of [[a, b], [b, c], [c, a]]) {
        const ka = keyOf(...from)
        const kb = keyOf(...to)
        const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
        const edge = edges.get(key)
        if (edge) edge.count += 1
        else edges.set(key, { a: from, b: to, count: 1 })
      }
    }
    const boundary = [...edges.values()].filter((edge) => edge.count === 1)
    const byStart = new Map<string, typeof boundary>()
    for (const edge of boundary) {
      const key = keyOf(...edge.a)
      const list = byStart.get(key) ?? []
      list.push(edge)
      byStart.set(key, list)
    }
    const used = new Set<(typeof boundary)[number]>()
    for (const edge of boundary) {
      if (used.has(edge)) continue
      const loop: Array<[number, number, number]> = [edge.a]
      const start = keyOf(...edge.a)
      used.add(edge)
      let current = edge
      for (let guard = 0; guard < boundary.length; guard += 1) {
        loop.push(current.b)
        const next = (byStart.get(keyOf(...current.b)) ?? []).find((candidate) => !used.has(candidate))
        if (!next) break
        used.add(next)
        current = next
        if (keyOf(...current.b) === start) break
      }
      if (loop.length < 6) continue
      const fit = fitCircle(loop)
      if (!fit || fit.radius < 0.8) continue
      if (fit.spread > Math.max(0.2, fit.radius * 0.05)) continue
      const y = Number(id.split('|')[1])
      circles.push({ x: fit.x, z: fit.z, radius: fit.radius, y, dir: id.startsWith('up') ? 'up' : 'down' })
    }
  }
  return circles
}

/** The first large horizontal face above the bottom becomes the plate top. */
function plateTopOf(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  const corner = (at: number) => (index ? index.getX(at) : at)
  const yOf = (at: number) => position.getY(corner(at))
  const areas = new Map<number, number>()
  for (let at = 0; at + 2 < count; at += 3) {
    const ax = position.getX(corner(at)), ay = yOf(at), az = position.getZ(corner(at))
    const bx = position.getX(corner(at + 1)), by = yOf(at + 1), bz = position.getZ(corner(at + 1))
    const cx = position.getX(corner(at + 2)), cy = yOf(at + 2), cz = position.getZ(corner(at + 2))
    const abx = bx - ax, aby = by - ay, abz = bz - az
    const acx = cx - ax, acy = cy - ay, acz = cz - az
    const nx = aby * acz - abz * acy
    const ny = abz * acx - abx * acz
    const nz = abx * acy - aby * acx
    const length = Math.hypot(nx, ny, nz)
    if (length < 1e-9 || ny / length < 0.95) continue
    const y = Math.round(((ay + by + cy) / 3) * 20) / 20
    areas.set(y, (areas.get(y) ?? 0) + length / 2)
  }
  const max = Math.max(0, ...areas.values())
  for (const [y, area] of [...areas.entries()].sort((a, b) => a[0] - b[0])) {
    if (area >= max * 0.3 && y > geometry.boundingBox!.min.y + 0.5) return y
  }
  return geometry.boundingBox!.min.y
}

export function recognizeMesh(source: BufferGeometry): MeshRecognition | null {
  if (!source.boundingBox) source.computeBoundingBox()
  if (!source.boundingBox) return null
  const geometry = mergeVertices(source.clone(), 1e-4)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const size = box.getSize(new Vector3())
  if (size.x < 2 || size.z < 2 || size.y < 0.5) return null

  const plateTop = plateTopOf(geometry)
  const circles = circlesOf(geometry)
  const mesh = new Mesh(geometry)
  const raycaster = new Raycaster()
  const down = new Vector3(0, -1, 0)
  const groups: Array<{ x: number; z: number; circles: Circle[] }> = []
  for (const circle of circles) {
    const group = groups.find((entry) => Math.hypot(entry.x - circle.x, entry.z - circle.z) < 1.2)
    if (group) group.circles.push(circle)
    else groups.push({ x: circle.x, z: circle.z, circles: [circle] })
  }

  const features: RecognizedFeature[] = []
  for (const group of groups) {
    // A real bore has a rim and a floor/end rim. A single loop is an outer
    // contour of a raised face, not an opening.
    if (group.circles.length < 2) continue
    const sorted = [...group.circles].sort((a, b) => b.y - a.y)
    const top = sorted[0]
    raycaster.set(new Vector3(group.x, box.max.y + 1, group.z), down)
    const column = raycaster.intersectObject(mesh, false)
      .map((hit) => hit.point.y)
      .filter((y) => y < box.max.y - 0.01)
      .sort((a, b) => b - a)
    const floorHit = column.find((y) => y < top.y - 0.05) ?? null
    const through = floorHit === null || floorHit <= box.min.y + 0.05
    const floor = through ? box.min.y : floorHit!
    const depth = top.y - floor
    const diameter = top.radius * 2
    if (diameter < 1.5 || depth < 0.5) continue

    // Material just outside the wall at mid-depth proves this is a bore, not
    // the outline of a raised face.
    const middle = (top.y + floor) / 2
    let solidPoints = 0
    for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      const px = group.x + Math.cos(angle) * top.radius * 1.15
      const pz = group.z + Math.sin(angle) * top.radius * 1.15
      raycaster.set(new Vector3(px, box.max.y + 1, pz), down)
      const above = raycaster.intersectObject(mesh, false).filter((hit) => hit.point.y > middle + 0.01).length
      if (above % 2 === 1) solidPoints += 1
    }
    if (solidPoints < 3) continue

    // Steps up to twice the opening radius belong to the same bore; a much
    // larger coaxial circle is the surrounding boss and must stay put.
    const radii = [...new Set(group.circles
      .filter((circle) => circle.y >= floor - 0.2 && circle.y <= top.y + 0.2)
      .map((circle) => circle.radius)
      .filter((radius) => radius <= top.radius * 2.02)
      .map(round))].sort((a, b) => a - b)
    features.push({
      id: `recognized-${features.length + 1}`,
      kind: through ? 'hole' : 'pocket',
      x: round(group.x),
      z: round(group.z),
      diameter: round(diameter),
      depth: round(depth),
      through,
      baseDiameter: round(diameter),
      baseDepth: round(depth),
      top: round(top.y),
      floor: round(floor),
      minRadius: round(Math.min(...radii)),
      maxRadius: round(Math.max(...radii)),
      radii,
    })
  }

  if (!features.length) return null
  return {
    plate: {
      width: round(size.x),
      depth: round(size.z),
      thickness: round(plateTop - box.min.y),
      baseWidth: round(size.x),
      baseDepth: round(size.z),
      baseThickness: round(plateTop - box.min.y),
      top: round(plateTop),
      minY: box.min.y,
      minX: box.min.x,
      maxX: box.max.x,
      minZ: box.min.z,
      maxZ: box.max.z,
    },
    features,
    base: geometry,
  }
}

/** Rebuild the mesh from the recognized plate and the current feature sizes. */
export function rebuildRecognized(recognition: MeshRecognition): BufferGeometry {
  const geometry = recognition.base.clone()
  const position = geometry.getAttribute('position')
  const { plate, features } = recognition
  const widthDelta = plate.width - plate.baseWidth
  const depthDelta = plate.depth - plate.baseDepth
  const thicknessDelta = plate.thickness - plate.baseThickness

  for (let index = 0; index < position.count; index += 1) {
    let x = position.getX(index)
    let y = position.getY(index)
    let z = position.getZ(index)
    // Plate outline: move only the rim near the outer bounds below the plate
    // top, so the raised bodies and their bores stay where they are.
    if (y <= plate.top + 0.5) {
      if (x <= plate.minX + 0.2) x -= widthDelta / 2
      else if (x >= plate.maxX - 0.2) x += widthDelta / 2
      if (z <= plate.minZ + 0.2) z -= depthDelta / 2
      else if (z >= plate.maxZ - 0.2) z += depthDelta / 2
    }
    if (y <= plate.minY + 0.2) y -= thicknessDelta

    for (const feature of features) {
      if (Math.abs(y - feature.floor) > 0.3 && (y < feature.floor - 0.3 || y > feature.top + 0.3)) continue
      const radius = Math.hypot(x - feature.x, z - feature.z)
      const factor = feature.diameter / feature.baseDiameter
      const wallRadii = feature.radii?.length ? feature.radii : [feature.minRadius, feature.maxRadius]
      if (Math.abs(factor - 1) > 1e-6
        && wallRadii.some((wall) => Math.abs(radius - wall) <= 0.15)) {
        x = feature.x + (x - feature.x) * factor
        z = feature.z + (z - feature.z) * factor
      }
      if (feature.kind === 'pocket'
        && Math.abs(y - feature.floor) <= 0.3
        && radius <= feature.maxRadius * Math.max(1, factor) * 1.05) {
        y = feature.top - feature.depth
      }
    }
    position.setXYZ(index, x, y, z)
  }

  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
