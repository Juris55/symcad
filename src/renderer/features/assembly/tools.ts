import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three'

/**
 * Assembly tools taken from the SolidWorks trick videos: mirror components,
 * magnetic mates, flexible components, subassemblies and Alt hidden components.
 * Geometry maths lives here so it can be tested without the UI.
 */
export type AssemblyAxis = 'x' | 'y' | 'z'
export type Vec3 = [number, number, number]

export interface AssemblySubassembly {
  id: string
  name: string
  /** Parent subassembly id for nested subassemblies; absent at the top level. */
  parentId?: string
}

export interface AssemblyInfo {
  subassembly?: AssemblySubassembly
  flexible?: boolean
  magnetic?: { targetId: string; axis: AssemblyAxis }
}

/** The part of a mesh the assembly maths needs. */
export interface AssemblyPart {
  id: string
  visible: boolean
  position: Vec3
  rotation: Vec3
  scale: Vec3
  geometry: { boundingBox: Box3 | null; computeBoundingBox(): void }
}

const AXIS_INDEX: Record<AssemblyAxis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 }
const AXES: AssemblyAxis[] = ['x', 'y', 'z']

/** World-space bounding box of a placed part. */
export function worldBox(part: AssemblyPart): { min: Vec3; max: Vec3 } {
  if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
  const box = new Box3().copy(part.geometry.boundingBox ?? new Box3())
  const rot = part.rotation.map((degrees) => (degrees * Math.PI) / 180)
  const matrix = new Matrix4().compose(
    new Vector3(...part.position),
    new Quaternion().setFromEuler(new Euler(rot[0], rot[1], rot[2], 'XYZ')),
    new Vector3(...part.scale),
  )
  box.applyMatrix4(matrix)
  return {
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z],
  }
}

const boxCenter = (box: { min: Vec3; max: Vec3 }): Vec3 => [
  (box.min[0] + box.max[0]) / 2,
  (box.min[1] + box.max[1]) / 2,
  (box.min[2] + box.max[2]) / 2,
]

/**
 * Reflecting a component across the plane through the origin: position and
 * scale flip on the plane axis, rotations flip on the other two axes.
 */
export function mirrorTransform(
  part: Pick<AssemblyPart, 'position' | 'rotation' | 'scale'>,
  axis: AssemblyAxis,
): { position: Vec3; rotation: Vec3; scale: Vec3 } {
  const index = AXIS_INDEX[axis]
  const reflect = (values: Vec3): Vec3 => values.map((value, i) => (i === index ? -value : value)) as Vec3
  return {
    position: reflect(part.position),
    scale: reflect(part.scale),
    rotation: part.rotation.map((value, i) => (i === index ? value : -value)) as Vec3,
  }
}

/**
 * Magnetic mate: snap a component to the nearest visible component so the two
 * touch along the axis where they are farthest apart, and line up their
 * centres on the other two axes.
 */
export function magneticSnap(
  part: AssemblyPart,
  candidates: AssemblyPart[],
): { targetId: string; axis: AssemblyAxis; position: Vec3 } | null {
  const own = worldBox(part)
  const ownCenter = boxCenter(own)
  let best: { target: AssemblyPart; box: { min: Vec3; max: Vec3 }; center: Vec3; distance: number } | null = null
  for (const candidate of candidates) {
    if (!candidate.visible || candidate.id === part.id) continue
    const box = worldBox(candidate)
    const center = boxCenter(box)
    const distance = Math.hypot(center[0] - ownCenter[0], center[1] - ownCenter[1], center[2] - ownCenter[2])
    if (!best || distance < best.distance) best = { target: candidate, box, center, distance }
  }
  if (!best) return null
  const axis = AXES.reduce((chosen, current) => (
    Math.abs(ownCenter[AXIS_INDEX[current]] - best!.center[AXIS_INDEX[current]])
      > Math.abs(ownCenter[AXIS_INDEX[chosen]] - best!.center[AXIS_INDEX[chosen]])
      ? current
      : chosen
  ), 'x' as AssemblyAxis)
  const index = AXIS_INDEX[axis]
  const side = ownCenter[index] - best.center[index] >= 0 ? 1 : -1
  const position = [...part.position] as Vec3
  for (let i = 0; i < 3; i += 1) {
    position[i] += i === index
      ? (side > 0 ? best.box.max[i] - own.min[i] : best.box.min[i] - own.max[i])
      : best.center[i] - ownCenter[i]
  }
  return { targetId: best.target.id, axis, position }
}

/** Remove one subassembly link but keep the other assembly flags. */
export function withoutSubassembly(info: AssemblyInfo | undefined): AssemblyInfo | undefined {
  if (!info) return undefined
  const next: AssemblyInfo = { ...info }
  delete next.subassembly
  return Object.keys(next).length ? next : undefined
}
