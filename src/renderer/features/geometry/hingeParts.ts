import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix4,
  Path,
  Shape,
} from 'three'

/**
 * Printable hinges.
 *
 * A hinge is two leaves joined by a row of knuckles on one axis, with a pin
 * through them. Everything is built from closed solids (extruded leaves with
 * real screw holes and cylinders for the knuckles), so the parts slice and
 * print as they stand, and a hinge can be lifted onto a box, a lid or a door
 * and united with it.
 *
 * The axis runs along X and the leaves lie in the XZ plane, so a hinge dropped
 * onto a box's top face is a horizontal (lid) hinge; turning the part 90° about
 * Z makes the same hinge vertical (door hinge).
 */
export type HingeType = 'butt' | 'piano' | 'barrel' | 'living' | 'pivot' | 'offset' | 'flag'

/** Every family, in the order the pickers show them. */
export const HINGE_TYPES: HingeType[] = ['butt', 'piano', 'barrel', 'living', 'pivot', 'offset', 'flag']

export interface HingeParams {
  /** Hinge length along the pin. */
  length: number
  /** How far each leaf reaches away from the pin. */
  plateWidth: number
  /** Leaf thickness. */
  thickness: number
  /** Outside diameter of the knuckles. */
  knuckleDiameter: number
  /** Number of knuckles along the pin. */
  knuckles: number
  /** Pin diameter; 0 leaves the knuckles open for a printed or steel pin. */
  pinDiameter: number
  /** Screw hole diameter in the leaves. */
  screwDiameter: number
  /** Screw holes per leaf. */
  screws: number
  /** Running clearance between knuckles. */
  gap: number
}

export const HINGE_DEFAULTS: HingeParams = {
  length: 40,
  plateWidth: 20,
  thickness: 3,
  knuckleDiameter: 8,
  knuckles: 3,
  pinDiameter: 3.6,
  screwDiameter: 3.4,
  screws: 2,
  gap: 0.4,
}

/** The knuckle count and layout each printed hinge family uses. */
const HINGE_RECIPE: Record<HingeType, { knuckles?: number; pin?: number; extra?: 'web' | 'crank' | 'handle' }> = {
  butt: {},
  piano: { knuckles: 12 },
  barrel: { knuckles: 2, pin: 5 },
  living: { knuckles: 0, extra: 'web' },
  pivot: { knuckles: 1, pin: 6 },
  offset: { extra: 'crank' },
  flag: { knuckles: 3, extra: 'handle' },
}

/** Extrude a 2D outline along Y (the leaves are cut out of a flat sheet). */
function extrudeAlongY(shape: Shape): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 24, steps: 1 })
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

/** Where a hinge sits relative to the pin: what a mount needs to line it up. */
export interface HingeLayout {
  /** Distance from the pin axis to the outer edge of a leaf. */
  reach: number
  /** Knuckle radius plus running clearance. */
  clearance: number
}

export function hingeLayout(params: Partial<HingeParams> = {}): HingeLayout {
  const p = { ...HINGE_DEFAULTS, ...params }
  const knuckleRadius = Math.max(0.8, p.knuckleDiameter / 2)
  const clearance = knuckleRadius * 0.9
  return { reach: clearance + Math.max(3, p.plateWidth), clearance }
}

/**
 * Screw-hole centres of both leaves, in hinge-local millimetres: the pin runs
 * along X at y = 0, z = 0 and the leaves reach out along ±Z.
 */
export function hingeScrewCentres(params: Partial<HingeParams> = {}): Array<{ x: number; z: number }> {
  const p = { ...HINGE_DEFAULTS, ...params }
  const { clearance } = hingeLayout(p)
  const plateWidth = Math.max(3, p.plateWidth)
  const length = Math.max(6, p.length)
  const screws = Math.max(0, Math.round(p.screws))
  const near = leafHoles(length, clearance, clearance + plateWidth, screws, p.screwDiameter)
  const far = leafHoles(length, -(clearance + plateWidth), -clearance, screws, p.screwDiameter)
  return [...near, ...far]
}

/** Screw-hole centres of one leaf, shared by the builder and the mount marks. */
function leafHoles(length: number, from: number, to: number, screws: number, screwDiameter: number): Array<{ x: number; z: number }> {
  if (screws <= 0) return []
  const half = length / 2
  const radius = Math.max(0.2, screwDiameter / 2)
  const inset = Math.min(Math.max(radius * 2.5, 4), (to - from) / 2)
  const centreZ = (from + to) / 2
  return Array.from({ length: screws }, (_, index) => ({
    x: screws === 1 ? 0 : -half + inset + ((2 * (half - inset)) * index) / (screws - 1),
    z: centreZ,
  }))
}

/** One leaf: a plate in XZ with real screw holes, `thickness` tall. */
function leaf(
  length: number,
  from: number,
  to: number,
  thickness: number,
  screws: number,
  screwDiameter: number,
): BufferGeometry {
  const half = length / 2
  const shape = new Shape()
  shape.moveTo(-half, from)
  shape.lineTo(half, from)
  shape.lineTo(half, to)
  shape.lineTo(-half, to)
  shape.closePath()
  const radius = Math.max(0.2, screwDiameter / 2)
  for (const hole of leafHoles(length, from, to, screws, screwDiameter)) {
    const path = new Path()
    path.absarc(hole.x, hole.z, radius, 0, Math.PI * 2, true)
    shape.holes.push(path)
  }
  const geometry = extrudeAlongY(shape)
  // The extrusion is one unit tall and sits on y = 0; stretch it to the leaf
  // thickness so the caller can drop it onto the pin plane.
  geometry.scale(1, thickness, 1)
  return geometry
}

/**
 * Build one printable hinge. Every type shares the same leaves and screws, so a
 * part that accepts one accepts the others; only the joint changes.
 */
export function buildHinge(params: Partial<HingeParams> = {}, type: HingeType = 'butt'): BufferGeometry {
  const p = { ...HINGE_DEFAULTS, ...params }
  const recipe = HINGE_RECIPE[type] ?? {}
  const length = Math.max(6, p.length)
  const plateWidth = Math.max(3, p.plateWidth)
  const thickness = Math.max(0.8, p.thickness)
  const knuckleRadius = Math.max(0.8, p.knuckleDiameter / 2)
  const knuckleCount = Math.max(0, Math.round(recipe.knuckles ?? p.knuckles))
  const pinDiameter = Math.max(0, recipe.pin ?? p.pinDiameter)
  const gap = Math.max(0.1, p.gap)
  const clearance = knuckleRadius * 0.9
  // 0 screws is a legitimate choice: a hinge that is glued, welded or screwed
  // through the leaf with self-tapping screws needs no printed holes at all.
  const screwCount = Math.max(0, Math.round(p.screws))
  const parts: BufferGeometry[] = []

  const crank = recipe.extra === 'crank' ? knuckleRadius * 1.6 : 0
  // Two leaves, one on each side of the pin, lying in the XZ plane below it.
  const near = leaf(length, clearance, clearance + plateWidth, thickness, screwCount, p.screwDiameter)
  near.translate(0, -thickness, 0)
  parts.push(near)
  const far = leaf(length, -(clearance + plateWidth), -clearance, thickness, screwCount, p.screwDiameter)
  far.translate(0, -thickness + crank, 0)
  parts.push(far)

  if (recipe.extra === 'web') {
    // Living hinge: a thin flexible web joins the two leaves on the pin axis.
    const web = leaf(length, -clearance, clearance, Math.max(0.4, thickness * 0.35), 0, p.screwDiameter)
    web.translate(0, -thickness * 0.55, 0)
    parts.push(web)
  }

  if (knuckleCount > 0) {
    const run = length / knuckleCount
    for (let index = 0; index < knuckleCount; index += 1) {
      const knuckle = new CylinderGeometry(knuckleRadius, knuckleRadius, Math.max(0.6, run - gap), 24, 1, false)
      knuckle.rotateZ(Math.PI / 2)
      knuckle.translate(-length / 2 + run * (index + 0.5), 0, 0)
      parts.push(knuckle)
    }
  }

  if (pinDiameter > 0.05 && knuckleCount > 0) {
    const pin = new CylinderGeometry(pinDiameter / 2, pinDiameter / 2, length + gap * 4, 20)
    pin.rotateZ(Math.PI / 2)
    parts.push(pin)
    if (recipe.extra === 'handle') {
      // A removable flag: the pin ends in a small bent tab.
      const tab = new CylinderGeometry(pinDiameter * 0.45, pinDiameter * 0.45, pinDiameter * 2.4, 16)
      tab.rotateX(Math.PI / 2)
      tab.translate(-length / 2 - gap * 2 - pinDiameter * 0.6, 0, pinDiameter)
      parts.push(tab)
    }
  }

  // A pivot hinge hangs on a vertical pin: same geometry, stood on end.
  if (type === 'pivot') {
    const rotate = new Matrix4().makeRotationZ(Math.PI / 2)
    for (const part of parts) part.applyMatrix4(rotate)
  }

  // Merge into one position-only geometry: the library parts are triangle
  // soups with closed shells, which the mesh pipeline and STL export accept.
  const positions: number[] = []
  for (const part of parts) {
    const source = part.index ? part.toNonIndexed() : part
    const position = source.getAttribute('position')
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index))
    }
    if (source !== part) source.dispose()
    part.dispose()
  }
  const merged = new BufferGeometry()
  merged.setAttribute('position', new Float32BufferAttribute(new Float32Array(positions), 3))
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  return merged
}
