import { BufferGeometry, Float32BufferAttribute } from 'three'

/**
 * Geometry-level document audit.
 *
 * The local history stores whole documents, which answers "restore", not "what
 * changed". A fingerprint per body (triangle count, volume, bounding box and a
 * stable hash) lets two snapshots be compared body by body, so a user sees
 * "Bracket L: volume 12.4 → 14.1 cm³" instead of a text diff of JSON.
 *
 * The repair pass is the other half: imported STL files are often unwelded
 * triangle soup, which makes every later boolean and export slow or wrong.
 * Welding, dropping degenerate triangles and rebuilding normals turns such a
 * body into something the rest of the app can work with.
 */
export interface GeometryFingerprint {
  vertices: number
  triangles: number
  volume: number
  box: [number, number, number, number, number, number]
  hash: string
}

export interface BodySnapshot {
  id: string
  name: string
  fingerprint: GeometryFingerprint
}

export interface BodyChange {
  id: string
  name: string
  kind: 'added' | 'removed' | 'changed'
  detail: string
}

const round = (value: number, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits

/** Fingerprint of one geometry, stable across save/load. */
export function fingerprint(geometry: BufferGeometry): GeometryFingerprint {
  const position = geometry.getAttribute('position')
  const vertices = position?.count ?? 0
  const index = geometry.getIndex()
  const corner = (slot: number): [number, number, number] => {
    const at = index ? index.getX(slot) : slot
    return [position ? position.getX(at) : 0, position ? position.getY(at) : 0, position ? position.getZ(at) : 0]
  }
  const corners = index ? index.count : vertices
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  let volume = 0
  let hash = 2166136261
  if (position) {
    for (let slot = 0; slot + 2 < corners; slot += 3) {
      const [ax, ay, az] = corner(slot)
      const [bx, by, bz] = corner(slot + 1)
      const [cx, cy, cz] = corner(slot + 2)
      volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
      for (const value of [ax, ay, az, bx, by, bz, cx, cy, cz]) {
        hash ^= Math.round(value * 1000) | 0
        hash = Math.imul(hash, 16777619)
      }
    }
  }
  return {
    vertices,
    triangles: Math.floor(corners / 3),
    volume: round(Math.abs(volume), 2),
    box: box
      ? [round(box.min.x, 2), round(box.min.y, 2), round(box.min.z, 2), round(box.max.x, 2), round(box.max.y, 2), round(box.max.z, 2)]
      : [0, 0, 0, 0, 0, 0],
    hash: (hash >>> 0).toString(16),
  }
}

export function snapshotBodies(bodies: Array<{ id: string; name: string; geometry: BufferGeometry }>): BodySnapshot[] {
  return bodies.map((body) => ({ id: body.id, name: body.name, fingerprint: fingerprint(body.geometry) }))
}

/** What changed between two body lists, in the user's terms. */
export function diffBodies(before: BodySnapshot[], after: BodySnapshot[]): BodyChange[] {
  const changes: BodyChange[] = []
  const previous = new Map(before.map((body) => [body.id, body]))
  const current = new Map(after.map((body) => [body.id, body]))
  for (const body of after) {
    const old = previous.get(body.id)
    if (!old) {
      changes.push({
        id: body.id, name: body.name, kind: 'added',
        detail: `+${body.fingerprint.volume} mm³, +${body.fingerprint.triangles} △, ${body.fingerprint.hash}`,
      })
      continue
    }
    if (old.fingerprint.hash === body.fingerprint.hash) continue
    const volume = body.fingerprint.volume - old.fingerprint.volume
    const triangles = body.fingerprint.triangles - old.fingerprint.triangles
    changes.push({
      id: body.id,
      name: body.name,
      kind: 'changed',
      detail: `${volume >= 0 ? '+' : ''}${round(volume, 2)} mm³, ${triangles >= 0 ? '+' : ''}${triangles} △, ${old.fingerprint.hash}→${body.fingerprint.hash}`,
    })
  }
  for (const body of before) {
    if (!current.has(body.id)) {
      changes.push({
        id: body.id, name: body.name, kind: 'removed',
        detail: `−${body.fingerprint.volume} mm³, −${body.fingerprint.triangles} △, ${body.fingerprint.hash}`,
      })
    }
  }
  return changes
}

export interface RepairResult {
  geometry: BufferGeometry
  welded: number
  removed: number
  changed: boolean
}

/** Weld coincident vertices, drop degenerate triangles, rebuild normals. */
export function repairGeometry(geometry: BufferGeometry, tolerance = 1e-4): RepairResult {
  const source = geometry.getIndex() ? geometry.toNonIndexed() : geometry.clone()
  const position = source.getAttribute('position')
  const scale = 1 / Math.max(tolerance, 1e-6)
  const lookup = new Map<string, number>()
  const points: number[] = []
  const index: number[] = []
  let welded = 0
  let removed = 0
  const addVertex = (x: number, y: number, z: number): number => {
    const id = `${Math.round(x * scale)},${Math.round(y * scale)},${Math.round(z * scale)}`
    const existing = lookup.get(id)
    if (existing !== undefined) { welded += 1; return existing }
    const next = points.length / 3
    points.push(x, y, z)
    lookup.set(id, next)
    return next
  }
  for (let triangle = 0; triangle + 2 < position.count; triangle += 3) {
    const a = addVertex(position.getX(triangle), position.getY(triangle), position.getZ(triangle))
    const b = addVertex(position.getX(triangle + 1), position.getY(triangle + 1), position.getZ(triangle + 1))
    const c = addVertex(position.getX(triangle + 2), position.getY(triangle + 2), position.getZ(triangle + 2))
    if (a === b || b === c || a === c) { removed += 1; continue }
    index.push(a, b, c)
  }
  const repaired = new BufferGeometry()
  repaired.setAttribute('position', new Float32BufferAttribute(points, 3))
  repaired.setIndex(index)
  repaired.computeVertexNormals()
  repaired.computeBoundingBox()
  repaired.computeBoundingSphere()
  if (source !== geometry) source.dispose()
  return { geometry: repaired, welded, removed, changed: welded > 0 || removed > 0 }
}
