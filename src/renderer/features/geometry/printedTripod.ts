import {
  BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Path, Shape, SphereGeometry, Vector2,
} from 'three'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'
import { externalThreadRidge, mergeTriangles, threadDepthFor } from './thread'
import { LatheGeometry } from 'three'

/**
 * Parametric 3D-printed mini camera tripod modelled after the printed tripod
 * from the Mbs Electronics build video (musbench "tripod-3d" model):
 * a slotted tubular housing with a bottom collar and three clevis lugs, flat
 * folding legs with a reinforcing rib and ball foot caps, a sliding pin with
 * an internal bore and a rounded top tab, a tilting head with two hinge ears
 * and four corner screws, a curved U-channel screw retainer and the 1/4"
 * camera screw with a knurled orange knob and an axial Ø1.6 mm hole.
 *
 * All parts are built in millimetres with Y up and the bottom at Y = 0.
 */
export type PrintedTripodPart = 'housing' | 'leg' | 'foot' | 'pin' | 'head' | 'screwMount' | 'screw'

export const PRINTED_TRIPOD_DEFAULTS: Record<string, number> = {
  legCount: 3,
  housingDiameter: 18, housingLength: 72, housingWall: 2, housingFloor: 6.9,
  hubDiameter: 25, bodySlotWidth: 3.15, bodySlotBottom: 14.4,
  hingeLugDiameter: 9, hingePinDiameter: 3.25, hingeGap: 4,
  legLength: 74.5, legWidth: 11, legThickness: 3.8, legRibWidth: 4.1, legRibHeight: 1.4,
  footDiameter: 15, footSocketDiameter: 8.3, footSocketWidth: 5.3,
  pinDiameter: 13.7, pinLength: 74.1, pinTabWidth: 13.05, pinTabThickness: 3.96, pinTabLength: 15.6,
  pinBoreDiameter: 8, pinBoreBottom: 16.9, pinLockHole: 3.4, pinLockHeight: 7, pinPocketWidth: 3.06,
  headWidth: 40, headDepth: 20, headBlockHeight: 19, headPlateThickness: 3, headEarWidth: 15,
  headEarGap: 4.3, headHingeHeight: 6.5, headScrewHole: 2.6,
  mountThickness: 2.95, mountWallHeight: 7.03, mountWallRadius: 15, mountCenterHole: 7, mountScrewHole: 1.8,
  threadDiameter: 6.35, threadLength: 10, threadPitch: 1.27,
  knobDiameter: 28.4, knobThickness: 5.9, knobTeeth: 26, knobToothDepth: 0.95, boltCenterHole: 1.6,
}

export interface PrintedTripodSpec {
  legCount: number
  housingDiameter: number
  housingRadius: number
  housingLength: number
  housingWall: number
  housingFloor: number
  boreRadius: number
  hubDiameter: number
  hubRadius: number
  hubHeight: number
  bodySlotWidth: number
  bodySlotBottom: number
  hingeLugDiameter: number
  hingeLugRadius: number
  hingePinDiameter: number
  hingeCenterRadius: number
  hingeY: number
  hingeGap: number
  earThickness: number
  legLength: number
  legWidth: number
  legThickness: number
  legRibWidth: number
  legRibHeight: number
  legSpan: number
  footDiameter: number
  footRadius: number
  footCenterHeight: number
  footSocketDiameter: number
  footSocketRadius: number
  footSocketWidth: number
  pinDiameter: number
  pinRadius: number
  pinLength: number
  pinTabWidth: number
  pinTabThickness: number
  pinTabLength: number
  pinShaftLength: number
  pinHingeY: number
  pinInsert: number
  pinBoreDiameter: number
  pinBoreBottom: number
  pinBoreTop: number
  pinLockHole: number
  pinLockHeight: number
  pinPocketWidth: number
  pinPocketHeight: number
  headWidth: number
  headDepth: number
  headBlockHeight: number
  headPlateThickness: number
  headPlateBottom: number
  headEarZone: number
  headEarWidth: number
  headEarGap: number
  headEarThickness: number
  headHingeHeight: number
  headScrewHole: number
  headScrewInset: number
  mountWidth: number
  mountDepth: number
  mountThickness: number
  mountWallHeight: number
  mountWallRadius: number
  mountHeight: number
  mountCenterHole: number
  mountScrewHole: number
  mountScrewInset: number
  threadDiameter: number
  threadRadius: number
  threadLength: number
  threadPitch: number
  threadCoreRadius: number
  knobDiameter: number
  knobRadius: number
  knobThickness: number
  knobTeeth: number
  knobToothDepth: number
  boltCenterHole: number
}

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback

/** Clean, mutually consistent dimensions in millimetres. */
export function printedTripodSpec(params: Record<string, number>): PrintedTripodSpec {
  const p = { ...PRINTED_TRIPOD_DEFAULTS, ...params }
  const legCount = Math.round(clamp(p.legCount, 3, 6, 3))

  const housingDiameter = clamp(p.housingDiameter, 12, 40, 18)
  const housingRadius = housingDiameter / 2
  const housingLength = clamp(p.housingLength, 40, 160, 72)
  const housingWall = clamp(p.housingWall, 1, Math.max(1.2, Math.min(6, housingRadius * 0.45)), 2)
  const boreRadius = Math.max(1.5, housingRadius - housingWall)
  const housingFloor = clamp(p.housingFloor, 2, housingLength * 0.3, 6.9)
  const hubDiameter = clamp(p.hubDiameter, housingDiameter + 2, 60, 25)
  const hubRadius = hubDiameter / 2
  const hubHeight = Math.max(6, Math.min(hubDiameter * 0.4, housingLength * 0.3))
  const bodySlotWidth = clamp(p.bodySlotWidth, 1, Math.max(1.5, housingDiameter * 0.5), 3.15)
  const bodySlotBottom = clamp(p.bodySlotBottom, housingFloor + 1, Math.max(housingFloor + 2, housingLength - 5), 14.4)
  const hingeLugDiameter = clamp(p.hingeLugDiameter, 4, Math.max(5, hubDiameter * 0.8), 9)
  const hingeLugRadius = hingeLugDiameter / 2
  const hingeCenterRadius = hubRadius + hingeLugRadius + 1.2
  const hingeY = hubHeight / 2
  const hingePinDiameter = clamp(p.hingePinDiameter, 1.5, Math.max(1.8, hingeLugDiameter * 0.45), 3.25)
  const hingeGap = clamp(p.hingeGap, 1.5, 10, 4)
  const earThickness = Math.max(2.2, hingeLugDiameter * 0.6)

  const legLength = clamp(p.legLength, 30, 200, 74.5)
  const legWidth = clamp(p.legWidth, 5, 30, 11)
  const legThickness = clamp(p.legThickness, 1.5, Math.max(2, legWidth * 0.6), 3.8)
  const legRibWidth = clamp(p.legRibWidth, 0.5, legWidth * 0.7, 4.1)
  const legRibHeight = clamp(p.legRibHeight, 0.2, 8, 1.4)
  const legSpan = legLength - legWidth / 2

  const footDiameter = clamp(p.footDiameter, 8, 40, 15)
  const footRadius = footDiameter / 2
  const footCenterHeight = footRadius * (2 / 3)
  const footSocketDiameter = clamp(p.footSocketDiameter, 2, footDiameter * 0.8, 8.3)
  const footSocketRadius = footSocketDiameter / 2
  const footSocketWidth = clamp(p.footSocketWidth, 2, footDiameter * 0.9, 5.3)

  const pinDiameter = clamp(p.pinDiameter, 8, 30, 13.7)
  const pinRadius = pinDiameter / 2
  const pinLength = clamp(p.pinLength, 30, 160, 74.1)
  const pinTabLength = clamp(p.pinTabLength, 5, Math.max(6, pinLength * 0.4), 15.6)
  const pinShaftLength = Math.max(12, pinLength - pinTabLength)
  const pinTabWidth = clamp(p.pinTabWidth, Math.max(6, hingePinDiameter * 2.2), Math.max(8, pinDiameter + 3), 13.05)
  const pinTabThickness = clamp(p.pinTabThickness, 1.5, Math.max(2, pinDiameter * 0.75), 3.96)
  const pinHingeY = pinLength - pinTabWidth / 2
  const pinBoreTop = Math.max(6, pinShaftLength - 3.4)
  const pinBoreBottom = clamp(p.pinBoreBottom, 2, Math.max(3, pinBoreTop - 3), 16.9)
  const pinBoreDiameter = clamp(p.pinBoreDiameter, 2, Math.max(2.5, pinDiameter - 2.5), 8)
  const pinLockHole = clamp(p.pinLockHole, 1.5, Math.max(1.8, pinDiameter * 0.5), 3.4)
  const pinLockHeight = clamp(p.pinLockHeight, 2, Math.max(3, pinShaftLength * 0.4), 7)
  const pinPocketWidth = clamp(p.pinPocketWidth, 1, Math.max(1.2, pinRadius * 0.6), 3.06)
  const pinPocketHeight = pinLockHeight * 2.2
  const pinInsert = Math.min(Math.max(6, pinShaftLength * 0.38), Math.max(6, housingLength * 0.45))

  const headWidth = clamp(p.headWidth, 20, 120, 40)
  const headDepth = clamp(p.headDepth, 12, 80, 20)
  const headBlockHeight = clamp(p.headBlockHeight, 10, 60, 19)
  const headPlateThickness = clamp(p.headPlateThickness, 1.2, Math.max(1.5, headBlockHeight * 0.4), 3)
  const headPlateBottom = headBlockHeight - headPlateThickness
  const headEarZone = Math.max(4, headPlateBottom)
  const headEarWidth = clamp(p.headEarWidth, 6, Math.max(7, headWidth * 0.8), 15)
  const headEarGap = clamp(p.headEarGap, 1.5, Math.max(1.8, Math.min(10, headDepth * 0.4)), 4.3)
  const headEarThickness = Math.max(2.2, headEarGap * 1.15)
  const headHingeHeight = clamp(p.headHingeHeight, 2, Math.max(3, headEarZone - 3), 6.5)
  const headScrewHole = clamp(p.headScrewHole, 0.5, Math.max(0.8, Math.min(headWidth, headDepth) * 0.2), 2.6)
  const headScrewInset = headScrewHole * 1.15

  const mountWidth = headWidth
  const mountDepth = headDepth
  const mountThickness = clamp(p.mountThickness, 1.2, Math.max(1.5, headBlockHeight * 0.4), 2.95)
  const mountWallHeight = clamp(p.mountWallHeight, 2, 30, 7.03)
  const mountCenterHole = clamp(p.mountCenterHole, 1.5, Math.max(2, Math.min(mountWidth, mountDepth) * 0.45), 7)
  const mountWallRadius = clamp(
    p.mountWallRadius,
    Math.max(4, mountCenterHole / 2 + 1),
    Math.max(5, Math.min(mountWidth, mountDepth * 2.2) * 0.42),
    15,
  )
  const mountScrewHole = clamp(p.mountScrewHole, 0.5, Math.max(0.7, Math.min(mountWidth, mountDepth) * 0.12), 1.8)
  const mountScrewInset = mountScrewHole * 1.65
  const mountHeight = mountThickness + mountWallHeight

  const threadDiameter = clamp(p.threadDiameter, 3, 16, 6.35)
  const threadRadius = threadDiameter / 2
  const threadLength = clamp(p.threadLength, 3, 40, 10)
  const threadPitch = clamp(p.threadPitch, 0.4, 4, 1.27)
  const threadCoreRadius = Math.max(0.8, threadRadius - threadDepthFor(threadPitch, threadDiameter))
  const knobDiameter = clamp(p.knobDiameter, 8, 60, 28.4)
  const knobRadius = knobDiameter / 2
  const knobThickness = clamp(p.knobThickness, 1.5, 15, 5.9)
  const knobTeeth = Math.round(clamp(p.knobTeeth, 0, 60, 26))
  const knobToothDepth = clamp(p.knobToothDepth, 0, knobRadius * 0.2, 0.95)
  const boltCenterHole = clamp(p.boltCenterHole, 0, Math.max(0.5, Math.min(threadDiameter * 0.4, 4)), 1.6)

  return {
    legCount,
    housingDiameter, housingRadius, housingLength, housingWall, housingFloor, boreRadius,
    hubDiameter, hubRadius, hubHeight, bodySlotWidth, bodySlotBottom,
    hingeLugDiameter, hingeLugRadius, hingePinDiameter, hingeCenterRadius, hingeY, hingeGap, earThickness,
    legLength, legWidth, legThickness, legRibWidth, legRibHeight, legSpan,
    footDiameter, footRadius, footCenterHeight, footSocketDiameter, footSocketRadius, footSocketWidth,
    pinDiameter, pinRadius, pinLength, pinTabWidth, pinTabThickness, pinTabLength, pinShaftLength,
    pinHingeY, pinInsert, pinBoreDiameter, pinBoreBottom, pinBoreTop, pinLockHole, pinLockHeight,
    pinPocketWidth, pinPocketHeight,
    headWidth, headDepth, headBlockHeight, headPlateThickness, headPlateBottom, headEarZone,
    headEarWidth, headEarGap, headEarThickness, headHingeHeight, headScrewHole, headScrewInset,
    mountWidth, mountDepth, mountThickness, mountWallHeight, mountWallRadius, mountHeight,
    mountCenterHole, mountScrewHole, mountScrewInset,
    threadDiameter, threadRadius, threadLength, threadPitch, threadCoreRadius,
    knobDiameter, knobRadius, knobThickness, knobTeeth, knobToothDepth, boltCenterHole,
  }
}

const evaluator = new Evaluator()
evaluator.useGroups = false

function brush(geometry: BufferGeometry): Brush {
  if (!geometry.getAttribute('uv')) {
    const count = geometry.getAttribute('position').count
    geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2))
  }
  const result = new Brush(geometry)
  result.updateMatrixWorld(true)
  return result
}

function subtract(base: BufferGeometry, cutters: BufferGeometry[]): BufferGeometry {
  if (!cutters.length) return base
  const merged = mergeTriangles(cutters)
  for (const cutter of cutters) cutter.dispose()
  const result = evaluator.evaluate(brush(base), brush(merged), SUBTRACTION).geometry
  merged.dispose()
  result.computeVertexNormals()
  result.computeBoundingBox()
  result.computeBoundingSphere()
  return result
}

function cylinder(radius: number, height: number, x = 0, y = 0, z = 0, segments = 48): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, Math.max(0.2, height), segments)
  geometry.translate(x, y + height / 2, z)
  return geometry
}

/** Solid of revolution of a closed (radius, height) profile, outward-wound. */
function revolved(profile: Vector2[], segments = 64): BufferGeometry {
  const solid = new LatheGeometry(profile, segments)
  const position = solid.getAttribute('position')
  const index = solid.getIndex()
  if (index) {
    let volume = 0
    for (let triangle = 0; triangle < index.count; triangle += 3) {
      const a = index.getX(triangle)
      const b = index.getX(triangle + 1)
      const c = index.getX(triangle + 2)
      volume += (
        position.getX(a) * (position.getY(b) * position.getZ(c) - position.getZ(b) * position.getY(c)) -
        position.getY(a) * (position.getX(b) * position.getZ(c) - position.getZ(b) * position.getX(c)) +
        position.getZ(a) * (position.getX(b) * position.getY(c) - position.getY(b) * position.getX(c))
      )
    }
    if (volume < 0) {
      for (let triangle = 0; triangle < index.count; triangle += 3) {
        const b = index.getX(triangle + 1)
        index.setX(triangle + 1, index.getX(triangle + 2))
        index.setX(triangle + 2, b)
      }
      index.needsUpdate = true
    }
  }
  solid.computeVertexNormals()
  return solid
}

type Point2 = [number, number]

function arcPoints(cx: number, cy: number, radius: number, from: number, to: number, steps: number): Point2[] {
  const points: Point2[] = []
  for (let step = 0; step <= steps; step += 1) {
    const angle = from + ((to - from) * step) / steps
    points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius])
  }
  return points
}

function cleanPoints(points: Point2[]): Point2[] {
  const result: Point2[] = []
  for (const point of points) {
    const previous = result[result.length - 1]
    if (previous && Math.hypot(point[0] - previous[0], point[1] - previous[1]) < 1e-4) continue
    result.push(point)
  }
  if (result.length > 1) {
    const first = result[0]
    const last = result[result.length - 1]
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-4) result.pop()
  }
  return result
}

function shapeFrom(rawPoints: Point2[], rawHoles: Point2[][] = []): Shape {
  const points = cleanPoints(rawPoints)
  const shape = new Shape()
  shape.moveTo(points[0][0], points[0][1])
  for (let index = 1; index < points.length; index += 1) shape.lineTo(points[index][0], points[index][1])
  shape.closePath()
  for (const rawHole of rawHoles) {
    const holePoints = cleanPoints(rawHole)
    const hole = new Path()
    hole.moveTo(holePoints[0][0], holePoints[0][1])
    for (let index = 1; index < holePoints.length; index += 1) hole.lineTo(holePoints[index][0], holePoints[index][1])
    hole.closePath()
    shape.holes.push(hole)
  }
  return shape
}

function roundedRectShape(width: number, depth: number, radius: number): Shape {
  const halfWidth = Math.max(0.5, width / 2)
  const halfDepth = Math.max(0.5, depth / 2)
  const r = Math.max(0, Math.min(radius, halfWidth - 0.01, halfDepth - 0.01))
  const shape = new Shape()
  if (r <= 0.01) {
    shape.moveTo(-halfWidth, -halfDepth)
    shape.lineTo(halfWidth, -halfDepth)
    shape.lineTo(halfWidth, halfDepth)
    shape.lineTo(-halfWidth, halfDepth)
    shape.closePath()
    return shape
  }
  shape.moveTo(-halfWidth + r, -halfDepth)
  shape.lineTo(halfWidth - r, -halfDepth)
  shape.absarc(halfWidth - r, -halfDepth + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(halfWidth, halfDepth - r)
  shape.absarc(halfWidth - r, halfDepth - r, r, 0, Math.PI / 2, false)
  shape.lineTo(-halfWidth + r, halfDepth)
  shape.absarc(-halfWidth + r, halfDepth - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(-halfWidth, -halfDepth + r)
  shape.absarc(-halfWidth + r, -halfDepth + r, r, Math.PI, Math.PI * 1.5, false)
  shape.closePath()
  return shape
}

/** Rounded block whose origin is the bottom centre, sized exactly in mm. */
function roundedBlock(width: number, height: number, depth: number, corner = 2, bevel = 0.4): BufferGeometry {
  const b = Math.max(0, Math.min(bevel, height * 0.3, width * 0.15, depth * 0.15))
  const shape = roundedRectShape(Math.max(1, width - 2 * b), Math.max(1, depth - 2 * b), Math.max(0.1, corner - b))
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.2, height - 2 * b),
    bevelEnabled: b > 0.05,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: 1,
    curveSegments: 12,
    steps: 1,
  })
  geometry.rotateX(-Math.PI / 2)
  geometry.computeBoundingBox()
  const box = geometry.boundingBox!
  const sizeX = Math.max(0.001, box.max.x - box.min.x)
  const sizeY = Math.max(0.001, box.max.y - box.min.y)
  const sizeZ = Math.max(0.001, box.max.z - box.min.z)
  geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
  geometry.scale(width / sizeX, height / sizeY, depth / sizeZ)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/** Clevis ear in the radial-vertical plane (X radial, Y vertical), extruded along the tangent Z. */
function earGeometry(
  cx: number, cy: number, radius: number, innerX: number,
  holeRadius: number, thickness: number, zCenter: number, angle: number,
): BufferGeometry {
  const shape = new Shape()
  shape.moveTo(innerX, cy + radius)
  shape.lineTo(cx, cy + radius)
  shape.absarc(cx, cy, radius, Math.PI / 2, -Math.PI / 2, true)
  shape.lineTo(innerX, cy - radius)
  shape.closePath()
  const hole = new Path()
  hole.absarc(cx, cy, holeRadius, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const geometry = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 18 })
  geometry.translate(0, 0, zCenter - thickness / 2)
  geometry.rotateY(angle)
  return geometry
}

function buildHousing(spec: PrintedTripodSpec): BufferGeometry {
  const outerProfile = [
    new Vector2(0, 0),
    new Vector2(spec.housingRadius, 0),
    new Vector2(spec.housingRadius, spec.housingLength),
    new Vector2(0, spec.housingLength),
  ]
  const outer = revolved(outerProfile, 64)
  const bore = cylinder(spec.boreRadius, spec.housingLength + 2 - spec.housingFloor, 0, spec.housingFloor, 0, 64)
  const bored = subtract(outer, [bore])

  // Longitudinal slot through the wall on the -X side, open at the top and
  // closed above the bottom collar (mirrors the slot for the lock screw).
  const slotX0 = -(spec.housingRadius + 1)
  const slotX1 = -(spec.boreRadius - 1.5)
  const slot = new BoxGeometry(
    slotX1 - slotX0,
    spec.housingLength + 1 - spec.bodySlotBottom,
    spec.bodySlotWidth,
  )
  slot.translate(
    (slotX0 + slotX1) / 2,
    (spec.bodySlotBottom + spec.housingLength + 1) / 2,
    0,
  )
  const body = subtract(bored, [slot])

  const hub = cylinder(spec.hubRadius, spec.hubHeight, 0, 0, 0, 64)
  const parts: BufferGeometry[] = [body, hub]
  const earOffset = spec.hingeGap / 2 + spec.earThickness / 2
  for (let index = 0; index < spec.legCount; index += 1) {
    const angle = (index / spec.legCount) * Math.PI * 2
    for (const side of [-1, 1]) {
      parts.push(earGeometry(
        spec.hingeCenterRadius, spec.hingeY, spec.hingeLugRadius, Math.max(1, spec.hubRadius - 2),
        spec.hingePinDiameter / 2, spec.earThickness, side * earOffset, angle,
      ))
    }
  }
  return mergeTriangles(parts)
}

function buildLeg(spec: PrintedTripodSpec): BufferGeometry {
  const half = spec.legWidth / 2
  const span = Math.max(1, spec.legLength - spec.legWidth)
  const outline: Point2[] = [
    [half, 0],
    [half, -span],
    ...arcPoints(0, -span, half, 0, -Math.PI, 14),
    [-half, 0],
    ...arcPoints(0, 0, half, Math.PI, 0, 14),
  ]
  const hole = arcPoints(0, 0, spec.hingePinDiameter / 2, 0, Math.PI * 2, 24)
  const barShape = shapeFrom(outline, [hole])
  const bar = new ExtrudeGeometry(barShape, { depth: spec.legThickness, bevelEnabled: false, curveSegments: 12 })
  bar.translate(0, 0, -spec.legThickness / 2)

  // Reinforcing rib on the +Z face, from just below the hinge to the far tip.
  const ribHalf = spec.legRibWidth / 2
  const ribNear = -(spec.legWidth / 2 + 1)
  const ribTip = -(spec.legLength - spec.legWidth / 2 - 1.25)
  const ribArcY = ribTip + ribHalf
  // The rounded rib end bulges toward the far tip (-Y).
  const ribPoints: Point2[] = [
    [-ribHalf, ribNear],
    ...arcPoints(0, ribArcY, ribHalf, Math.PI, Math.PI * 2, 12),
    [ribHalf, ribNear],
  ]
  const ribShape = shapeFrom(ribPoints)
  const rib = new ExtrudeGeometry(ribShape, { depth: spec.legRibHeight + 0.2, bevelEnabled: false, curveSegments: 10 })
  rib.translate(0, 0, spec.legThickness / 2 - 0.2)
  return mergeTriangles([bar, rib])
}

function buildFoot(spec: PrintedTripodSpec): BufferGeometry {
  const sphere = new SphereGeometry(spec.footRadius, 48, 32)
  sphere.translate(0, spec.footCenterHeight, 0)
  const ground = new BoxGeometry(spec.footDiameter + 4, 4, spec.footDiameter + 4)
  ground.translate(0, -2, 0)
  const ball = subtract(sphere, [ground])
  const socket = new CylinderGeometry(spec.footSocketRadius, spec.footSocketRadius, spec.footSocketWidth, 40)
  socket.rotateX(Math.PI / 2)
  socket.translate(0, spec.footSocketRadius * 0.37, 0)
  return subtract(ball, [socket])
}

function buildPin(spec: PrintedTripodSpec): BufferGeometry {
  const shaft = cylinder(spec.pinRadius, spec.pinShaftLength, 0, 0, 0, 64)
  const bore = cylinder(
    spec.pinBoreDiameter / 2,
    Math.max(1, spec.pinBoreTop - spec.pinBoreBottom),
    0, spec.pinBoreBottom, 0, 40,
  )
  const lock = new CylinderGeometry(spec.pinLockHole / 2, spec.pinLockHole / 2, spec.pinDiameter + 4, 32)
  lock.rotateZ(Math.PI / 2)
  lock.translate(0, spec.pinLockHeight, 0)
  const pocketWidth = spec.pinPocketWidth
  const pocket = new BoxGeometry(pocketWidth, spec.pinPocketHeight + 1, pocketWidth * 1.8)
  pocket.translate(0.82 * pocketWidth, (spec.pinPocketHeight - 1) / 2, 0)
  let shaftCut = subtract(shaft, [bore])
  shaftCut = subtract(shaftCut, [lock])
  shaftCut = subtract(shaftCut, [pocket])

  const halfTab = spec.pinTabWidth / 2
  const arcCenter = spec.pinHingeY
  const base = spec.pinShaftLength - 0.8
  const outline: Point2[] = [
    [halfTab, base],
    ...arcPoints(0, arcCenter, halfTab, 0, Math.PI, 18),
    [-halfTab, base],
  ]
  const hole = arcPoints(0, arcCenter, spec.hingePinDiameter / 2, 0, Math.PI * 2, 24)
  const tabShape = shapeFrom(outline, [hole])
  const tab = new ExtrudeGeometry(tabShape, { depth: spec.pinTabThickness, bevelEnabled: false, curveSegments: 16 })
  tab.translate(0, 0, -spec.pinTabThickness / 2)
  return mergeTriangles([shaftCut, tab])
}

function buildHead(spec: PrintedTripodSpec): BufferGeometry {
  const plate = roundedBlock(spec.headWidth, spec.headPlateThickness, spec.headDepth, 2.2, Math.min(0.4, spec.headPlateThickness * 0.15))
  plate.translate(0, spec.headPlateBottom, 0)
  const holes: BufferGeometry[] = []
  const hx = spec.headWidth / 2 - spec.headScrewInset
  const hz = spec.headDepth / 2 - spec.headScrewInset
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      holes.push(cylinder(
        spec.headScrewHole / 2, spec.headPlateThickness + 2,
        sx * hx, spec.headPlateBottom - 1, sz * hz, 20,
      ))
    }
  }
  const plateCut = subtract(plate, holes)

  const halfEar = spec.headEarWidth / 2
  const top = spec.headEarZone + 0.8
  const earOutline: Point2[] = [
    [halfEar, top],
    [halfEar, halfEar],
    ...arcPoints(0, halfEar, halfEar, 0, -Math.PI, 16),
    [-halfEar, top],
  ]
  const earHole = arcPoints(0, spec.headHingeHeight, spec.hingePinDiameter / 2, 0, Math.PI * 2, 24)
  const earShape = shapeFrom(earOutline, [earHole])
  const earOffset = spec.headEarGap / 2 + spec.headEarThickness / 2
  const parts: BufferGeometry[] = [plateCut]
  for (const side of [-1, 1]) {
    const ear = new ExtrudeGeometry(earShape, { depth: spec.headEarThickness, bevelEnabled: false, curveSegments: 14 })
    ear.translate(0, 0, side * earOffset - spec.headEarThickness / 2)
    parts.push(ear)
  }
  return mergeTriangles(parts)
}

function buildScrewMount(spec: PrintedTripodSpec): BufferGeometry {
  const corner = Math.min(2, spec.mountDepth * 0.12)
  const plate = roundedBlock(spec.mountWidth, spec.mountThickness, spec.mountDepth, corner, Math.min(0.4, spec.mountThickness * 0.15))
  const wallsHeight = spec.mountWallHeight + 0.3
  const walls = roundedBlock(spec.mountWidth, wallsHeight, spec.mountDepth, corner, 0.3)
  walls.translate(0, spec.mountThickness - 0.3, 0)
  const channel = cylinder(spec.mountWallRadius, spec.mountWallHeight + 6, 0, spec.mountThickness - 2, 0, 96)
  const wallsCut = subtract(walls, [channel])

  const hx = spec.mountWidth / 2 - spec.mountScrewInset
  const hz = spec.mountDepth / 2 - spec.mountScrewInset
  const top = spec.mountHeight + 1
  const holes: BufferGeometry[] = []
  const plateHoles: BufferGeometry[] = []
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      holes.push(cylinder(spec.mountScrewHole / 2, wallsHeight + 4, sx * hx, spec.mountThickness - 1.5, sz * hz, 16))
      plateHoles.push(cylinder(spec.mountScrewHole / 2, spec.mountThickness + 2, sx * hx, -1, sz * hz, 16))
    }
  }
  holes.push(cylinder(spec.mountCenterHole / 2, spec.mountThickness + 2, 0, -1, 0, 32))
  plateHoles.push(cylinder(spec.mountCenterHole / 2, spec.mountThickness + 2, 0, -1, 0, 32))
  const plateCut = subtract(plate, plateHoles)
  const wallsBored = subtract(wallsCut, holes)
  void top
  return mergeTriangles([plateCut, wallsBored])
}

function buildScrew(spec: PrintedTripodSpec): BufferGeometry {
  const knobRadius = spec.knobRadius
  const teeth = spec.knobTeeth
  let knob: BufferGeometry
  if (teeth >= 3 && spec.knobToothDepth > 0.03) {
    const innerRadius = knobRadius - spec.knobToothDepth
    const pitchAngle = (Math.PI * 2) / teeth
    const star: Point2[] = []
    for (let tooth = 0; tooth < teeth; tooth += 1) {
      const center = tooth * pitchAngle
      star.push([Math.cos(center - 0.22 * pitchAngle) * knobRadius, Math.sin(center - 0.22 * pitchAngle) * knobRadius])
      star.push([Math.cos(center + 0.22 * pitchAngle) * knobRadius, Math.sin(center + 0.22 * pitchAngle) * knobRadius])
      star.push([Math.cos(center + 0.32 * pitchAngle) * innerRadius, Math.sin(center + 0.32 * pitchAngle) * innerRadius])
      star.push([Math.cos(center + 0.68 * pitchAngle) * innerRadius, Math.sin(center + 0.68 * pitchAngle) * innerRadius])
    }
    const shape = shapeFrom(star)
    knob = new ExtrudeGeometry(shape, { depth: spec.knobThickness, bevelEnabled: false, curveSegments: 1 })
    knob.rotateX(-Math.PI / 2)
  } else {
    knob = cylinder(knobRadius, spec.knobThickness, 0, 0, 0, 64)
  }

  const stud = cylinder(spec.threadCoreRadius, spec.threadLength, 0, spec.knobThickness, 0, 36)
  let knobCut = knob
  let studCut = stud
  if (spec.boltCenterHole > 0.05) {
    const holeRadius = spec.boltCenterHole / 2
    const total = spec.knobThickness + spec.threadLength
    knobCut = subtract(knob, [cylinder(holeRadius, spec.knobThickness + 2, 0, -1, 0, 20)])
    studCut = subtract(stud, [cylinder(holeRadius, spec.threadLength + 2, 0, spec.knobThickness - 1, 0, 20)])
    void total
  }
  const ridge = externalThreadRidge(
    spec.threadRadius,
    spec.knobThickness + 0.12,
    spec.knobThickness + spec.threadLength - 0.25,
    spec.threadPitch,
    spec.threadDiameter,
  )
  return mergeTriangles([knobCut, studCut, ridge])
}

/** Build one tripod part in millimetres (Y up, bottom at Y = 0). */
export function buildPrintedTripod(
  params: Record<string, number>,
  part: PrintedTripodPart = 'housing',
): BufferGeometry {
  const spec = printedTripodSpec(params)
  const geometry = part === 'leg'
    ? buildLeg(spec)
    : part === 'foot'
      ? buildFoot(spec)
      : part === 'pin'
        ? buildPin(spec)
        : part === 'head'
          ? buildHead(spec)
          : part === 'screwMount'
            ? buildScrewMount(spec)
            : part === 'screw'
              ? buildScrew(spec)
              : buildHousing(spec)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
