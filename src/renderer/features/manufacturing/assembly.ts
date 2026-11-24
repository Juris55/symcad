import { Box3, Euler, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three'

/**
 * Assembly-level tools: a rolled-up bill of materials, an exploded view and an
 * interference check.
 *
 * A shop does not order one bracket — it orders the summed quantity of every
 * sub-assembly, with the mass that follows the material. The interference test
 * uses oriented bounding boxes (15-axis SAT), which catches the real assembly
 * mistakes (a boss inside a plate, two flanges sharing space) without meshing
 * every pair of triangles.
 */
export interface AssemblyItem {
  id: string
  name: string
  material: string
  quantity: number
  /** Mass of one unit, kg. */
  massKg: number
  children?: AssemblyItem[]
}

export interface BomLine {
  position: number
  level: number
  id: string
  name: string
  material: string
  quantity: number
  massKg: number
  totalMass: number
}

/** Flatten the tree, multiplying quantities and masses down each branch. */
export function rollupBom(items: AssemblyItem[], level = 0, factor = 1, out: BomLine[] = []): BomLine[] {
  for (const item of items) {
    const quantity = Math.max(0, Math.round(item.quantity)) * factor
    const isAssembly = Boolean(item.children?.length)
    out.push({
      position: out.length + 1,
      level,
      id: item.id,
      name: item.name,
      material: item.material,
      quantity,
      massKg: item.massKg,
      totalMass: Math.round(item.massKg * quantity * 1000) / 1000,
    })
    if (isAssembly) rollupBom(item.children!, level + 1, quantity, out)
  }
  return out
}

export function bomTotals(lines: BomLine[]): { mass: number; positions: number; quantity: number } {
  const leaves = lines.filter((line) => !lines.some((other) => other.level > line.level && other.position > line.position))
  const mass = leaves.reduce((sum, line) => sum + line.totalMass, 0)
  return { mass: Math.round(mass * 1000) / 1000, positions: lines.length, quantity: leaves.reduce((sum, line) => sum + line.quantity, 0) }
}

export interface ExplodeInput {
  id: string
  position: [number, number, number]
  /** Optional direction; otherwise the part pushes away from the assembly centre. */
  direction?: [number, number, number]
}

/** Offsets for the exploded view, in scene units. */
export function explodedOffsets(parts: ExplodeInput[], distance: number): Array<{ id: string; offset: [number, number, number] }> {
  if (!parts.length) return []
  const centre = parts.reduce(
    (sum, part) => [sum[0] + part.position[0], sum[1] + part.position[1], sum[2] + part.position[2]],
    [0, 0, 0],
  ).map((value) => value / parts.length)
  return parts.map((part) => {
    const direction = part.direction
      ?? [part.position[0] - centre[0], part.position[1] - centre[1], part.position[2] - centre[2]]
    const magnitude = Math.hypot(direction[0], direction[1], direction[2])
    const unit = magnitude < 1e-6 ? [0, 1, 0] : [direction[0] / magnitude, direction[1] / magnitude, direction[2] / magnitude]
    return { id: part.id, offset: [unit[0] * distance, unit[1] * distance, unit[2] * distance] as [number, number, number] }
  })
}

export interface Obb {
  id: string
  name: string
  centre: Vector3
  half: Vector3
  axes: [Vector3, Vector3, Vector3]
}

/** Oriented bounding box of one body in world space. */
export function obbOf(
  id: string,
  name: string,
  geometry: BufferGeometry,
  position: [number, number, number],
  rotation: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
): Obb | null {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox ?? new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1))
  if (!Number.isFinite(box.min.x) || !Number.isFinite(box.max.x)) return null
  const localCentre = box.getCenter(new Vector3())
  const quaternion = new Quaternion().setFromEuler(new Euler(
    (rotation[0] * Math.PI) / 180, (rotation[1] * Math.PI) / 180, (rotation[2] * Math.PI) / 180,
  ))
  const matrix = new Matrix4().compose(new Vector3(...position), quaternion, new Vector3(...scale))
  const centre = localCentre.clone().applyMatrix4(matrix)
  const size = box.getSize(new Vector3())
  const half = new Vector3(
    Math.max(0.01, (size.x * Math.abs(scale[0])) / 2),
    Math.max(0.01, (size.y * Math.abs(scale[1])) / 2),
    Math.max(0.01, (size.z * Math.abs(scale[2])) / 2),
  )
  const axes: [Vector3, Vector3, Vector3] = [
    new Vector3(1, 0, 0).applyQuaternion(quaternion),
    new Vector3(0, 1, 0).applyQuaternion(quaternion),
    new Vector3(0, 0, 1).applyQuaternion(quaternion),
  ]
  return { id, name, centre, half, axes }
}

function radiusOn(obb: Obb, axis: Vector3): number {
  return obb.half.x * Math.abs(obb.axes[0].dot(axis))
    + obb.half.y * Math.abs(obb.axes[1].dot(axis))
    + obb.half.z * Math.abs(obb.axes[2].dot(axis))
}

/** Separating-axis test; returns the penetration depth or 0 when apart. */
export function obbOverlap(first: Obb, second: Obb): number {
  const delta = second.centre.clone().sub(first.centre)
  const axes: Vector3[] = [...first.axes, ...second.axes]
  for (const a of first.axes) {
    for (const b of second.axes) {
      const axis = new Vector3().crossVectors(a, b)
      if (axis.lengthSq() > 1e-8) axes.push(axis.normalize())
    }
  }
  let depth = Infinity
  for (const axis of axes) {
    const distance = Math.abs(delta.dot(axis))
    const overlap = radiusOn(first, axis) + radiusOn(second, axis) - distance
    if (overlap <= 0) return 0
    depth = Math.min(depth, overlap)
  }
  return Number.isFinite(depth) ? depth : 0
}

export interface InterferencePair { a: string; b: string; aName: string; bName: string; depth: number }

export function interferencePairs(boxes: Obb[]): InterferencePair[] {
  const pairs: InterferencePair[] = []
  for (let first = 0; first < boxes.length; first += 1) {
    for (let second = first + 1; second < boxes.length; second += 1) {
      const depth = obbOverlap(boxes[first], boxes[second])
      if (depth > 0.01) {
        pairs.push({
          a: boxes[first].id, b: boxes[second].id,
          aName: boxes[first].name, bName: boxes[second].name,
          depth: Math.round(depth * 1000) / 1000,
        })
      }
    }
  }
  return pairs.sort((first, second) => second.depth - first.depth)
}
