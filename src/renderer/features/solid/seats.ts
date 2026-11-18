import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, ShapeUtils, Vector2, Vector3 } from 'three'
import { detectEdges } from './edges'

/**
 * A 90° countersink seat on one hole mouth.
 *
 * A boolean cut was used for this, but `three-bvh-csg` leaves T-junctions and
 * sliver holes on every cut, so the exported STL read back as a damaged part.
 * A countersink on a planar face is fully defined by the face polygon and the
 * bore rims, so it can be built exactly: rebuild the face with the hole widened
 * to the head radius, drop the bore wall by the seat depth, and bridge the two
 * with a cone. No boolean, no cracks.
 */
export interface HoleSeat {
  /** Hole centre in the geometry's own coordinates. */
  x: number
  z: number
  /** Bore radius. */
  radius: number
  /** Seat radius at the face (screw-head radius). */
  headRadius: number
  /** Axial seat depth from the face. */
  depth: number
  /** 90° cone (default) or a flat-bottomed counterbore pocket. */
  type?: 'countersink' | 'counterbore'
  from: 'top' | 'bottom'
}

/**
 * Whether one detected hole mouth has its seat switched off in the dialog.
 *
 * The dialog stores switches by mouth id, but the same hole is detected a hair
 * differently on a later pass, so a switch also matches the nearest stored row
 * on the same face — exactly how the per-hole radii are matched.
 */
export const seatSkipped = (
  mouth: { id: string; x: number; z: number; side: 'top' | 'bottom' },
  skip?: Record<string, boolean>,
): boolean => {
  if (!skip) return false
  if (skip[mouth.id]) return true
  let matched = false
  let bestDistance = 0.25
  for (const [id, off] of Object.entries(skip)) {
    if (!off) continue
    const match = /^mouth-(-?\d+):(-?\d+)(?::(top|bottom))?$/.exec(id)
    if (!match) continue
    if ((match[3] ?? 'top') !== mouth.side) continue
    const dx = Number(match[1]) / 1e3 - mouth.x
    const dz = Number(match[2]) / 1e3 - mouth.z
    const distance = dx * dx + dz * dz
    if (distance < bestDistance) { bestDistance = distance; matched = true }
  }
  return matched
}

const KEY = 1e4
const keyOf = (point: Vector3) => `${Math.round(point.x * KEY)},${Math.round(point.y * KEY)},${Math.round(point.z * KEY)}`

const signedArea = (points: Vector3[]) => {
  let area = 0
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]
    const next = points[(index + 1) % points.length]
    area += current.x * next.z - next.x * current.z
  }
  return area / 2
}

/**
 * Boundary loops of a triangle patch, matched by position (the mesh is usually
 * non-indexed). A loop is the walk itself; `splitLoop` turns walks that revisit
 * a vertex into simple polygons.
 */
function patchLoops(triangles: number[][], points: Vector3[]): Vector3[][] {
  const coordinates = new Map<string, Vector3>()
  for (const point of points) coordinates.set(keyOf(point), point)
  const edges = new Map<string, { count: number; from: string; to: string }>()
  for (const triangle of triangles) {
    const keys = triangle.map((vertex) => keyOf(points[vertex]))
    for (let edge = 0; edge < 3; edge += 1) {
      const a = keys[edge]
      const b = keys[(edge + 1) % 3]
      const id = a < b ? `${a}|${b}` : `${b}|${a}`
      const entry = edges.get(id)
      if (entry) entry.count += 1
      else edges.set(id, { count: 1, from: a, to: b })
    }
  }
  const boundary: Array<[string, string]> = []
  for (const entry of edges.values()) if (entry.count === 1) boundary.push([entry.from, entry.to])
  const outgoing = new Map<string, string[]>()
  for (const [a, b] of boundary) {
    const bucket = outgoing.get(a)
    if (bucket) bucket.push(b)
    else outgoing.set(a, [b])
  }
  const used = new Set<string>()
  const loops: Vector3[][] = []
  for (const [start, second] of boundary) {
    if (used.has(`${start}>${second}`)) continue
    const keys = [start]
    let a = start
    let b = second
    let guard = 0
    while (guard < 100000) {
      used.add(`${a}>${b}`)
      keys.push(b)
      if (b === start) break
      const options = (outgoing.get(b) ?? []).filter((next) => !used.has(`${b}>${next}`))
      if (!options.length) break
      let best = options[0]
      if (options.length > 1) {
        const p = coordinates.get(a) as Vector3
        const q = coordinates.get(b) as Vector3
        const direction = q.clone().sub(p)
        let bestDot = -Infinity
        for (const next of options) {
          const dot = direction.dot((coordinates.get(next) as Vector3).clone().sub(q))
          if (dot > bestDot) { bestDot = dot; best = next }
        }
      }
      a = b
      b = best
      guard += 1
    }
    if (keys[keys.length - 1] === start) keys.pop()
    if (keys.length < 3) continue
    loops.push(keys.map((key) => coordinates.get(key) as Vector3))
  }
  return loops
}

/**
 * Split a walk that revisits vertices into simple loops. Extrusion triangulation
 * joins two nearby holes to the face boundary with a zero-width bridge, which
 * shows up as an out-and-back twice-visited vertex; earcut cannot triangulate
 * such a boundary.
 */
function splitLoop(points: Vector3[]): Vector3[][] {
  let stack: Vector3[] = []
  let positions = new Map<string, number>()
  const loops: Vector3[][] = []
  for (const point of points) {
    const key = keyOf(point)
    const seen = positions.get(key)
    if (seen !== undefined) {
      const loop = [...stack.slice(seen), point]
      if (loop.length >= 3) loops.push(loop)
      stack = stack.slice(0, seen)
      positions = new Map()
      stack.forEach((entry, index) => positions.set(keyOf(entry), index))
    }
    positions.set(key, stack.length)
    stack.push(point)
  }
  if (stack.length >= 3) loops.push(stack)
  return loops
}

/**
 * Cut a 90° countersink into every seat on one face. Returns null when the face
 * cannot be rebuilt (then the caller keeps the boolean path).
 */
export function seatHoleRims(
  geometry: BufferGeometry,
  seats: HoleSeat[],
  contours?: Partial<Record<'top' | 'bottom', Vector3[]>>,
): BufferGeometry | null {
  if (!seats.length) return null
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return null
  const size = box.getSize(new Vector3())
  const diagonal = size.length()
  if (!(diagonal > 0)) return null
  const position = geometry.getAttribute('position')
  if (!position) return null
  const index = geometry.getIndex()
  const slot = (entry: number) => (index ? index.getX(entry) : entry)
  const triangleCount = (index ? index.count : position.count) / 3

  const points: Vector3[] = []
  for (let entry = 0; entry < position.count; entry += 1) {
    points.push(new Vector3(position.getX(entry), position.getY(entry), position.getZ(entry)))
  }
  const triangles: number[][] = []
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    triangles.push([slot(triangle * 3), slot(triangle * 3 + 1), slot(triangle * 3 + 2)])
  }
  const planeEpsilon = Math.max(1e-5, diagonal * 1e-5)
  const output: number[] = []
  const push = (point: Vector3) => { output.push(point.x, point.y, point.z) }
  const faceTriangles = new Set<number>()
  const moved = new Map<string, Vector3>()
  const consumedWall = new Set<number>()
  const rebuiltPlanes: number[] = []
  const rimOwners = new Map<string, Set<string>>()
  const allEdges = detectEdges(geometry, 4000)
  // Two flat pockets deeper than the wall would meet inside it: their floors
  // cannot both exist, so the pair is cut as one through pocket — exactly the
  // depth the user typed, with no ring left in the middle of the hole.
  const throughHoles = new Set<string>()
  const isThrough = (seat: HoleSeat): boolean => {
    if (seat.type !== 'counterbore') return false
    const partner = seats.find((other) => other.from !== seat.from
      && Math.hypot(other.x - seat.x, other.z - seat.z) <= Math.max(seat.radius, 0.5))
    return Boolean(partner) && seat.depth + (partner?.depth ?? 0) >= size.y - 1e-3
  }

  for (const side of ['top', 'bottom'] as const) {
    const sideSeats = seats.filter((seat) => seat.from === side)
    if (!sideSeats.length) continue
    const capY = side === 'top' ? box.max.y : box.min.y
    rebuiltPlanes.push(capY)
    const sign = side === 'top' ? 1 : -1
    const onCap = (point: Vector3) => Math.abs(point.y - capY) <= planeEpsilon
    const patch: number[][] = []
    for (let triangle = 0; triangle < triangles.length; triangle += 1) {
      const tri = triangles[triangle]
      if (!tri.every((vertex) => onCap(points[vertex]))) continue
      const a = points[tri[0]]
      const b = points[tri[1]]
      const c = points[tri[2]]
      const normal = b.clone().sub(a).cross(c.clone().sub(a))
      if (normal.lengthSq() < 1e-14) continue
      if (normal.normalize().y * sign < 0.9) continue
      patch.push(tri)
      faceTriangles.add(triangle)
    }
    if (patch.length < 2) return null

    // The outer contour comes from the triangle patch. Extrusion triangulation
    // (and a boolean fillet) can join two holes to the boundary with a
    // zero-width bridge; splitLoop untangles those walks into simple polygons.
    const simple = patchLoops(patch, points).flatMap((loop) => splitLoop(loop))
      .map((loop) => ({ points: loop, area: signedArea(loop) }))
    let outer = simple.length
      ? [...simple].sort((left, right) => Math.abs(right.area) - Math.abs(left.area))[0]
      : null
    if (outer && Math.abs(outer.area) < 1e-4) outer = null
    // When the face boundary was rounded by an edge feature, the caller knows
    // where it has to be (the base outline offset by the fillet size). Snap that
    // contour to real vertices of the rounded face, so the new cap joins the
    // fillet band exactly instead of leaving a ring of cracks.
    const supplied = contours?.[side]
    if (supplied && supplied.length >= 8) {
      const onPlane = points.filter((point) => onCap(point))
      const snapped: Vector3[] = []
      let valid = true
      for (const point of supplied) {
        let best: Vector3 | null = null
        let bestDistance = Infinity
        for (const candidate of onPlane) {
          const distance = candidate.distanceToSquared(point)
          if (distance < bestDistance) { bestDistance = distance; best = candidate }
        }
        if (!best || bestDistance > 1) { valid = false; break }
        snapped.push(best)
      }
      if (valid) {
        const unique: Vector3[] = []
        for (const point of snapped) if (!unique.some((entry) => keyOf(entry) === keyOf(point))) unique.push(point)
        if (unique.length >= 8) outer = { points: unique, area: signedArea(unique) }
      }
    }

    if (!outer) return null

    // The bore rim of every seat: the face vertices on its circle, ordered by
    // angle so the cone band and the widened cap rim share their stations.
    const detectedRims = allEdges
      .filter((rim) => rim.points.length >= 8 && rim.points.every((point) => onCap(point)))
      .map((rim) => {
        const centre = rim.points.reduce((sum, point) => sum.add(point), new Vector3()).multiplyScalar(1 / rim.points.length)
        const radius = rim.points.reduce((sum, point) => sum + Math.hypot(point.x - centre.x, point.z - centre.z), 0) / rim.points.length
        return { points: rim.points, centre, radius }
      })
      .filter((rim) => rim.radius > planeEpsilon && rim.radius < Math.min(size.x, size.z) * 0.45)
    const rimLoops: Vector3[][] = []
    // Match each requested seat to the rim that lies on its circle, then
    // re-centre the seat on the rim's own fitted circle: the widened ring and
    // the bore ring must share one axis or the band leaves a sector open. A
    // detected mouth can be a little off (extrusion triangulation), which is
    // why centre-only matching missed holes on a sketch part.
    const matchedSeats: HoleSeat[] = []
    const available = [...detectedRims]
    for (const seat of sideSeats) {
      let best = -1
      let bestDistance = Infinity
      for (let index = 0; index < available.length; index += 1) {
        for (const point of available[index].points) {
          const distance = Math.abs(Math.hypot(point.x - seat.x, point.z - seat.z) - seat.radius)
          if (distance < bestDistance) { bestDistance = distance; best = index }
        }
      }
      // One rim can only serve one seat: two holes claiming the same ring left
      // the other bore open and tore the face.
      if (best < 0 || bestDistance > Math.max(seat.radius * 0.25, 1)) return null
      const rim = available.splice(best, 1)[0]
      const points = rim.points
      if (points.length < 8) return null
      const centre = points.reduce((sum, point) => sum.add(point), new Vector3()).multiplyScalar(1 / points.length)
      const radius = points.reduce((sum, point) => sum + Math.hypot(point.x - centre.x, point.z - centre.z), 0) / points.length
      if (!(radius > 1e-4)) return null
      rimLoops.push(points)
      matchedSeats.push({ ...seat, x: centre.x, z: centre.z, radius })
    }
    for (let index = 0; index < matchedSeats.length; index += 1) {
      const seat = matchedSeats[index]
      const holeKey = `${Math.round(seat.x * 100)}:${Math.round(seat.z * 100)}`
      for (const point of rimLoops[index]) {
        const key = keyOf(point)
        const owners = rimOwners.get(key) ?? new Set<string>()
        owners.add(holeKey)
        rimOwners.set(key, owners)
      }
    }

    // The visible mouth is a true circle. A sketch bore can be coarse or a
    // little wavy (a mirrored circle becomes a polyline), and scaling those
    // points produced the polygonal seats users saw. The band zips the perfect
    // circle to the existing wall ring, so the outer edge is round and the wall
    // keeps its own vertices.
    const circleStations = 96
    const widened = matchedSeats.map((seat) => Array.from({ length: circleStations }, (_, index) => {
      const angle = (index / circleStations) * Math.PI * 2
      return new Vector3(seat.x + Math.cos(angle) * seat.headRadius, capY, seat.z + Math.sin(angle) * seat.headRadius)
    }))
    const angleOf = (point: Vector3, seat: HoleSeat) => {
      const angle = Math.atan2(point.z - seat.z, point.x - seat.x)
      return angle < 0 ? angle + Math.PI * 2 : angle
    }

    // Other face holes (without a seat) keep their original rim. They come from
    // the detected rims, not from the face boundary: the extrusion triangulation
    // can join two nearby holes with a zero-width slit, and earcut cannot
    // triangulate a boundary that touches itself.
    const holes: Vector3[][] = []
    for (const rim of detectedRims) {
      const isSeat = sideSeats.some((seat) => (
        Math.hypot(rim.centre.x - seat.x, rim.centre.z - seat.z) <= Math.max(seat.radius * 0.15, 0.5)
        && Math.abs(rim.radius - seat.radius) <= Math.max(seat.radius * 0.1, 0.5)
      ))
      if (!isSeat) holes.push(rim.points)
    }
    for (const rim of widened) holes.push(rim)

    let faces: number[][]
    try {
      faces = ShapeUtils.triangulateShape(
        outer.points.map((point) => new Vector2(point.x, point.z)),
        holes.map((hole) => hole.map((point) => new Vector2(point.x, point.z))),
      ) as number[][]
    } catch {
      return null
    }
    if (!faces.length) return null

    const combined: Vector3[] = [...outer.points, ...holes.flat()]
    const target = new Vector3(0, sign, 0)
    for (const face of faces) {
      const a = combined[face[0]]
      const b = combined[face[1]]
      const c = combined[face[2]]
      if (!a || !b || !c) continue
      const normal = b.clone().sub(a).cross(c.clone().sub(a))
      if (normal.dot(target) < 0) {
        push(a); push(c); push(b)
      } else {
        push(a); push(b); push(c)
      }
    }

    // The bore wall follows the seat down. Every rim vertex is a real mesh
    // vertex, so the wall triangles stay attached when they are rewritten below.
    rimLoops.forEach((rim, seatIndex) => {
      const seat = matchedSeats[seatIndex]
      if (isThrough(seat)) return
      for (const point of rim) {
        moved.set(keyOf(point), new Vector3(point.x, capY - sign * seat.depth, point.z))
      }
    })

    // Cone band (countersink) or cylinder + flat floor (counterbore) between the
    // perfect circle at the face and the bore ring, zipped in angular order.
    rimLoops.forEach((rim, seatIndex) => {
      const seat = matchedSeats[seatIndex]
      const through = isThrough(seat)
      if (through) throughHoles.add(`${Math.round(seat.x * 100)}:${Math.round(seat.z * 100)}`)
      const depth = through ? size.y : seat.depth
      const top = widened[seatIndex]
      const bottom = rim
        .map((point) => ({ point: new Vector3(point.x, capY - sign * depth, point.z), angle: angleOf(point, seat) }))
        .sort((left, right) => left.angle - right.angle)
      const zip = (upper: Vector3[], lower: Vector3[], hint: 'cone' | 'wall' | 'floor', lowerAngles?: number[]) => {
        const topCount = upper.length
        const bottomCount = lower.length
        const topAt = (index: number) => upper[index % topCount]
        const bottomAt = (index: number) => lower[index % bottomCount]
        const triangles: Array<[Vector3, Vector3, Vector3]> = []
        let ti = 0
        let bi = 0
        let previousTop = topAt(0)
        let previousBottom = bottomAt(0)
        while (ti < topCount || bi < bottomCount) {
          const nextTopAngle = ti < topCount ? (ti / topCount) * Math.PI * 2 : Infinity
          const nextBottomAngle = bi < bottomCount
            ? (lowerAngles ? lowerAngles[bi] : (bi / bottomCount) * Math.PI * 2)
            : Infinity
          if (nextTopAngle <= nextBottomAngle) {
            const next = topAt(ti + 1)
            triangles.push([previousTop, next, previousBottom])
            previousTop = next
            ti += 1
          } else {
            const next = bottomAt(bi + 1)
            triangles.push([previousTop, next, previousBottom])
            previousBottom = next
            bi += 1
          }
        }
        if (!triangles.length) return
        const [a0, b0, c0] = triangles[0]
        const normal = b0.clone().sub(a0).cross(c0.clone().sub(a0))
        const radial = new Vector3(a0.x - seat.x, 0, a0.z - seat.z)
        if (radial.lengthSq() > 1e-12) radial.normalize()
        const up = new Vector3(0, sign, 0)
        const inward = radial.multiplyScalar(-1)
        const expected = hint === 'cone' ? inward.clone().add(up) : hint === 'wall' ? inward.clone() : up.clone()
        const flip = normal.dot(expected) < 0
        for (const [a, b, c] of triangles) {
          if (flip) {
            push(a); push(c); push(b)
          } else {
            push(a); push(b); push(c)
          }
        }
      }
      const counterbore = seat.type === 'counterbore'
      if (!counterbore) {
        zip(top, bottom.map((entry) => entry.point), 'cone', bottom.map((entry) => entry.angle))
        return
      }
      const headBottom = top.map((point) => new Vector3(point.x, capY - sign * depth, point.z))
      zip(top, headBottom, 'wall')
      // The floor is a flat annulus from the head circle down to the bore ring.
      // A pocket that runs into the one on the other face has no floor at all.
      if (!through) zip(headBottom, bottom.map((entry) => entry.point), 'floor', bottom.map((entry) => entry.angle))
    })
  }

  // A sketch can join two nearby holes with a zero-width bridge: the extrusion
  // then contains a thin internal fin whose triangles touch both rims. It sits
  // inside solid material and breaks the boolean around those two holes, so it
  // is removed; the two bores are separate walls and stay closed on their own.
  for (let triangle = 0; triangle < triangles.length; triangle += 1) {
    if (faceTriangles.has(triangle)) continue
    const owners = new Set<string>()
    for (const vertex of triangles[triangle]) {
      const set = rimOwners.get(keyOf(points[vertex]))
      if (set) for (const owner of set) owners.add(owner)
    }
    if (owners.size >= 2) consumedWall.add(triangle)
    // A pocket that runs through from both faces leaves the old bore wall
    // hanging inside the hole: it has to go, or a ring stays in the middle.
    if (owners.size === 1) {
      const [owner] = owners
      if (throughHoles.has(owner)) consumedWall.add(triangle)
    }
    // A rebuilt face replaces its whole cap. Any original triangle that lies
    // flat in that cap plane is a duplicate of the seam: the extruder writes a
    // zero-width bridge twice, once facing up (rebuild drops it) and once
    // facing down (the face filter skips it). That downward twin is invisible
    // until an edge fillet moves the outer rim, then it swings across the hole
    // mouth and caps the countersink — the lone notch users saw on two holes.
    if (rebuiltPlanes.some((plane) => triangles[triangle].every((vertex) => Math.abs(points[vertex].y - plane) <= planeEpsilon))) {
      consumedWall.add(triangle)
    }
  }

  if (!faceTriangles.size) return null
  for (let triangle = 0; triangle < triangles.length; triangle += 1) {
    if (faceTriangles.has(triangle) || consumedWall.has(triangle)) continue
    for (const vertex of triangles[triangle]) {
      const point = points[vertex]
      const replacement = moved.get(keyOf(point))
      push(replacement ?? point)
    }
  }

  if (!output.length) return null
  const result = new BufferGeometry()
  result.setAttribute('position', new Float32BufferAttribute(output, 3))
  result.computeVertexNormals()
  result.computeBoundingBox()
  result.computeBoundingSphere()
  return result
}

/**
 * Keep a requested countersink inside the material.
 *
 * A 90° countersink is a cone at 45°, so its depth is the radius difference. On
 * a 10 mm plate a 9 mm head radius means a 5 mm deep cone on *each* face: the
 * two cones meet in the middle, the rebuilt face folds into itself and the part
 * comes out with craters. Two neighbouring cones must not cross either. The
 * requested radius is therefore trimmed to the deepest cone the wall and the
 * hole spacing allow (45 % of the wall per face, circles touching at most at
 * half the centre distance), and a mouth that is already at least that wide is
 * dropped — a second Apply must not grow a seat by 1.3× every time.
 */
export function clampSeatRequests(seats: HoleSeat[], thickness: number): HoleSeat[] {
  if (!seats.length) return seats
  return seats.map((seat, index) => {
    let nearest = Infinity
    seats.forEach((other, otherIndex) => {
      if (otherIndex === index || other.from !== seat.from) return
      nearest = Math.min(nearest, Math.hypot(other.x - seat.x, other.z - seat.z))
    })
    // Two seats can touch at half the centre distance, never cross it.
    const spacingLimit = Number.isFinite(nearest) ? Math.max(0.1, nearest / 2 - 0.2) : Infinity
    if (seat.type === 'counterbore') {
      // A flat pocket keeps its depth; only its radius can overlap a neighbour.
      // One face only must leave a little material under the floor; a pair on
      // both faces may meet, and the builder turns that into one through pocket.
      const opposite = seats.some((other, otherIndex) => otherIndex !== index
        && other.from !== seat.from
        && Math.hypot(other.x - seat.x, other.z - seat.z) <= Math.max(seat.radius, 0.5))
      const headRadius = Math.min(seat.headRadius, spacingLimit)
      const depth = opposite || !(thickness > 0.4) ? seat.depth : Math.min(seat.depth, thickness - 0.2)
      if (headRadius <= seat.radius + 0.05 || depth <= 0.02) return { ...seat, headRadius: seat.radius, depth: 0 }
      return { ...seat, headRadius, depth }
    }
    // A 90° countersink is a 45° cone: its depth is the radius difference, and
    // two of them must never meet inside the wall.
    const maxDepth = thickness > 0.2 ? Math.max(0.1, thickness * 0.45) : Infinity
    let depth = Math.min(seat.depth, maxDepth)
    if (Number.isFinite(nearest)) depth = Math.min(depth, Math.max(0.1, nearest / 2 - 0.2 - seat.radius))
    if (seat.headRadius <= seat.radius + 0.05) depth = 0
    return { ...seat, depth, headRadius: seat.radius + Math.max(0, depth) }
  }).filter((seat) => seat.depth > 0.02)
}

/**
 * Seats whose cone is missing from the finished solid: an edge boolean can leave
 * a stray triangle across a mouth. The caller re-cuts only those mouths.
 */
export function cappedSeats(geometry: BufferGeometry, seats: HoleSeat[]): HoleSeat[] {
  if (!seats.length) return []
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box) return []
  const eps = Math.max(1e-5, box.getSize(new Vector3()).length() * 1e-4)
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
  const capped: HoleSeat[] = []
  for (const seat of seats) {
    const capY = seat.from === 'top' ? box.max.y : box.min.y
    const sign = seat.from === 'top' ? 1 : -1
    const probe = seat.radius + (seat.headRadius - seat.radius) * 0.5
    let covered = 0
    let samples = 0
    for (let step = 0; step < 8; step += 1) {
      const angle = (step / 8) * Math.PI * 2 + 0.4
      const ray = new Raycaster(
        new Vector3(seat.x + Math.cos(angle) * probe, capY + sign * 50, seat.z + Math.sin(angle) * probe),
        new Vector3(0, -sign, 0),
      )
      const hit = ray.intersectObject(mesh, false)[0]
      if (!hit) continue
      samples += 1
      if (Math.abs(hit.point.y - capY) <= eps) covered += 1
    }
    if (covered >= 1) capped.push(seat)
  }
  mesh.geometry.dispose()
  return capped
}

