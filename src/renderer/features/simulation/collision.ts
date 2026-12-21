import { Box3, BufferGeometry, DoubleSide, Euler, Line3, Matrix4, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'

/**
 * Triangle-mesh interference check for rigid assembly bodies.
 *
 * An oriented bounding box (OBB) is used only as a fast broad phase. Inside
 * overlapping boxes the real triangles are tested with two BVHs, nested bodies
 * are found with a point-in-mesh test and clearance comes from the closest
 * triangle pair. Penetration depth is an estimate from mesh samples (vertices
 * and triangle centres) that lie inside the other body.
 */
export const MM_PER_SCENE = 25
const SAMPLE_BUDGET = 64
const MAX_SAMPLES = SAMPLE_BUDGET * 2
const INSIDE_DIRECTIONS = [
  new Vector3(1, 0.371, 0.529).normalize(),
  new Vector3(-0.293, 1, 0.611).normalize(),
  new Vector3(0.419, -0.337, 1).normalize(),
]

export interface ShapePose {
  position: [number, number, number]
  rotation: [number, number, number]
}

export interface Obb {
  center: Vector3
  axes: [Vector3, Vector3, Vector3]
  half: [number, number, number]
}

export interface BodyShape {
  /** Geometry copy with the body scale baked in and a BVH attached as `boundsTree`. */
  geometry: BufferGeometry
  bvh: MeshBVH
  box: Box3
  samples: Vector3[]
}

export interface PreparedBody {
  shape: BodyShape
  pose: ShapePose
  obb: Obb
}

export interface PairContact {
  colliding: boolean
  penetrationMm: number
  clearanceMm: number
}

type BvhGeometry = BufferGeometry & { boundsTree?: MeshBVH }
type TriangleTest = (other: unknown, target?: Line3, suppressLog?: boolean) => boolean

const radians = (value: number) => (value * Math.PI) / 180

function rotationMatrix(rotation: [number, number, number]): Matrix4 {
  return new Matrix4().makeRotationFromEuler(new Euler(
    radians(rotation[0]), radians(rotation[1]), radians(rotation[2]), 'XYZ',
  ))
}

function poseMatrix(pose: ShapePose): Matrix4 {
  return rotationMatrix(pose.rotation).setPosition(pose.position[0], pose.position[1], pose.position[2])
}

/** Bake scale into a geometry copy and build a BVH and an interior sample cloud. */
export function prepareShape(geometry: BufferGeometry, scale?: [number, number, number]): BodyShape | null {
  const position = geometry.attributes.position
  if (!position || position.count < 3) return null
  const copy = geometry.clone()
  const [sx, sy, sz] = scale ?? [1, 1, 1]
  if (sx !== 1 || sy !== 1 || sz !== 1) copy.scale(sx, sy, sz)
  copy.computeBoundingBox()
  const box = copy.boundingBox?.clone() ?? new Box3()
  if (box.isEmpty()) return null
  const bvh = new MeshBVH(copy)
  ;(copy as BvhGeometry).boundsTree = bvh
  return { geometry: copy, bvh, box, samples: collectSamples(copy) }
}

function collectSamples(geometry: BufferGeometry): Vector3[] {
  const position = geometry.attributes.position
  const index = geometry.index
  const samples: Vector3[] = []
  const vertexStride = Math.max(1, Math.ceil(position.count / SAMPLE_BUDGET))
  for (let vertex = 0; vertex < position.count; vertex += vertexStride) {
    samples.push(new Vector3().fromBufferAttribute(position, vertex))
  }
  const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3)
  const triangleStride = Math.max(1, Math.ceil(triangleCount / SAMPLE_BUDGET))
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  for (let triangle = 0; triangle < triangleCount; triangle += triangleStride) {
    const offset = triangle * 3
    const i0 = index ? index.getX(offset) : offset
    const i1 = index ? index.getX(offset + 1) : offset + 1
    const i2 = index ? index.getX(offset + 2) : offset + 2
    a.fromBufferAttribute(position, i0)
    b.fromBufferAttribute(position, i1)
    c.fromBufferAttribute(position, i2)
    samples.push(a.clone().add(b).add(c).multiplyScalar(1 / 3))
    if (samples.length >= MAX_SAMPLES) break
  }
  return samples
}

export function createProbe(shape: BodyShape, pose: ShapePose): PreparedBody {
  const halfSize = shape.box.getSize(new Vector3()).multiplyScalar(0.5)
  const centerLocal = shape.box.getCenter(new Vector3())
  const rotation = rotationMatrix(pose.rotation)
  const axes: [Vector3, Vector3, Vector3] = [
    new Vector3(1, 0, 0).applyMatrix4(rotation).normalize(),
    new Vector3(0, 1, 0).applyMatrix4(rotation).normalize(),
    new Vector3(0, 0, 1).applyMatrix4(rotation).normalize(),
  ]
  const center = centerLocal.applyMatrix4(rotation).add(new Vector3(pose.position[0], pose.position[1], pose.position[2]))
  return {
    shape,
    pose,
    obb: { center, axes, half: [halfSize.x, halfSize.y, halfSize.z] },
  }
}

/** Separating-axis gap of the two OBBs in scene units: positive is clearance, negative is overlap. */
function obbGap(first: Obb, second: Obb): number {
  const delta = second.center.clone().sub(first.center)
  const axes: Vector3[] = [...first.axes, ...second.axes]
  for (const a of first.axes) {
    for (const b of second.axes) {
      const cross = new Vector3().crossVectors(a, b)
      if (cross.lengthSq() > 1e-8) axes.push(cross.normalize())
    }
  }
  let best = -Infinity
  for (const axis of axes) {
    const distance = Math.abs(axis.dot(delta))
    let radiusA = 0
    let radiusB = 0
    for (let index = 0; index < 3; index += 1) {
      radiusA += Math.abs(axis.dot(first.axes[index])) * first.half[index]
      radiusB += Math.abs(axis.dot(second.axes[index])) * second.half[index]
    }
    best = Math.max(best, distance - (radiusA + radiusB))
  }
  return best
}

export function obbGapMm(first: PreparedBody, second: PreparedBody): number {
  return obbGap(first.obb, second.obb) * MM_PER_SCENE
}

/** Ray-parity point-in-mesh test. A majority vote over three skew rays avoids edge hits. */
function pointInside(bvh: MeshBVH, point: Vector3): boolean {
  let votes = 0
  for (const direction of INSIDE_DIRECTIONS) {
    if (bvh.raycast(new Ray(point, direction), DoubleSide).length % 2 === 1) votes += 1
  }
  return votes >= 2
}

/** Closest mesh distance, or `maxClearanceMm` when the bodies are farther apart than that cap. */
function meshClearanceMm(
  first: PreparedBody,
  second: PreparedBody,
  matrixBToA: Matrix4,
  maxClearanceMm: number,
): number {
  if (maxClearanceMm <= 0) return 0
  const targetA = { point: new Vector3(), distance: 0, faceIndex: 0 }
  const targetB = { point: new Vector3(), distance: 0, faceIndex: 0 }
  const limit = Number.isFinite(maxClearanceMm) ? maxClearanceMm / MM_PER_SCENE : Infinity
  const hit = first.shape.bvh.closestPointToGeometry(second.shape.geometry, matrixBToA, targetA, targetB, 0, limit)
  if (!hit) return maxClearanceMm
  return Math.max(0, hit.distance * MM_PER_SCENE)
}

function penetrationDepthMm(
  first: PreparedBody,
  second: PreparedBody,
  matrixAToB: Matrix4,
  matrixBToA: Matrix4,
): number {
  let deepest = 0
  const local = new Vector3()
  const scan = (from: PreparedBody, to: PreparedBody, matrix: Matrix4) => {
    for (const point of from.shape.samples) {
      local.copy(point).applyMatrix4(matrix)
      if (!pointInside(to.shape.bvh, local)) continue
      const hit = to.shape.bvh.closestPointToPoint(local)
      if (hit) deepest = Math.max(deepest, hit.distance * MM_PER_SCENE)
    }
  }
  scan(first, second, matrixAToB)
  scan(second, first, matrixBToA)
  return deepest
}

/**
 * Check one body pair. `gapMm` is the OBB broad-phase result in millimetres;
 * callers pass it so the OBBs are not tested twice. `clearanceCapMm` bounds
 * the closest-distance search when a smaller clearance is already known.
 */
export function evaluatePair(
  first: PreparedBody,
  second: PreparedBody,
  toleranceMm: number,
  gapMm = obbGapMm(first, second),
  clearanceCapMm = Infinity,
): PairContact {
  const matrixA = poseMatrix(first.pose)
  const matrixB = poseMatrix(second.pose)
  const matrixBToA = matrixA.clone().invert().multiply(matrixB)

  if (gapMm > 0) {
    return { colliding: false, penetrationMm: 0, clearanceMm: meshClearanceMm(first, second, matrixBToA, clearanceCapMm) }
  }
  if (gapMm > -toleranceMm) {
    return { colliding: false, penetrationMm: 0, clearanceMm: 0 }
  }
  const matrixAToB = matrixBToA.clone().invert()

  // A sample inside the other body by more than the tolerance proves penetration.
  const surfaceHit = first.shape.bvh.intersectsGeometry(second.shape.geometry, matrixBToA)
  if (surfaceHit) {
    const depth = penetrationDepthMm(first, second, matrixAToB, matrixBToA)
    if (depth > toleranceMm) return { colliding: true, penetrationMm: depth, clearanceMm: 0 }

    // Thin crossings can miss every sample; probe just inside both surfaces at an intersection.
    const margin = Math.max(toleranceMm, 0.01) * 0.5 / MM_PER_SCENE
    const normal = new Vector3()
    const midpoint = new Vector3()
    const probe = new Vector3()
    const probeInB = new Vector3()
    const line = new Line3()
    let penetrating = false
    const insideBoth = (offset: number): boolean => {
      probe.copy(midpoint).addScaledVector(normal, offset)
      if (!pointInside(first.shape.bvh, probe)) return false
      probeInB.copy(probe).applyMatrix4(matrixAToB)
      return pointInside(second.shape.bvh, probeInB)
    }
    first.shape.bvh.bvhcast(second.shape.bvh, matrixBToA, {
      intersectsTriangles: (triangleA, triangleB) => {
        // The type definition omits the third argument that suppresses coplanar warnings.
        const test = triangleA.intersectsTriangle as TriangleTest
        if (!test.call(triangleA, triangleB, line, true)) return false
        triangleA.getNormal(normal)
        if (line.distance() > 1e-10) {
          line.getCenter(midpoint)
        } else {
          midpoint.copy(triangleA.a).add(triangleA.b).add(triangleA.c).multiplyScalar(1 / 3)
        }
        if (insideBoth(margin) || insideBoth(-margin)) {
          penetrating = true
          return true
        }
        return false
      },
    })
    if (penetrating) return { colliding: true, penetrationMm: Math.max(toleranceMm, depth), clearanceMm: 0 }
    return { colliding: false, penetrationMm: 0, clearanceMm: 0 }
  }

  // Surfaces do not cross, so for closed solids one point is enough to tell nesting from separation.
  const firstSample = first.shape.samples[0]
  const secondSample = second.shape.samples[0]
  const contained = Boolean(
    (firstSample && pointInside(second.shape.bvh, firstSample.clone().applyMatrix4(matrixAToB)))
    || (secondSample && pointInside(first.shape.bvh, secondSample.clone().applyMatrix4(matrixBToA))),
  )
  if (contained) {
    return {
      colliding: true,
      penetrationMm: Math.max(toleranceMm, penetrationDepthMm(first, second, matrixAToB, matrixBToA)),
      clearanceMm: 0,
    }
  }
  return {
    colliding: false,
    penetrationMm: 0,
    clearanceMm: meshClearanceMm(first, second, matrixBToA, clearanceCapMm),
  }
}
